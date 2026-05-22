import axios from "axios";

import type { GeneratedMcq, QuizDifficulty, QuizGenerationOptions } from "@/lib/quiz-generator/types";

const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434/api/generate";
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama2";
const OLLAMA_TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 180000); // 3 minutes for streaming

export type StreamEvent =
  | { type: "progress"; completed: number; total: number; question?: GeneratedMcq }
  | { type: "complete"; questions: GeneratedMcq[] }
  | { type: "error"; error: string };

function normalizeQuestionKey(question: GeneratedMcq): string {
  return `${question.question}`.toLowerCase().replace(/\s+/g, " ").trim();
}

function dedupeQuestions(questions: GeneratedMcq[]): GeneratedMcq[] {
  const seen = new Set<string>();
  const result: GeneratedMcq[] = [];

  for (const q of questions) {
    const key = normalizeQuestionKey(q);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(q);
  }

  return result;
}

const buildQuizPrompt = (numberOfQuestions: number, difficulty: QuizDifficulty, text: string): string => {
  const questionList = Array.from({ length: numberOfQuestions }, (_, i) => `Q${i + 1}`).join(", ");
  
  return `Generate EXACTLY ${numberOfQuestions} multiple-choice questions (MCQs) from the text below.

PERFORMANCE RULES (must follow):
- Generate EXACTLY ${numberOfQuestions} questions: ${questionList}.
- Output ALL ${numberOfQuestions} question blocks. Do not omit any.
- Keep every question and option short (single line).
- Explanation must be exactly ONE line and MUST NOT be empty.
- Use ONLY the provided text. Do NOT use outside knowledge.

CONTENT RULES:
- Each question must have exactly 4 options (A, B, C, D).
- Only one correct answer.
- Explanation must be strictly from the provided text (1 line). If you cannot justify it from the text, rewrite the question.

DIFFICULTY:
- Generate all questions at difficulty: ${difficulty}.

OUTPUT FORMAT (STRICT):
${Array.from({ length: numberOfQuestions }, (_, i) => `Q${i + 1}: [Question]
A. ...
B. ...
C. ...
D. ...
Answer: [Correct option letter: A|B|C|D]
Explanation: [1 line]`).join("\n\n")}

Content:
"""
${text}
"""`;
};

/**
 * Generator function that streams quiz generation with real-time progress
 */
export async function* streamQuizGeneration(
  text: string,
  options: QuizGenerationOptions
): AsyncGenerator<StreamEvent> {
  const { numberOfQuestions, difficulty } = options;
  const prompt = buildQuizPrompt(numberOfQuestions, difficulty, text);
  
  // Estimate tokens needed (keep tight to reduce latency; allow some buffer)
  const estimatedTokens = Math.min(numberOfQuestions * 95 + 120, 2600);

  let fullResponse = "";
  const emittedKeys = new Set<string>();
  let lastEmittedCount = 0;

  const abortController = new AbortController();

  // Stop sequences: once the model tries to continue beyond QN, cut it off.
  const stopSequences = [`Q${numberOfQuestions + 1}:`, `Q${numberOfQuestions + 1} :`, `Q${numberOfQuestions + 1}.`];

  try {
    // Use streaming mode
    const response = await axios.post(
      OLLAMA_URL,
      {
        model: OLLAMA_MODEL,
        prompt,
        stream: true,
        options: {
          num_predict: estimatedTokens,
          temperature: 0.2,
          stop: stopSequences,
        },
      },
      {
        timeout: OLLAMA_TIMEOUT_MS,
        responseType: "stream",
        signal: abortController.signal,
      }
    );

    // Process the stream
    for await (const chunk of response.data) {
      const lines = chunk.toString().split("\n").filter(Boolean);
      
      for (const line of lines) {
        try {
          const data = JSON.parse(line);
          if (data.response) {
            fullResponse += data.response;
            
            // Parse completed questions from current response
            const completedQuestions = dedupeQuestions(parseCompletedQuestions(fullResponse, difficulty)).slice(
              0,
              numberOfQuestions
            );
            
            // Emit progress if we have new questions
            if (completedQuestions.length > lastEmittedCount) {
              for (const q of completedQuestions) {
                if (emittedKeys.size >= numberOfQuestions) break;
                const key = normalizeQuestionKey(q);
                if (emittedKeys.has(key)) continue;
                emittedKeys.add(key);
                lastEmittedCount = emittedKeys.size;

                yield {
                  type: "progress",
                  completed: emittedKeys.size,
                  total: numberOfQuestions,
                  question: q,
                };
              }

              // If we've reached the requested number of unique questions, abort further generation.
              if (emittedKeys.size >= numberOfQuestions) {
                abortController.abort();
              }
            }
          }
          
          if (data.done) {
            // Final parsing
            const questions = dedupeQuestions(parseCompletedQuestions(fullResponse, difficulty)).slice(0, numberOfQuestions);

            const finalizedQuestions = await fillMissingExplanations(text, questions, difficulty);
            
            if (finalizedQuestions.length < numberOfQuestions) {
              // Retry once if incomplete
              yield* retryGeneration(text, options, numberOfQuestions - finalizedQuestions.length, finalizedQuestions);
            } else {
              yield {
                type: "complete",
                questions: finalizedQuestions,
              };
            }
          }
        } catch {
          // Skip invalid JSON lines
        }
      }
    }
  } catch (error) {
    // If we aborted early because we already got enough unique questions, treat as success.
    if (abortController.signal.aborted) {
      const questions = dedupeQuestions(parseCompletedQuestions(fullResponse, difficulty)).slice(0, numberOfQuestions);
      const finalizedQuestions = await fillMissingExplanations(text, questions, difficulty);
      yield {
        type: "complete",
        questions: finalizedQuestions,
      };
      return;
    }

    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNABORTED") {
        yield {
          type: "error",
          error: "Ollama timed out. Try a smaller PDF or fewer questions.",
        };
        return;
      }
      if (!error.response) {
        yield {
          type: "error",
          error: `Unable to reach Ollama at ${OLLAMA_URL}. Make sure Ollama is running.`,
        };
        return;
      }
    }
    yield {
      type: "error",
      error: "Ollama failed to generate quiz content.",
    };
  }
}

/**
 * Retry generation for missing questions
 */
async function* retryGeneration(
  text: string,
  options: QuizGenerationOptions,
  missingCount: number,
  existingQuestions: GeneratedMcq[]
): AsyncGenerator<StreamEvent> {
  const { numberOfQuestions, difficulty } = options;
  const existingDeduped = dedupeQuestions(existingQuestions).slice(0, numberOfQuestions);
  const emittedKeys = new Set(existingDeduped.map(normalizeQuestionKey));
  
  const retryPrompt = buildQuizPrompt(missingCount, difficulty, text) +
    "\n\nIMPORTANT: Output ALL question blocks. Do not omit any.";

  const estimatedTokens = Math.min(missingCount * 130 + 50, 2000);
  let retryResponse = "";

  try {
    const response = await axios.post(
      OLLAMA_URL,
      {
        model: OLLAMA_MODEL,
        prompt: retryPrompt,
        stream: true,
        options: {
          num_predict: estimatedTokens,
          temperature: 0.2,
        },
      },
      {
        timeout: OLLAMA_TIMEOUT_MS,
        responseType: "stream",
      }
    );

    for await (const chunk of response.data) {
      const lines = chunk.toString().split("\n").filter(Boolean);
      
      for (const line of lines) {
        try {
          const data = JSON.parse(line);
          if (data.response) {
            retryResponse += data.response;
            
            const allQuestions = [
              ...existingDeduped,
              ...parseCompletedQuestions(retryResponse, difficulty),
            ];

            const dedupedAll = dedupeQuestions(allQuestions).slice(0, numberOfQuestions);

            for (const q of dedupedAll) {
              if (emittedKeys.size >= numberOfQuestions) break;
              const key = normalizeQuestionKey(q);
              if (emittedKeys.has(key)) continue;
              emittedKeys.add(key);

              yield {
                type: "progress",
                completed: emittedKeys.size,
                total: numberOfQuestions,
                question: q,
              };
            }
            
          }
          
          if (data.done) {
            const finalQuestions = dedupeQuestions([
              ...existingDeduped,
              ...parseCompletedQuestions(retryResponse, difficulty),
            ]).slice(0, numberOfQuestions);

            const finalizedQuestions = await fillMissingExplanations(text, finalQuestions, difficulty);
            
            yield {
              type: "complete",
              questions: finalizedQuestions,
            };
          }
        } catch {
          // Skip invalid JSON
        }
      }
    }
  } catch {
    // Return what we have
    yield {
      type: "complete",
      questions: await fillMissingExplanations(text, existingDeduped, difficulty),
    };
  }
}

async function fillMissingExplanations(
  text: string,
  questions: GeneratedMcq[],
  difficulty: QuizDifficulty
): Promise<GeneratedMcq[]> {
  const needs = questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => !q.explanation || !q.explanation.trim());

  if (needs.length === 0) return questions;

  const payload = needs.map(({ q, idx }) => ({
    index: idx,
    question: q.question,
    options: q.options,
    correctAnswer: q.correctAnswer,
  }));

  const prompt =
    `You are given SOURCE TEXT and a list of MCQs. ` +
    `For each MCQ, write a ONE-LINE explanation strictly supported by the SOURCE TEXT. ` +
    `Return ONLY valid JSON of the form: [{"index": number, "explanation": string}, ...]. ` +
    `Do not include markdown fences. Do not add extra keys.\n\n` +
    `SOURCE TEXT:\n"""\n${text}\n"""\n\n` +
    `MCQs (difficulty: ${difficulty}):\n${JSON.stringify(payload)}`;

  try {
    const { data } = await axios.post<{ response?: string }>(
      OLLAMA_URL,
      {
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
        options: {
          num_predict: Math.min(needs.length * 80 + 80, 1200),
          temperature: 0.1,
        },
      },
      { timeout: OLLAMA_TIMEOUT_MS }
    );

    const raw = (data.response ?? "").trim();
    if (!raw) return questions;

    const arrayStart = raw.indexOf("[");
    const arrayEnd = raw.lastIndexOf("]");
    if (arrayStart === -1 || arrayEnd === -1 || arrayEnd <= arrayStart) return questions;

    const parsed = JSON.parse(raw.slice(arrayStart, arrayEnd + 1)) as unknown;
    if (!Array.isArray(parsed)) return questions;

    const byIndex = new Map<number, string>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const index = typeof rec.index === "number" ? rec.index : Number(rec.index);
      const explanation = typeof rec.explanation === "string" ? rec.explanation.trim() : "";
      if (Number.isFinite(index) && explanation) {
        byIndex.set(index, explanation);
      }
    }

    return questions.map((q, idx) => ({
      ...q,
      explanation: q.explanation?.trim() ? q.explanation : (byIndex.get(idx) ?? q.explanation ?? ""),
    }));
  } catch {
    return questions;
  }
}

/**
 * Parse completed questions from partial response
 */
function parseCompletedQuestions(response: string, difficulty: QuizDifficulty): GeneratedMcq[] {
  const questions: GeneratedMcq[] = [];
  const normalized = response.replace(/\r\n/g, "\n");
  
  // Match question blocks: Q1: ... Answer: ... Explanation: ...
  const questionPattern = /Q(\d+)\s*[:\.-]\s*([^\n]+)\nA[\.\)|:]\s*([^\n]+)\nB[\.\)|:]\s*([^\n]+)\nC[\.\)|:]\s*([^\n]+)\nD[\.\)|:]\s*([^\n]+)\nAnswer\s*[:\.-]\s*([^\n]+)(?:\nExplanation\s*[:\.-]\s*([^\n]*))?/gi;
  
  let match;
  while ((match = questionPattern.exec(normalized)) !== null) {
    const questionText = match[2].trim();
    const options = [match[3], match[4], match[5], match[6]].map(s => s.trim()) as GeneratedMcq["options"];
    const rawAnswer = match[7].trim();
    const explanation = (match[8] ?? "").trim();
    
    let correctIndex = -1;
    const firstChar = rawAnswer[0]?.toUpperCase();
    
    if (firstChar === "A" || firstChar === "B" || firstChar === "C" || firstChar === "D") {
      correctIndex = firstChar.charCodeAt(0) - "A".charCodeAt(0);
    } else {
      // Try to match answer text
      correctIndex = options.findIndex(opt => 
        opt.toLowerCase() === rawAnswer.toLowerCase() ||
        rawAnswer.toLowerCase().includes(opt.toLowerCase())
      );
    }
    
    if (correctIndex >= 0 && correctIndex <= 3) {
      questions.push({
        question: questionText,
        options,
        correctAnswer: options[correctIndex],
        explanation,
        difficulty,
      });
    }
  }
  
  return questions;
}

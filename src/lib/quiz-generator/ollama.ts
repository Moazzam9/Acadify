import axios from "axios";

import type { GeneratedMcq, QuizDifficulty, QuizGenerationOptions } from "@/lib/quiz-generator/types";

const OLLAMA_URL = process.env.OLLAMA_URL || "http://127.0.0.1:11434/api/generate";
// Must match an existing model name from `ollama list`, e.g. `phi3:mini`.
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama2";
const OLLAMA_TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 120000); // 2 minutes default

const buildQuizPrompt = (numberOfQuestions: number, difficulty: QuizDifficulty, text: string): string => {
  const questionList = Array.from({ length: numberOfQuestions }, (_, i) => `Q${i + 1}`).join(", ");
  
  return `Generate EXACTLY ${numberOfQuestions} multiple-choice questions (MCQs) from the text below.

PERFORMANCE RULES (must follow):
- Generate EXACTLY ${numberOfQuestions} questions: ${questionList}.
- Output ALL ${numberOfQuestions} question blocks. Do not omit any.
- Keep every question and option short (single line).
- Explanation must be exactly ONE line.
- Use ONLY the provided text. Do NOT use outside knowledge.

CONTENT RULES:
- Each question must have exactly 4 options (A, B, C, D).
- Only one correct answer.
- Explanation must be strictly from the provided text (1 line).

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

interface OllamaGenerateResponse {
  response?: string;
}

export async function generateQuizWithOllama(
  text: string,
  options: QuizGenerationOptions
): Promise<GeneratedMcq[]> {
  const { numberOfQuestions, difficulty } = options;
  const fallbackExplanation = (() => {
    const oneLine = text.replace(/\s+/g, " ").trim();
    return oneLine ? oneLine.slice(0, 140) : "N/A";
  })();

  const buildPromptWithHint = (extraHint?: string) =>
    buildQuizPrompt(numberOfQuestions, difficulty, text) + (extraHint ? `\n${extraHint}` : "");

  const prompt = buildPromptWithHint();
  
  // Estimate tokens needed: ~130 tokens per question + buffer
  const estimatedTokens = Math.min(numberOfQuestions * 130 + 50, 4000);

  let responseText: string;

  try {
    const { data } = await axios.post<OllamaGenerateResponse>(
      OLLAMA_URL,
      {
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
        options: {
          num_predict: estimatedTokens,
          temperature: 0.2,
        },
      },
      {
        timeout: OLLAMA_TIMEOUT_MS,
      }
    );

    responseText = data.response?.trim() ?? "";
  } catch (error) {
    if (axios.isAxiosError(error)) {
      if (error.code === "ECONNABORTED") {
        throw new Error(
          "Ollama timed out. Suggestions:\n" +
          "1. Use a PDF with fewer pages (1-2 pages recommended)\n" +
          "2. Reduce the number of questions (try 5 instead of 10+)\n" +
          "3. Ensure Ollama is running: 'ollama serve'\n" +
          "4. Try a faster model: set OLLAMA_MODEL=phi3:mini in .env"
        );
      }

      if (!error.response) {
        throw new Error(
          `Unable to reach Ollama at ${OLLAMA_URL}.\n` +
          "Make sure Ollama is running: 'ollama serve'"
        );
      }
    }

    throw new Error("Ollama failed to generate quiz content. Please try again.");
  }

  if (!responseText) {
    throw new Error("Ollama returned an empty response.");
  }

  const parsed = safeParseQuizOutput(responseText, difficulty, numberOfQuestions);

  if (!parsed.length) {
    throw new Error("Ollama returned quiz data, but it was empty.");
  }

  // Stability guardrail: if the model omitted questions, retry once
  if (parsed.length < numberOfQuestions) {
    const retryPrompt = buildPromptWithHint(`IMPORTANT: Output ALL ${numberOfQuestions} question blocks. Do not omit any questions.`);
    const { data: retryData } = await axios.post<OllamaGenerateResponse>(
      OLLAMA_URL,
      {
        model: OLLAMA_MODEL,
        prompt: retryPrompt,
        stream: false,
        options: {
          num_predict: estimatedTokens,
          temperature: 0.2,
        },
      },
      { timeout: OLLAMA_TIMEOUT_MS }
    );

    const retryText = retryData.response?.trim() ?? "";
    const retryParsed = safeParseQuizOutput(retryText, difficulty, numberOfQuestions);
    
    return retryParsed
      .map((q) => ({
        ...q,
        explanation: q.explanation?.trim() ? q.explanation : fallbackExplanation,
      }))
      .slice(0, numberOfQuestions);
  }

  return parsed
    .map((q) => ({
      ...q,
      explanation: q.explanation?.trim() ? q.explanation : fallbackExplanation,
    }))
    .slice(0, numberOfQuestions);
}

export function safeParseQuizOutput(rawResponse: string, difficulty: QuizDifficulty, numberOfQuestions: number): GeneratedMcq[] {
  // Backward/forward compatible parsing: first try JSON array, then try strict Q format.
  try {
    return safeParseQuizJson(rawResponse, difficulty);
  } catch {
    return safeParseStrictMcqFormat(rawResponse, difficulty, numberOfQuestions);
  }
}

export function safeParseQuizJson(rawResponse: string, difficulty: QuizDifficulty): GeneratedMcq[] {
  const cleanedJson = extractJsonArray(rawResponse);

  const parsed = JSON.parse(cleanedJson) as unknown;

  if (!Array.isArray(parsed)) {
    throw new Error("Quiz response was not an array.");
  }

  return parsed.map((item) => validateMcq(item, difficulty));
}

function extractJsonArray(rawResponse: string): string {
  const fencedMatch = rawResponse.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);

  if (fencedMatch?.[1]) {
    return fencedMatch[1].trim();
  }

  const arrayStart = rawResponse.indexOf("[");
  const arrayEnd = rawResponse.lastIndexOf("]");

  if (arrayStart === -1 || arrayEnd === -1 || arrayEnd <= arrayStart) {
    throw new Error("No JSON array found in Ollama response.");
  }

  return rawResponse.slice(arrayStart, arrayEnd + 1).trim();
}

function validateMcq(item: unknown, difficulty: QuizDifficulty): GeneratedMcq {
  if (!item || typeof item !== "object") {
    throw new Error("Quiz item is invalid.");
  }

  const candidate = item as Record<string, unknown>;
  const question = toTrimmedString(candidate.question);
  const correctAnswer = toTrimmedString(candidate.correctAnswer);
  const explanation = toTrimmedString(candidate.explanation);
  const mcqDifficulty = candidate.difficulty ? toDifficulty(candidate.difficulty) : difficulty;

  if (!Array.isArray(candidate.options) || candidate.options.length !== 4) {
    throw new Error("Each quiz item must contain exactly 4 options.");
  }

  const options = candidate.options.map(toTrimmedString) as GeneratedMcq["options"];

  if (!options.includes(correctAnswer)) {
    throw new Error("Correct answer must match one of the provided options.");
  }

  return {
    question,
    options,
    correctAnswer,
    explanation,
    difficulty: mcqDifficulty,
  };
}

function toTrimmedString(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Expected a non-empty string value.");
  }

  return value.trim();
}

function toDifficulty(value: unknown): QuizDifficulty {
  const normalized = toTrimmedString(value).toLowerCase();

  if (normalized === "easy" || normalized === "medium" || normalized === "hard") {
    return normalized;
  }

  throw new Error("Difficulty must be easy, medium, or hard.");
}

function safeParseStrictMcqFormat(rawResponse: string, difficulty: QuizDifficulty, numberOfQuestions: number): GeneratedMcq[] {
  const normalized = rawResponse.replace(/\r\n/g, "\n").trim();

  const questions: (GeneratedMcq | null)[] = [];
  for (let i = 1; i <= numberOfQuestions; i++) {
    const q = parseStrictQuestionBlock(normalized, `Q${i}` as any);
    questions.push(q);
  }

  return questions
    .filter(Boolean)
    .map((q) => ({
      ...q!,
      difficulty,
    })) as GeneratedMcq[];
}

function parseStrictQuestionBlock(rawResponse: string, label: string): GeneratedMcq | null {
  const re = new RegExp(
    `${label}\\s*[:\\.-]\\s*([^\\n]+)\\n` +
      `A[\\.|\\)|:]\\s*([^\\n]+)\\n` +
      `B[\\.|\\)|:]\\s*([^\\n]+)\\n` +
      `C[\\.|\\)|:]\\s*([^\\n]+)\\n` +
      `D[\\.|\\)|:]\\s*([^\\n]+)\\n` +
      `Answer:\\s*([^\\n]+)(?:\\n|$)` +
      `(?:\\s*Explanation:\\s*([^\\n]*))?`,
    "m"
  );

  const match = rawResponse.match(re);
  if (!match) return null;

  const question = match[1].trim();
  const options = [match[2], match[3], match[4], match[5]].map((s) => s.trim()) as GeneratedMcq["options"];
  const rawAnswer = match[6].trim();
  const explanation = (match[7] ?? "").trim();

  let correctIndex = -1;
  const firstChar = rawAnswer[0];
  if (firstChar === "A" || firstChar === "B" || firstChar === "C" || firstChar === "D") {
    correctIndex = firstChar.charCodeAt(0) - "A".charCodeAt(0);
  } else {
    // Fallback: some models return the correct option text instead of the letter.
    const cleanedAnswer = rawAnswer.replace(/^[ABCD]\\s*\\|\\s*/i, "").trim();
    correctIndex =
      options.findIndex((opt) => opt === rawAnswer) ??
      options.findIndex((opt) => opt === cleanedAnswer) ??
      options.findIndex((opt) => opt.includes(cleanedAnswer) || cleanedAnswer.includes(opt));
  }

  if (correctIndex < 0 || correctIndex > 3) {
    // If we can't determine the correct option, treat the whole block as unparseable.
    return null;
  }

  return {
    question,
    options,
    correctAnswer: options[correctIndex],
    explanation,
  };
}

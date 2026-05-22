import { NextRequest } from "next/server";
import crypto from "crypto";

import { extractPdfText } from "@/lib/quiz-generator/pdf";
import { streamQuizGeneration } from "@/lib/quiz-generator/ollama-stream";
import type { QuizDifficulty } from "@/lib/quiz-generator/types";

export const runtime = "nodejs";

const DEFAULT_NUMBER_OF_QUESTIONS = 5;
const MIN_QUESTIONS = 1;
const MAX_QUESTIONS = 20;

type CacheEntry = {
  createdAtMs: number;
  difficulty: QuizDifficulty;
  numberOfQuestions: number;
  questions: unknown[];
};

const CACHE_TTL_MS = 10 * 60 * 1000;
const quizCache = new Map<string, CacheEntry>();

function cacheKey(extractedText: string, difficulty: QuizDifficulty, numberOfQuestions: number): string {
  return crypto
    .createHash("sha256")
    .update(`${difficulty}|${numberOfQuestions}|${extractedText}`)
    .digest("hex");
}

function getCached(key: string): CacheEntry | null {
  const hit = quizCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.createdAtMs > CACHE_TTL_MS) {
    quizCache.delete(key);
    return null;
  }
  return hit;
}

function setCached(key: string, entry: Omit<CacheEntry, "createdAtMs">) {
  quizCache.set(key, { ...entry, createdAtMs: Date.now() });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const uploadedFile = formData.get("file");
    const difficultyRaw = formData.get("difficulty");
    const numberOfQuestionsRaw = formData.get("numberOfQuestions");

    const difficulty: QuizDifficulty =
      difficultyRaw === "easy" || difficultyRaw === "medium" || difficultyRaw === "hard"
        ? difficultyRaw
        : "medium";

    const numberOfQuestions = Math.min(
      MAX_QUESTIONS,
      Math.max(MIN_QUESTIONS, parseInt(String(numberOfQuestionsRaw)) || DEFAULT_NUMBER_OF_QUESTIONS)
    );

    if (!(uploadedFile instanceof File)) {
      return new Response(JSON.stringify({ error: "No PDF file was uploaded." }), { status: 400 });
    }

    const isPdfType = uploadedFile.type === "application/pdf";
    const hasPdfName = uploadedFile.name.toLowerCase().endsWith(".pdf");

    if (!isPdfType && !hasPdfName) {
      return new Response(JSON.stringify({ error: "Invalid file type. Please upload a PDF." }), { status: 400 });
    }

    const fileBuffer = Buffer.from(await uploadedFile.arrayBuffer());
    const extractedText = await extractPdfText(fileBuffer);

    if (!extractedText) {
      return new Response(JSON.stringify({ error: "No readable text was found in the uploaded PDF." }), { status: 400 });
    }

    const key = cacheKey(extractedText, difficulty, numberOfQuestions);
    const cached = getCached(key);

    // Create a TransformStream for SSE
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          if (cached) {
            for (let i = 1; i <= cached.numberOfQuestions; i++) {
              const message = `data: ${JSON.stringify({ type: "progress", completed: i, total: cached.numberOfQuestions })}\n\n`;
              controller.enqueue(encoder.encode(message));
            }

            const complete = `data: ${JSON.stringify({ type: "complete", questions: cached.questions })}\n\n`;
            controller.enqueue(encoder.encode(complete));
            controller.close();
            return;
          }

          const finalizedQuestions: unknown[] = [];
          for await (const event of streamQuizGeneration(extractedText, {
            numberOfQuestions,
            difficulty,
          })) {
            if (event.type === "complete") {
              finalizedQuestions.splice(0, finalizedQuestions.length, ...(event.questions as unknown[]));
            }
            const message = `data: ${JSON.stringify(event)}\n\n`;
            controller.enqueue(encoder.encode(message));
          }

          if (finalizedQuestions.length) {
            setCached(key, {
              difficulty,
              numberOfQuestions,
              questions: finalizedQuestions,
            });
          }
          controller.close();
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Generation failed";
          const message = `data: ${JSON.stringify({ type: "error", error: errorMessage })}\n\n`;
          controller.enqueue(encoder.encode(message));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Quiz generation failed.";
    return new Response(JSON.stringify({ error: message }), { status: 500 });
  }
}

import { NextResponse } from "next/server";

import { extractPdfText, getPdfTextLimit } from "@/lib/quiz-generator/pdf";
import { generateQuizWithOllama } from "@/lib/quiz-generator/ollama";
import type { GeneratedQuizResponse, QuizDifficulty } from "@/lib/quiz-generator/types";

export const runtime = "nodejs";

const DEFAULT_NUMBER_OF_QUESTIONS = 5;
const MIN_QUESTIONS = 1;
const MAX_QUESTIONS = 20;

export async function POST(request: Request) {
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
      return NextResponse.json({ error: "No PDF file was uploaded." }, { status: 400 });
    }

    const isPdfType = uploadedFile.type === "application/pdf";
    const hasPdfName = uploadedFile.name.toLowerCase().endsWith(".pdf");

    if (!isPdfType && !hasPdfName) {
      return NextResponse.json({ error: "Invalid file type. Please upload a PDF." }, { status: 400 });
    }

    const fileBuffer = Buffer.from(await uploadedFile.arrayBuffer());
    const extractedText = await extractPdfText(fileBuffer);

    if (!extractedText) {
      return NextResponse.json({ error: "No readable text was found in the uploaded PDF." }, { status: 400 });
    }

    const quiz = await generateQuizWithOllama(extractedText, { numberOfQuestions, difficulty });
    const response: GeneratedQuizResponse = {
      quiz,
      extractedTextLength: extractedText.length,
    };

    return NextResponse.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Quiz generation failed.";
    const status = message.includes("Ollama") || message.includes("Unable to reach Ollama") ? 502 : 500;

    return NextResponse.json(
      {
        error: message,
        textLimit: getPdfTextLimit(),
      },
      { status }
    );
  }
}

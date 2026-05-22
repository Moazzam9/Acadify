'use server';
/**
 * @fileOverview A Genkit flow for generating multiple-choice quizzes from PDF documents.
 *
 * - generateQuizFromPdf - A function that handles the AI quiz generation process.
 * - GenerateQuizFromPdfInput - The input type for the generateQuizFromPdf function.
 * - GenerateQuizFromPdfOutput - The return type for the generateQuizFromPdf function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

const GenerateQuizFromPdfInputSchema = z.object({
  pdfDataUri: z
    .string()
    .describe(
      "A PDF document, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
  difficulty: z.enum(['easy', 'medium', 'hard']).describe('The desired difficulty level for the quiz questions.'),
  numberOfQuestions: z.number().int().min(1).max(20).describe('The number of multiple-choice questions to generate.'),
});
export type GenerateQuizFromPdfInput = z.infer<typeof GenerateQuizFromPdfInputSchema>;

const QuizQuestionSchema = z.object({
  questionText: z.string().describe('The text of the multiple-choice question.'),
  options: z.array(z.string()).length(4).describe('An array of four possible answer options.'),
  correctAnswer: z.string().describe('The correct answer from the options.'),
  explanation: z.string().describe('A brief explanation for the correct answer.'),
});

const GenerateQuizFromPdfOutputSchema = z.object({
  questions: z.array(QuizQuestionSchema).describe('An array of generated multiple-choice questions.'),
});
export type GenerateQuizFromPdfOutput = z.infer<typeof GenerateQuizFromPdfOutputSchema>;

export async function generateQuizFromPdf(input: GenerateQuizFromPdfInput): Promise<GenerateQuizFromPdfOutput> {
  return generateQuizFromPdfFlow(input);
}

const quizGenerationPrompt = ai.definePrompt({
  name: 'quizGenerationPrompt',
  input: { schema: GenerateQuizFromPdfInputSchema },
  output: { schema: GenerateQuizFromPdfOutputSchema },
  prompt: `You are an expert educator and quiz creator. Your task is to generate a multiple-choice quiz based on the provided PDF content.

The quiz should have {{numberOfQuestions}} questions with a difficulty level of '{{difficulty}}'.
Each question must have exactly four options, only one of which is correct.
For each question, also provide an explanation for the correct answer.

Carefully read the content from the following PDF document:
{{media url=pdfDataUri}}

Generate the quiz in JSON format according to the output schema. Ensure all fields are present and correctly formatted.

Example of a single question structure:
{
  "questionText": "What is the capital of France?",
  "options": ["Berlin", "Madrid", "Paris", "Rome"],
  "correctAnswer": "Paris",
  "explanation": "Paris is the capital and most populous city of France."
}
`,
});

const generateQuizFromPdfFlow = ai.defineFlow(
  {
    name: 'generateQuizFromPdfFlow',
    inputSchema: GenerateQuizFromPdfInputSchema,
    outputSchema: GenerateQuizFromPdfOutputSchema,
  },
  async (input) => {
    // The model automatically processes the PDF data URI as a media part.
    const { output } = await quizGenerationPrompt(input);
    return output!;
  }
);

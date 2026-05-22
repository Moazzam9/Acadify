'use server';
/**
 * @fileOverview This file implements a Genkit flow for providing AI-generated intelligent feedback to students on quiz results.
 *
 * - provideQuizFeedback - A function that orchestrates the generation of detailed feedback.
 * - QuizFeedbackInput - The input type for the provideQuizFeedback function, containing quiz results.
 * - QuizFeedbackOutput - The return type for the provideQuizFeedback function, containing structured feedback.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';

/**
 * Schema for a single question's input for feedback generation.
 * @property questionText - The text of the quiz question.
 * @property correctAnswer - The correct answer for the question.
 * @property studentAnswer - The answer submitted by the student.
 * @property isCorrect - Whether the student submitted the correct answer.
 */
const QuestionFeedbackInputSchema = z.object({
  questionText: z.string().describe('The text of the quiz question.'),
  correctAnswer: z.string().describe('The correct answer for the question.'),
  studentAnswer: z.string().describe('The answer submitted by the student.'),
  isCorrect: z.boolean().describe('Whether the student submitted the correct answer.'),
});

/**
 * Input schema for the overall quiz feedback generation flow.
 * @property quizResults - An array of results for each quiz question.
 * @property quizContext - Optional context or subject matter of the quiz to help generate more relevant feedback.
 */
const QuizFeedbackInputSchema = z.object({
  quizResults: z.array(QuestionFeedbackInputSchema).describe('An array of results for each quiz question.'),
  quizContext: z.string().optional().describe('Optional context or subject matter of the quiz to help generate more relevant feedback.'),
});
export type QuizFeedbackInput = z.infer<typeof QuizFeedbackInputSchema>;

/**
 * Schema for a single question's output feedback.
 * @property questionText - The text of the quiz question.
 * @property explanation - A detailed explanation of the correct answer and the underlying concept.
 * @property whyWrong - An explanation of why the student's submitted answer was incorrect, referencing the correct concept.
 * @property improvementTopics - A list of specific topics or concepts the student should review to improve understanding related to this question.
 */
const QuestionFeedbackOutputSchema = z.object({
  questionText: z.string().describe('The text of the quiz question.'),
  explanation: z.string().describe('A detailed explanation of the correct answer and the underlying concept.'),
  whyWrong: z.string().describe('An explanation of why the student\'s submitted answer was incorrect, referencing the correct concept.'),
  improvementTopics: z.array(z.string()).describe('A list of specific topics or concepts the student should review to improve understanding related to this question.'),
});

/**
 * Output schema for the overall quiz feedback generation flow.
 * @property feedback - An array of detailed feedback for each quiz question.
 * @property overallSuggestions - Overall suggestions for the student based on their quiz performance.
 */
const QuizFeedbackOutputSchema = z.object({
  feedback: z.array(QuestionFeedbackOutputSchema).describe('An array of detailed feedback for each quiz question.'),
  overallSuggestions: z.string().optional().describe('Overall suggestions for the student based on their quiz performance.'),
});
export type QuizFeedbackOutput = z.infer<typeof QuizFeedbackOutputSchema>;

/**
 * Provides AI-generated personalized feedback on quiz results.
 * This function orchestrates the call to the Genkit flow to generate explanations,
 * identify mistakes, and suggest improvement topics for a student's quiz submission.
 *
 * @param input - The student's quiz results, including questions, correct answers, and student answers.
 * @returns A promise that resolves to the detailed quiz feedback.
 */
export async function provideQuizFeedback(input: QuizFeedbackInput): Promise<QuizFeedbackOutput> {
  return studentAiIntelligentFeedbackFlow(input);
}

/**
 * Defines the Genkit prompt for generating personalized quiz feedback.
 * It takes structured quiz results and context to produce detailed explanations,
 * error analyses, and actionable improvement topics.
 */
const quizFeedbackPrompt = ai.definePrompt({
  name: 'quizFeedbackPrompt',
  input: { schema: QuizFeedbackInputSchema },
  output: { schema: QuizFeedbackOutputSchema },
  prompt: `You are an intelligent AI tutor designed to provide detailed, personalized feedback on quiz results to help students learn effectively.

{{#if quizContext}}
The quiz context is: {{{quizContext}}}
{{/if}}

Here are the student's quiz results. For each question, provide a thorough explanation of the correct answer, clarify why the student's submitted answer was incorrect (if applicable), and suggest specific topics for improvement.

At the end, provide an overall summary of improvement topics based on the entire quiz performance. If all answers were correct, provide encouraging feedback and suggest advanced topics.

Quiz Results:
{{#each quizResults}}
  Question: "{{{questionText}}}"
  Correct Answer: "{{{correctAnswer}}}"
  Student's Answer: "{{{studentAnswer}}}"
  Is Correct: {{isCorrect}}
{{/each}}`,
});

/**
 * Defines the Genkit flow for the student AI intelligent feedback system.
 * This flow takes quiz results as input, uses the AI prompt to generate feedback,
 * and returns the structured feedback.
 */
const studentAiIntelligentFeedbackFlow = ai.defineFlow(
  {
    name: 'studentAiIntelligentFeedbackFlow',
    inputSchema: QuizFeedbackInputSchema,
    outputSchema: QuizFeedbackOutputSchema,
  },
  async (input) => {
    const { output } = await quizFeedbackPrompt(input);
    if (!output) {
      throw new Error('Failed to generate quiz feedback: AI output was empty.');
    }
    return output;
  }
);

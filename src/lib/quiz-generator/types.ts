export type QuizDifficulty = "easy" | "medium" | "hard";

export interface GeneratedMcq {
  question: string;
  options: [string, string, string, string];
  correctAnswer: string;
  explanation: string;
  difficulty?: QuizDifficulty;
}

export interface GeneratedQuizResponse {
  quiz: GeneratedMcq[];
  extractedTextLength: number;
}

export interface QuizGenerationOptions {
  numberOfQuestions: number;
  difficulty: QuizDifficulty;
}

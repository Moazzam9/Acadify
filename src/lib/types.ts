export type UserRole = 'ADMIN' | 'TEACHER' | 'STUDENT';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  xp: number;
  level: number;
  badges: string[];
}

export interface Class {
  id: string;
  name: string;
  teacherId: string;
  studentIds: string[];
  description: string;
  enrollmentCode?: string;
}

export interface Quiz {
  id: string;
  classId: string;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  questions: QuizQuestion[];
  createdAt: string;
  expirationDate?: string;
  timerDurationMinutes?: number;
  isAiGenerated?: boolean;
  creatorId: string;
}

export interface QuizQuestion {
  id: string;
  questionText: string;
  options: string[];
  correctAnswer: string;
  explanation: string;
}

export interface Submission {
  id: string;
  quizId: string;
  studentId: string;
  score: number;
  answers: Record<string, string>; // questionId -> answer
  feedback?: {
    overallSuggestions: string;
    details: {
      questionId: string;
      whyWrong: string;
      explanation: string;
      improvementTopics: string[];
    }[];
  };
  submittedAt: string;
}

export interface ClassResource {
  id: string;
  classId: string;
  title: string;
  type: 'pdf' | 'link';
  url: string;
  createdAt: string;
}

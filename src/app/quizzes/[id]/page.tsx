"use client";

import { useEffect, useState, useMemo, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useUser, useFirestore, useMemoFirebase, useCollection, useDoc } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { BrainCircuit, ChevronRight, ChevronLeft, Send, Timer, AlertTriangle, Loader2, XCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { doc, collection, query, where, limit } from 'firebase/firestore';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { grantXp } from '@/firebase/gamification';

function QuizTakingPageContent() {
  const { id } = useParams();
  const searchParams = useSearchParams();
  const classId = searchParams.get('classId');
  const router = useRouter();
  const firestore = useFirestore();
  const { user } = useUser();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [timeLeft, setTimeLeft] = useState(600); 
  const [isExpired, setIsExpired] = useState(false);

  const quizRef = useMemoFirebase(() => {
    if (!firestore || !id) return null;
    return doc(firestore, 'quizzes', id as string);
  }, [firestore, id]);

  const { data: quiz, isLoading: isQuizLoading } = useDoc(quizRef);

  const questionsRef = useMemoFirebase(() => {
    if (!firestore || !id) return null;
    return collection(firestore, 'quizzes', id as string, 'questions');
  }, [firestore, id]);

  const { data: questions, isLoading: isQuestionsLoading } = useCollection(questionsRef);

  const existingSubmissionQuery = useMemoFirebase(() => {
    if (!firestore || !id || !user) return null;
    return query(
      collection(firestore, 'quizSubmissions'),
      where('quizId', '==', id),
      where('studentId', '==', user.uid),
      limit(1)
    );
  }, [firestore, id, user]);

  const { data: existingSubmissions, isLoading: isCheckingSubmissions } = useCollection(existingSubmissionQuery);

  useEffect(() => {
    if (existingSubmissions && existingSubmissions.length > 0) {
      toast({ title: "Already Submitted", description: "Redirecting to your results..." });
      router.push(`/dashboard/submissions/${existingSubmissions[0].id}`);
    }
  }, [existingSubmissions, router]);

  useEffect(() => {
    if (quiz) {
      if (quiz.timerDurationMinutes) {
        setTimeLeft(quiz.timerDurationMinutes * 60);
      }
      if (quiz.expirationDate) {
        const expDate = new Date(quiz.expirationDate);
        if (expDate < new Date()) {
          setIsExpired(true);
        }
      }
    }
  }, [quiz]);

  useEffect(() => {
    if (isExpired) return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          if (prev === 1) handleSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isExpired]);

  const handleOptionSelect = (val: string) => {
    if (!questions) return;
    setAnswers({ ...answers, [questions[currentIdx].id]: parseInt(val) });
  };

  const handleNext = () => {
    if (questions && currentIdx < questions.length - 1) {
      setCurrentIdx(currentIdx + 1);
    }
  };

  const handlePrev = () => {
    if (currentIdx > 0) {
      setCurrentIdx(currentIdx - 1);
    }
  };

  const handleSubmit = async () => {
    if (!quiz || !questions || !user || !firestore || isSubmitting) return;

    setIsSubmitting(true);
    toast({ title: "Evaluating...", description: quiz.isAiGenerated ? "AI is analyzing your performance." : "Finalizing your results." });

    try {
      let correctCount = 0;
      questions.forEach(q => {
        if (answers[q.id] === q.correctAnswerIndex) correctCount++;
      });
      const finalScore = (correctCount / questions.length) * 100;

      let feedbackData: Array<{
        questionText: string;
        explanation: string;
        whyWrong: string;
        improvementTopics: string[];
      }> = [];
      const fallbackFeedback = questions.map(q => ({
        questionText: q.text,
        explanation: q.explanation || "No explanation provided.",
        whyWrong: answers[q.id] === q.correctAnswerIndex ? "You got this right!" : "Incorrect answer.",
        improvementTopics: []
      }));

      // Genkit/Gemini feedback disabled by request.
      // Use deterministic, local fallback feedback for all quizzes.
      feedbackData = fallbackFeedback;

      const submissionRef = doc(collection(firestore, 'quizSubmissions'));
      const submissionData = {
        id: submissionRef.id,
        quizId: quiz.id,
        classId: classId || 'independent',
        studentId: user.uid,
        submittedAt: new Date().toISOString(),
        score: finalScore,
        totalCorrectAnswers: correctCount,
        totalQuestions: questions.length,
        isCompleted: true,
        answers: answers,
        quizTeachersReadAccess: { [quiz.creatorId]: true }
      };

      setDocumentNonBlocking(submissionRef, submissionData, {});

      feedbackData.forEach((f, idx) => {
        const question = questions[idx];
        const answerRef = doc(collection(firestore, 'quizSubmissions', submissionRef.id, 'quizAnswers'));
        setDocumentNonBlocking(answerRef, {
          id: answerRef.id,
          submissionId: submissionRef.id,
          questionId: question.id,
          studentAnswerIndex: answers[question.id] ?? -1,
          isCorrect: answers[question.id] === question.correctAnswerIndex,
          aiExplanation: f.explanation,
          aiWrongAnswerFeedback: f.whyWrong,
          aiImprovementSuggestion: f.improvementTopics.join(', ')
        }, {});
      });

      // Grant XP: 50 base for attempt + 1 XP per 1% scored
      const xpToGrant = 50 + Math.round(finalScore);
      grantXp(firestore, user.uid, xpToGrant);

      toast({ title: "Quiz Completed!", description: `You scored ${finalScore.toFixed(0)}% and earned ${xpToGrant} XP!` });
      router.push(`/dashboard/submissions/${submissionRef.id}`);
    } catch (error) {
      console.error(error);
      toast({ variant: "destructive", title: "Error", description: "Could not process submission." });
      setIsSubmitting(false);
    }
  };

  if (isQuizLoading || isQuestionsLoading || isCheckingSubmissions) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    );
  }

  if (isExpired) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 p-6">
        <div className="p-8 bg-destructive/10 rounded-[3rem] text-destructive">
          <XCircle className="h-24 w-24" />
        </div>
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-headline font-bold">Quiz Expired</h2>
          <p className="text-muted-foreground max-w-sm">This assessment is no longer available as the deadline has passed.</p>
        </div>
        <Button onClick={() => router.push('/dashboard')} className="clay-button-primary h-12 px-8">Return to Dashboard</Button>
      </div>
    );
  }

  if (!quiz || !questions || questions.length === 0) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Quiz not found or has no questions.</p>
        <Button onClick={() => router.push('/dashboard')}>Go Back</Button>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx];
  const progress = ((currentIdx + 1) / questions.length) * 100;
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  return (
    <div className="min-h-screen bg-muted/20 p-6 flex items-center justify-center">
      <div className="max-w-3xl w-full space-y-6">
        <div className="flex items-center justify-between bg-background p-4 rounded-2xl shadow-sm border">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-2 rounded-lg">
              <BrainCircuit className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="font-bold flex items-center gap-2">
                {quiz.title}
                {!quiz.isAiGenerated && <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full uppercase tracking-tighter">Manual</span>}
              </h2>
              <p className="text-xs text-muted-foreground">Question {currentIdx + 1} of {questions.length}</p>
            </div>
          </div>
          <div className={`flex items-center gap-2 font-mono font-bold ${timeLeft < 60 ? 'text-destructive animate-pulse' : ''}`}>
            <Timer className="h-4 w-4" />
            {minutes}:{seconds.toString().padStart(2, '0')}
          </div>
        </div>

        <Progress value={progress} className="h-2" />

        <Card className="shadow-xl">
          <CardHeader>
            <CardTitle className="text-xl leading-relaxed">{currentQuestion.text}</CardTitle>
          </CardHeader>
          <CardContent>
            <RadioGroup 
              value={answers[currentQuestion.id]?.toString()} 
              onValueChange={handleOptionSelect}
              className="space-y-3"
            >
              {currentQuestion.options.map((opt: string, i: number) => (
                <div 
                  key={i} 
                  className={`flex items-center space-x-3 p-4 rounded-xl border-2 transition-all cursor-pointer hover:bg-muted/30 ${answers[currentQuestion.id] === i ? 'border-primary bg-primary/5' : 'border-transparent bg-muted/10'}`}
                  onClick={() => handleOptionSelect(i.toString())}
                >
                  <RadioGroupItem value={i.toString()} id={`opt-${i}`} />
                  <Label htmlFor={`opt-${i}`} className="flex-1 cursor-pointer font-medium">{opt}</Label>
                </div>
              ))}
            </RadioGroup>
          </CardContent>
          <CardFooter className="flex justify-between gap-4 border-t pt-6">
            <Button variant="ghost" onClick={handlePrev} disabled={currentIdx === 0}>
              <ChevronLeft className="mr-2 h-4 w-4" /> Previous
            </Button>
            {currentIdx === questions.length - 1 ? (
              <Button 
                className="bg-success hover:bg-success/90 text-white" 
                onClick={handleSubmit} 
                disabled={isSubmitting}
              >
                {isSubmitting ? "Processing..." : "Submit Assessment"} <Send className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={handleNext}>
                Next Question <ChevronRight className="ml-2 h-4 w-4" />
              </Button>
            )}
          </CardFooter>
        </Card>

        {timeLeft === 0 && (
          <div className="bg-destructive/10 text-destructive p-4 rounded-xl border border-destructive/20 flex items-center gap-3">
            <AlertTriangle className="h-5 w-5" />
            <span className="font-bold">Time is up! Your answers will be submitted automatically.</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function QuizTakingPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
      </div>
    }>
      <QuizTakingPageContent />
    </Suspense>
  );
}

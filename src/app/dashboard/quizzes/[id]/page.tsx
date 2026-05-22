
"use client";

import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ChevronLeft, BrainCircuit, Clock, Calendar, CheckCircle2, AlertCircle } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { doc, collection } from 'firebase/firestore';
import { format } from 'date-fns';

export default function TeacherQuizDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const firestore = useFirestore();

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

  if (isQuizLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4">
        <AlertCircle className="h-12 w-12 text-destructive" />
        <h2 className="text-2xl font-bold">Quiz Not Found</h2>
        <Button onClick={() => router.back()}>Go Back</Button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-20 animate-in fade-in duration-300">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" className="clay-button bg-card" onClick={() => router.back()}>
          <ChevronLeft className="h-6 w-6" />
        </Button>
        <div>
          <h1 className="text-3xl font-headline font-bold">{quiz.title}</h1>
          <p className="text-muted-foreground">{quiz.description}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="clay-card border-none p-6 flex flex-col gap-2">
          <Badge variant="secondary" className="w-fit clay-badge mb-2">Difficulty</Badge>
          <span className="text-2xl font-bold capitalize">{quiz.overallDifficulty}</span>
        </Card>
        <Card className="clay-card border-none p-6 flex flex-col gap-2">
          <Badge variant="secondary" className="w-fit clay-badge mb-2">Timer</Badge>
          <span className="text-2xl font-bold flex items-center gap-2">
            <Clock className="h-5 w-5" /> {quiz.timerDurationMinutes || 'No Timer'}
          </span>
        </Card>
        <Card className="clay-card border-none p-6 flex flex-col gap-2">
          <Badge variant="secondary" className="w-fit clay-badge mb-2">Created</Badge>
          <span className="text-2xl font-bold flex items-center gap-2">
            <Calendar className="h-5 w-5" /> {format(new Date(quiz.createdAt), 'MMM dd, yyyy')}
          </span>
        </Card>
      </div>

      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-headline font-bold flex items-center gap-2">
            Questions <Badge className="bg-primary/10 text-primary border-none">{questions?.length || 0}</Badge>
          </h2>
          {quiz.isAiGenerated && (
            <Badge variant="outline" className="clay-badge border-primary/20 text-primary flex items-center gap-1">
              <BrainCircuit className="h-3 w-3" /> AI Generated
            </Badge>
          )}
        </div>

        {isQuestionsLoading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-40 w-full" />)
        ) : (
          <div className="space-y-6">
            {questions?.map((q, idx) => (
              <Card key={q.id} className="clay-card border-none overflow-hidden">
                <CardHeader className="bg-muted/5 border-b">
                  <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">Question {idx + 1}</span>
                  <CardTitle className="text-lg">{q.text}</CardTitle>
                </CardHeader>
                <CardContent className="p-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {q.options.map((opt: string, optIdx: number) => (
                      <div 
                        key={optIdx} 
                        className={`p-4 rounded-xl border flex items-center justify-between ${optIdx === q.correctAnswerIndex ? 'bg-success/5 border-success/30' : 'bg-background'}`}
                      >
                        <span className={optIdx === q.correctAnswerIndex ? 'font-bold text-success' : ''}>
                          {opt}
                        </span>
                        {optIdx === q.correctAnswerIndex && <CheckCircle2 className="h-4 w-4 text-success" />}
                      </div>
                    ))}
                  </div>
                  {q.explanation && (
                    <div className="mt-6 p-4 rounded-xl bg-primary/5 border border-primary/10">
                      <p className="text-xs font-bold text-primary uppercase tracking-widest mb-1">Teacher's Explanation</p>
                      <p className="text-sm text-muted-foreground">{q.explanation}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

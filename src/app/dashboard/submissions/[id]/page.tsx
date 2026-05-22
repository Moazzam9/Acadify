
"use client";

import { useFirestore, useDoc, useMemoFirebase, useCollection } from '@/firebase';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
  CheckCircle2, 
  XCircle, 
  ArrowLeft, 
  BookOpen,
  Award,
  Loader2
} from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { doc, collection } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';

export default function SubmissionDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const firestore = useFirestore();

  const submissionRef = useMemoFirebase(() => {
    if (!firestore || !id) return null;
    return doc(firestore, 'quizSubmissions', id as string);
  }, [firestore, id]);

  const { data: submission, isLoading: isSubLoading } = useDoc(submissionRef);

  const quizRef = useMemoFirebase(() => {
    if (!firestore || !submission) return null;
    return doc(firestore, 'quizzes', submission.quizId);
  }, [firestore, submission]);

  const { data: quiz } = useDoc(quizRef);

  const answersRef = useMemoFirebase(() => {
    if (!firestore || !id) return null;
    return collection(firestore, 'quizSubmissions', id as string, 'quizAnswers');
  }, [firestore, id]);

  const { data: answers, isLoading: isAnswersLoading } = useCollection(answersRef);

  const questionsRef = useMemoFirebase(() => {
    if (!firestore || !submission) return null;
    return collection(firestore, 'quizzes', submission.quizId, 'questions');
  }, [firestore, submission]);

  const { data: questions } = useCollection(questionsRef);

  const isLoading = isSubLoading || isAnswersLoading;

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div className="flex items-center justify-between">
        <Button variant="ghost" onClick={() => router.push('/dashboard')}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Dashboard
        </Button>
      </div>

      <div className="flex justify-center">
        <Card className="w-full max-w-md border-t-4 border-t-primary shadow-lg overflow-hidden">
          <div className="bg-primary/10 p-8 text-center border-b">
            {isLoading ? (
              <Skeleton className="h-12 w-24 mx-auto mb-2" />
            ) : (
              <div className="relative inline-block">
                <div className="text-5xl font-bold text-primary mb-2">{submission?.score?.toFixed(0) || 0}%</div>
                <Award className="absolute -top-4 -right-4 h-8 w-8 text-amber-500" />
              </div>
            )}
            <p className="text-sm text-muted-foreground font-medium uppercase tracking-widest">Final Grade</p>
          </div>
          <CardContent className="p-6 space-y-4">
            <div className="flex justify-between items-center py-2 border-b">
              <span className="text-muted-foreground">Correct</span>
              {isLoading ? <Skeleton className="h-4 w-12" /> : <span className="font-bold">{submission?.totalCorrectAnswers} / {submission?.totalQuestions}</span>}
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="text-muted-foreground">Date</span>
              {isLoading ? <Skeleton className="h-4 w-24" /> : <span className="font-bold">{submission?.submittedAt ? new Date(submission.submittedAt).toLocaleDateString() : '--'}</span>}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <h2 className="text-2xl font-headline font-bold">Question Review</h2>
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)
        ) : (
          <Accordion type="single" collapsible className="space-y-4">
            {questions?.map((q, idx) => {
              const answerDetail = answers?.find(a => a.questionId === q.id);
              const isCorrect = answerDetail?.isCorrect;

              return (
                <AccordionItem key={q.id} value={q.id} className="border rounded-xl bg-card overflow-hidden">
                  <AccordionTrigger className="px-6 hover:no-underline">
                    <div className="flex items-center gap-4 text-left">
                      <div className={`p-2 rounded-full ${isCorrect ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}`}>
                        {isCorrect ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                      </div>
                      <div>
                        <span className="text-xs font-bold text-muted-foreground uppercase">Question {idx + 1}</span>
                        <p className="font-bold line-clamp-1">{q.text}</p>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="px-6 pb-6">
                    <div className="space-y-6 pt-4 border-t">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                         <div className="p-4 rounded-xl border bg-muted/10">
                          <p className="text-xs font-bold uppercase text-muted-foreground mb-1">Your Answer</p>
                          <p className={isCorrect ? 'text-success font-bold' : 'text-destructive font-bold'}>
                            {answerDetail?.studentAnswerIndex !== -1 ? q.options[answerDetail?.studentAnswerIndex] : "Not answered"}
                          </p>
                        </div>
                        <div className="p-4 rounded-xl border bg-success/5 border-success/20">
                          <p className="text-xs font-bold uppercase text-success mb-1">Correct Answer</p>
                          <p className="text-success font-bold">{q.options[q.correctAnswerIndex]}</p>
                        </div>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-start gap-3 p-4 rounded-xl bg-primary/5 border border-primary/20">
                          <BookOpen className="h-5 w-5 text-primary mt-1" />
                          <div>
                            <p className="font-bold text-sm">Conceptual Explanation</p>
                            <p className="text-sm text-muted-foreground mt-1">{answerDetail?.aiExplanation}</p>
                          </div>
                        </div>

                        {!isCorrect && (
                          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-500/5 border border-amber-500/20">
                            <XCircle className="h-5 w-5 text-amber-500 mt-1" />
                            <div>
                              <p className="font-bold text-sm text-amber-600">Why it was incorrect</p>
                              <p className="text-sm text-muted-foreground mt-1">{answerDetail?.aiWrongAnswerFeedback}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        )}
      </div>
    </div>
  );
}


"use client";

import { type ComponentProps, useState, useEffect, useRef } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BrainCircuit, Upload, Loader2, CheckCircle, FileText, Plus, Trash2, Edit3, Clock, Calendar, Download, Sparkles } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { exportQuizToPdf } from '@/lib/quiz-generator/pdf-export';
import { collection, doc, query, where } from 'firebase/firestore';
import { setDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

type QuizDifficulty = 'easy' | 'medium' | 'hard';

type GeneratedMcq = {
  question: string;
  options: [string, string, string, string];
  correctAnswer: string;
  explanation: string;
  difficulty?: QuizDifficulty;
};

type GeneratedQuizResponse = {
  quiz: GeneratedMcq[];
  extractedTextLength: number;
  error?: string;
};

export default function AILabPage() {
  const router = useRouter();
  const { user } = useUser();
  const firestore = useFirestore();

  // Common State
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [numberOfQuestions, setNumberOfQuestions] = useState<number>(5);
  const [targetClassId, setTargetClassId] = useState<string>('none');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedQuiz, setGeneratedQuiz] = useState<any>(null);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [completedQuestions, setCompletedQuestions] = useState(0);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // AI Mode State
  const [file, setFile] = useState<File | null>(null);
  const [aiQuizTitle, setAiQuizTitle] = useState<string>('');
  const [aiTimerDuration, setAiTimerDuration] = useState<number>(10);
  const [aiExpirationDate, setAiExpirationDate] = useState<string>('');

  // Manual Mode State
  const [manualTitle, setManualTitle] = useState('');
  const [manualDesc, setManualDesc] = useState('');
  const [timerDuration, setTimerDuration] = useState<number>(10);
  const [expirationDate, setExpirationDate] = useState<string>('');
  const [manualQuestions, setManualQuestions] = useState([
    { text: '', options: ['', '', '', ''], correctAnswerIndex: 0, explanation: '' }
  ]);

  const classesQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return query(collection(firestore, 'classes'), where('teacherId', '==', user.uid));
  }, [firestore, user]);

  const { data: teacherClasses } = useCollection(classesQuery);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0] ?? null;

    if (!selectedFile) {
      setFile(null);
      return;
    }

    const isPdf = selectedFile.type === 'application/pdf' || selectedFile.name.toLowerCase().endsWith('.pdf');

    if (!isPdf) {
      toast({ variant: "destructive", title: "Invalid file", description: "Please choose a PDF document." });
      e.target.value = '';
      setFile(null);
      return;
    }

    setFile(selectedFile);
  };

  const handleGenerateAI = async () => {
    if (!file || !user || !firestore) {
      toast({ variant: "destructive", title: "Missing Requirements", description: "Please upload a PDF." });
      return;
    }

    setIsGenerating(true);
    setGenerationProgress(0);
    setCompletedQuestions(0);

    try {
      // Use streaming API for real-time progress
      const formData = new FormData();
      formData.append('file', file);
      formData.append('difficulty', difficulty);
      formData.append('numberOfQuestions', String(numberOfQuestions));

      const response = await fetch('/api/generate-quiz-stream', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        let details = '';
        try {
          const contentType = response.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = await response.json() as any;
            details = json?.error ? String(json.error) : JSON.stringify(json);
          } else {
            details = await response.text();
          }
        } catch {
          // ignore parse errors
        }

        const suffix = details ? `\n${details}` : '';
        throw new Error(`Failed to start generation (HTTP ${response.status}).${suffix}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      
      if (!reader) {
        throw new Error('Failed to read response stream.');
      }

      let buffer = '';
      let questions: any[] = [];

      while (true) {
        const { done, value } = await reader.read();
        
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        
        // Process SSE events
        const lines = buffer.split('\n');
        buffer = lines.pop() || ''; // Keep incomplete line in buffer
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const event = JSON.parse(line.slice(6));
              
              if (event.type === 'progress') {
                // Update real progress based on completed questions
                setCompletedQuestions(event.completed);
                setGenerationProgress((event.completed / event.total) * 100);
              } else if (event.type === 'complete') {
                questions = event.questions;
                setCompletedQuestions(event.questions.length);
                setGenerationProgress(100);
              } else if (event.type === 'error') {
                throw new Error(event.error);
              }
            } catch (e) {
              if (e instanceof SyntaxError) continue;
              throw e;
            }
          }
        }
      }

      if (questions.length === 0) {
        throw new Error('The AI did not return any quiz questions.');
      }

      const seen = new Set<string>();
      const dedupedQuestions = questions.filter((q) => {
        const key = String(q?.question ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
        if (!key) return false;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });

      const finalizedQuestions = dedupedQuestions.slice(0, numberOfQuestions);

      if (finalizedQuestions.length === 0) {
        throw new Error('The AI did not return any quiz questions.');
      }

      const quizRef = doc(collection(firestore, 'quizzes'));
      const quizData = {
        id: quizRef.id,
        title: aiQuizTitle.trim() || `Quiz: ${file.name.replace(/\.pdf$/i, '')}`,
        description: `AI generated assessment based on ${file.name}.`,
        creatorId: user.uid,
        overallDifficulty: getOverallDifficulty(finalizedQuestions),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        classIds: targetClassId !== 'none' ? [targetClassId] : [],
        isAiGenerated: true,
        timerDurationMinutes: aiTimerDuration,
        expirationDate: aiExpirationDate || null,
      };

      const formattedQuestions = finalizedQuestions.map((q) => ({
        text: q.question,
        options: q.options,
        correctAnswer: q.correctAnswer,
        correctAnswerIndex: q.options.indexOf(q.correctAnswer),
        explanation: q.explanation,
        difficulty: q.difficulty || difficulty,
      }));

      saveQuizToFirestore(quizRef, quizData, formattedQuestions);

      setGeneratedQuiz({ ...quizData, questions: formattedQuestions });
      toast({ title: "Quiz Generated!", description: "Your AI-crafted quiz is ready." });
    } catch (error) {
      console.error(error);
      toast({
        variant: "destructive",
        title: "Generation Failed",
        description: error instanceof Error ? error.message : "AI service error.",
      });
    } finally {
      setIsGenerating(false);
      setGenerationProgress(0);
      setCompletedQuestions(0);
    }
  };

  const handleManualAddQuestion = () => {
    setManualQuestions([...manualQuestions, { text: '', options: ['', '', '', ''], correctAnswerIndex: 0, explanation: '' }]);
  };

  const handleManualRemoveQuestion = (idx: number) => {
    if (manualQuestions.length <= 1) return;
    setManualQuestions(manualQuestions.filter((_, i) => i !== idx));
  };

  const handleManualQuestionChange = (idx: number, field: string, value: any) => {
    const updated = [...manualQuestions];
    if (field === 'text') updated[idx].text = value;
    if (field === 'correctAnswerIndex') updated[idx].correctAnswerIndex = value;
    if (field === 'explanation') updated[idx].explanation = value;
    setManualQuestions(updated);
  };

  const handleManualOptionChange = (qIdx: number, oIdx: number, value: string) => {
    const updated = [...manualQuestions];
    updated[qIdx].options[oIdx] = value;
    setManualQuestions(updated);
  };

  const handleManualSave = async () => {
    if (!manualTitle || !user || !firestore) {
      toast({ variant: "destructive", title: "Missing Info", description: "Please provide a title." });
      return;
    }

    const hasEmptyQuestions = manualQuestions.some(q => !q.text || q.options.some(o => !o));
    if (hasEmptyQuestions) {
      toast({ variant: "destructive", title: "Incomplete Questions", description: "Please fill all question text and options." });
      return;
    }

    setIsGenerating(true);
    const quizRef = doc(collection(firestore, 'quizzes'));
    const quizData = {
      id: quizRef.id,
      title: manualTitle,
      description: manualDesc || 'Manually created assessment.',
      creatorId: user.uid,
      overallDifficulty: difficulty,
      timerDurationMinutes: timerDuration || 10,
      expirationDate: expirationDate || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      classIds: targetClassId !== 'none' ? [targetClassId] : [],
      isAiGenerated: false,
    };

    saveQuizToFirestore(quizRef, quizData, manualQuestions);
    setGeneratedQuiz({ ...quizData, questions: manualQuestions });
    toast({ title: "Quiz Saved!", description: "Your manual quiz has been created." });
    setIsGenerating(false);
  };

  const saveQuizToFirestore = (quizRef: any, quizData: any, questions: any[]) => {
    setDocumentNonBlocking(quizRef, quizData, {});

    if (targetClassId !== 'none') {
      const classRef = doc(firestore, 'classes', targetClassId);
      const targetClass = teacherClasses?.find(c => c.id === targetClassId);
      if (targetClass) {
        updateDocumentNonBlocking(classRef, {
          quizIds: [...(targetClass.quizIds || []), quizRef.id]
        });
      }
    }

    questions.forEach((q: any) => {
      const qRef = doc(collection(firestore, 'quizzes', quizRef.id, 'questions'));
      setDocumentNonBlocking(qRef, {
        id: qRef.id,
        quizId: quizRef.id,
        text: q.text || q.questionText,
        options: q.options,
        correctAnswerIndex: q.correctAnswerIndex,
        explanation: q.explanation || '',
        difficulty: q.difficulty || difficulty,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }, {});
    });
  };

  const getOverallDifficulty = (questions: { difficulty?: QuizDifficulty }[]): QuizDifficulty => {
    const counts = questions.reduce(
      (acc, question) => {
        const key = question.difficulty || 'medium';
        acc[key] += 1;
        return acc;
      },
      { easy: 0, medium: 0, hard: 0 }
    );

    return (Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] as QuizDifficulty) || 'medium';
  };

  const getDifficultyBadgeVariant = (value: QuizDifficulty): ComponentProps<typeof Badge>["variant"] => {
    if (value === 'easy') return 'secondary';
    if (value === 'hard') return 'destructive';
    return 'default';
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-20">
      <div className="flex items-center gap-4">
        <div className="bg-secondary/10 p-3 rounded-2xl">
          <BrainCircuit className="h-8 w-8 text-secondary" />
        </div>
        <div>
          <h1 className="text-3xl font-headline font-bold">Quiz Lab</h1>
          <p className="text-muted-foreground">Transform materials or your own thoughts into assessments.</p>
        </div>
      </div>

      {!generatedQuiz ? (
        <Tabs defaultValue="ai" className="w-full">
          <TabsList className="bg-muted/30 p-1 rounded-2xl mb-8 flex w-full max-w-md mx-auto">
            <TabsTrigger value="ai" className="flex-1 rounded-xl py-2 font-bold">AI Generator</TabsTrigger>
            <TabsTrigger value="manual" className="flex-1 rounded-xl py-2 font-bold"><Edit3 className="h-4 w-4 mr-2" /> Manual Creator</TabsTrigger>
          </TabsList>

          <TabsContent value="ai">
            <Card className="clay-card border-none">
              <CardHeader>
                <CardTitle>AI Generation</CardTitle>
                <CardDescription>Upload a PDF (1-2 pages recommended for best performance) and let your local Ollama model generate MCQs.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div 
                  className="flex flex-col items-center justify-center border-2 border-dashed rounded-3xl p-12 bg-background hover:bg-muted/30 transition-colors cursor-pointer" 
                  onClick={() => document.getElementById('file-upload')?.click()}
                >
                  <Input id="file-upload" type="file" className="hidden" accept=".pdf" onChange={handleFileChange} />
                  {file ? (
                    <div className="flex flex-col items-center gap-2">
                      <FileText className="h-12 w-12 text-primary" />
                      <span className="font-bold text-lg">{file.name}</span>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <Upload className="h-12 w-12 text-muted-foreground" />
                      <span className="font-bold text-lg">Click to Upload PDF</span>
                      <span className="text-xs text-muted-foreground">Max 1-2 pages for optimal speed</span>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Quiz Title</label>
                  <Input
                    value={aiQuizTitle}
                    onChange={(e) => setAiQuizTitle(e.target.value)}
                    className="clay-input h-12"
                    placeholder={`Quiz: ${file?.name.replace(/\.pdf$/i, '') || 'Untitled'}`}
                  />
                  <p className="text-xs text-muted-foreground">Leave empty to auto-generate from PDF filename</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Number of Questions</label>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      value={numberOfQuestions}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        if (!isNaN(val) && val >= 1 && val <= 20) {
                          setNumberOfQuestions(val);
                        }
                      }}
                      className="clay-input h-12"
                      placeholder="1-20"
                    />
                    <p className="text-xs text-muted-foreground">Enter a number between 1-20</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Difficulty</label>
                    <select 
                      value={difficulty} 
                      onChange={(e) => setDifficulty(e.target.value as any)}
                      className="w-full h-12 clay-input appearance-none bg-background cursor-pointer"
                    >
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Assignment</label>
                    <Select value={targetClassId} onValueChange={setTargetClassId}>
                      <SelectTrigger className="clay-input h-12">
                        <SelectValue placeholder="Assign to Class" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Class (Draft)</SelectItem>
                        {teacherClasses?.map(c => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <Clock className="h-3 w-3" /> Timer
                    </label>
                    <div className="relative">
                      <Input
                        type="number"
                        min={1}
                        max={120}
                        value={aiTimerDuration}
                        onChange={(e) => {
                          const val = parseInt(e.target.value);
                          if (!isNaN(val) && val >= 1 && val <= 120) {
                            setAiTimerDuration(val);
                          }
                        }}
                        className="clay-input h-12 pr-12"
                        placeholder="10"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">min</span>
                    </div>
                    <p className="text-xs text-muted-foreground">Quiz duration in minutes (1-120)</p>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <Calendar className="h-3 w-3" /> Expiration Date
                    </label>
                    <Input 
                      type="datetime-local" 
                      value={aiExpirationDate} 
                      onChange={e => setAiExpirationDate(e.target.value)} 
                      className="clay-input h-12" 
                    />
                  </div>
                </div>
              </CardContent>
              <CardFooter className="flex-col gap-4">
                {isGenerating ? (
                  <div className="w-full space-y-4 p-6 rounded-2xl bg-muted/10 border">
                    <div className="flex items-center justify-center gap-3">
                      <Sparkles className="h-5 w-5 text-primary animate-pulse" />
                      <span className="text-lg font-semibold">Generating questions...</span>
                      <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                    </div>
                    <Progress value={generationProgress} className="h-3" />
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        Progress: <span className="font-bold text-primary">{completedQuestions}/{numberOfQuestions}</span> questions
                      </span>
                      <span className="text-muted-foreground">
                        {Math.round(generationProgress)}%
                      </span>
                    </div>
                    <p className="text-center text-sm text-muted-foreground">
                      Creating {numberOfQuestions} MCQs at {difficulty} difficulty
                    </p>
                  </div>
                ) : (
                  <Button className="w-full h-14 text-lg clay-button-primary" onClick={handleGenerateAI} disabled={!file}>
                    Generate AI Quiz
                  </Button>
                )}
              </CardFooter>
            </Card>
          </TabsContent>

          <TabsContent value="manual">
            <Card className="clay-card border-none">
              <CardHeader>
                <CardTitle>Manual Creation</CardTitle>
                <CardDescription>Hand-craft your questions for maximum precision and control.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Quiz Title</label>
                    <Input placeholder="e.g. Unit 4 Review" value={manualTitle} onChange={e => setManualTitle(e.target.value)} className="clay-input h-12" />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Assignment</label>
                    <Select value={targetClassId} onValueChange={setTargetClassId}>
                      <SelectTrigger className="clay-input h-12">
                        <SelectValue placeholder="Assign to Class" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Class (Draft)</SelectItem>
                        {teacherClasses?.map(c => (
                          <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <Clock className="h-3 w-3" /> Timer (Minutes)
                    </label>
                    <Input 
                      type="number" 
                      placeholder="e.g. 10" 
                      value={timerDuration} 
                      onChange={e => setTimerDuration(parseInt(e.target.value))} 
                      className="clay-input h-12" 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <Calendar className="h-3 w-3" /> Expiration Date
                    </label>
                    <Input 
                      type="datetime-local" 
                      value={expirationDate} 
                      onChange={e => setExpirationDate(e.target.value)} 
                      className="clay-input h-12" 
                    />
                  </div>
                </div>

                <div className="space-y-2">
                   <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Description</label>
                   <Textarea placeholder="What is this quiz about?" value={manualDesc} onChange={e => setManualDesc(e.target.value)} className="rounded-2xl min-h-[100px] p-4 bg-muted/20" />
                </div>

                <div className="space-y-6 pt-6 border-t">
                  <div className="flex items-center justify-between">
                    <h3 className="font-headline font-bold text-xl">Questions</h3>
                    <Button variant="outline" size="sm" onClick={handleManualAddQuestion} className="clay-button bg-card">
                      <Plus className="h-4 w-4 mr-2" /> Add Question
                    </Button>
                  </div>

                  {manualQuestions.map((q, qIdx) => (
                    <div key={qIdx} className="p-6 rounded-3xl border bg-muted/5 space-y-4 relative group">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-destructive hover:bg-destructive/10 transition-all"
                        onClick={() => handleManualRemoveQuestion(qIdx)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                      
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Question {qIdx + 1}</label>
                        <Input 
                          placeholder="Enter question text..." 
                          value={q.text} 
                          onChange={e => handleManualQuestionChange(qIdx, 'text', e.target.value)}
                          className="clay-input h-12"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {q.options.map((opt, oIdx) => (
                          <div key={oIdx} className="flex items-center gap-2">
                            <div 
                              className={`h-10 w-10 flex items-center justify-center rounded-xl font-bold cursor-pointer transition-colors ${q.correctAnswerIndex === oIdx ? 'bg-success text-success-foreground' : 'bg-muted text-muted-foreground'}`}
                              onClick={() => handleManualQuestionChange(qIdx, 'correctAnswerIndex', oIdx)}
                            >
                              {String.fromCharCode(65 + oIdx)}
                            </div>
                            <Input 
                              placeholder={`Option ${oIdx + 1}`} 
                              value={opt} 
                              onChange={e => handleManualOptionChange(qIdx, oIdx, e.target.value)}
                              className="clay-input flex-1 h-10"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase text-muted-foreground tracking-widest">Correct Answer Explanation</label>
                        <Textarea 
                          placeholder="Why is this answer correct? (For students)" 
                          value={q.explanation} 
                          onChange={e => handleManualQuestionChange(qIdx, 'explanation', e.target.value)}
                          className="rounded-xl min-h-[60px] p-4 bg-muted/10 border-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
              <CardFooter>
                <Button className="w-full h-14 text-lg clay-button-primary" onClick={handleManualSave} disabled={isGenerating || !manualTitle}>
                  {isGenerating ? <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Saving...</> : <><CheckCircle className="mr-2 h-5 w-5" /> Save Manual Quiz</>}
                </Button>
              </CardFooter>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        <Card className="clay-card border-none animate-in slide-in-from-bottom duration-500">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle className="text-success h-6 w-6" />
                <CardTitle className="font-headline text-2xl">Quiz Saved</CardTitle>
              </div>
              <Button variant="ghost" onClick={() => setGeneratedQuiz(null)}>Create New</Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="p-6 rounded-3xl bg-muted/10 border space-y-2">
              <h3 className="font-bold text-xl">{generatedQuiz.title}</h3>
              <p className="text-muted-foreground text-sm">
                {generatedQuiz.questions.length} Questions • {generatedQuiz.overallDifficulty.toUpperCase()}
                {generatedQuiz.timerDurationMinutes && ` • ${generatedQuiz.timerDurationMinutes}m Timer`}
              </p>
              {generatedQuiz.extractedTextLength ? (
                <p className="text-xs text-muted-foreground">
                  Generated from {generatedQuiz.extractedTextLength} characters of extracted PDF text.
                </p>
              ) : null}
            </div>
            {generatedQuiz.questions.map((q: any, idx: number) => (
              <div key={idx} className="p-5 rounded-2xl border bg-card space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <p className="font-bold">{idx + 1}. {q.text || q.questionText}</p>
                  <Badge variant={getDifficultyBadgeVariant(q.difficulty || generatedQuiz.overallDifficulty)} className="capitalize shrink-0">
                    {q.difficulty || generatedQuiz.overallDifficulty}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {q.options.map((opt: string, i: number) => (
                    <div key={i} className={`text-sm p-3 rounded-lg border ${i === (q.correctAnswerIndex ?? q.options.indexOf(q.correctAnswer)) ? 'bg-success/10 border-success/30 font-medium' : ''}`}>
                      <span className="text-muted-foreground mr-2">{String.fromCharCode(65 + i)}.</span>
                      {opt}
                    </div>
                  ))}
                </div>
                <div className="space-y-1 rounded-xl bg-muted/20 p-4">
                  <p className="text-sm font-semibold">Correct answer: {q.correctAnswer || q.options[q.correctAnswerIndex]}</p>
                  <p className="text-sm text-muted-foreground">{q.explanation}</p>
                </div>
              </div>
            ))}
          </CardContent>
          <CardFooter className="flex gap-4">
            <Button className="flex-1 h-12 clay-button-primary" onClick={() => router.push('/dashboard/classes')}>View in Classroom</Button>
            <Button variant="outline" className="flex-1 h-12 clay-button" onClick={() => exportQuizToPdf({
              title: generatedQuiz.title,
              description: generatedQuiz.description,
              difficulty: generatedQuiz.overallDifficulty,
              timerDurationMinutes: generatedQuiz.timerDurationMinutes,
              expirationDate: generatedQuiz.expirationDate,
              questions: generatedQuiz.questions.map((q: any) => ({
                text: q.text || q.questionText,
                options: q.options,
                correctAnswerIndex: q.correctAnswerIndex ?? q.options.indexOf(q.correctAnswer),
                correctAnswer: q.correctAnswer,
                explanation: q.explanation,
                difficulty: q.difficulty,
              })),
            })}>
              <Download className="h-4 w-4 mr-2" /> Export PDF
            </Button>
            <Button variant="outline" className="flex-1 h-12 clay-button" onClick={() => setGeneratedQuiz(null)}>Create Another</Button>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}

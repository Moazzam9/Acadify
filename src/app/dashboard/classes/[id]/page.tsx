
"use client";

import { useState, useMemo, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useFirestore, useUser, useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
  BrainCircuit, 
  Play, 
  ChevronLeft, 
  QrCode,
  Loader2,
  Trash2,
  Calendar as CalendarIcon,
  CalendarCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  Lock,
  Unlock,
  Trophy,
  Activity,
  Target,
  FileCheck,
  Users,
  Eye,
  AlertCircle,
  FileText,
  Link as LinkIcon,
  Plus,
  ExternalLink,
  Download
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { doc, collection, query, where, getDocs, limit, serverTimestamp } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { setDocumentNonBlocking, updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { format, differenceInMinutes, isAfter } from 'date-fns';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { grantXp } from '@/firebase/gamification';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';

export default function ClassDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const firestore = useFirestore();
  const { user } = useUser();

  const [studentIdInput, setStudentIdInput] = useState('');
  const [isAddingStudent, setIsAddingStudent] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [now, setNow] = useState(new Date());

  // Resource Management State
  const [resourceTitle, setResourceTitle] = useState('');
  const [resourceLink, setResourceLink] = useState('');
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [isAddingResource, setIsAddingResource] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);

  const classRef = useMemoFirebase(() => {
    if (!firestore || !id) return null;
    return doc(firestore, 'classes', id as string);
  }, [firestore, id]);

  const { data: cls, isLoading: isClassLoading } = useDoc(classRef);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: profile } = useDoc(userProfileRef);
  const activeRole = profile?.role?.toUpperCase();

  const quizzesQuery = useMemoFirebase(() => {
    if (!firestore || !id || !user || !activeRole) return null;
    return query(collection(firestore, 'quizzes'), where('classIds', 'array-contains', id));
  }, [firestore, id, user, activeRole]);

  const { data: quizzes, isLoading: isQuizzesLoading } = useCollection(quizzesQuery);

  const resourcesQuery = useMemoFirebase(() => {
    if (!firestore || !id) return null;
    return query(collection(firestore, 'classResources'), where('classId', '==', id as string));
  }, [firestore, id]);

  const { data: resources, isLoading: isResourcesLoading } = useCollection(resourcesQuery);

  const enrollmentsQuery = useMemoFirebase(() => {
    if (!firestore || !id || !user || !activeRole) return null;
    return query(collection(firestore, 'enrollments'), where('classId', '==', id));
  }, [firestore, id, user, activeRole]);

  const { data: enrollments, isLoading: isEnrollmentsLoading } = useCollection(enrollmentsQuery);

  const studentIds = useMemo(() => {
    const ids = enrollments?.map(e => e.studentId) || [];
    return Array.from(new Set(ids));
  }, [enrollments]);

  const studentProfilesQuery = useMemoFirebase(() => {
    if (!firestore || studentIds.length === 0) return null;
    return query(collection(firestore, 'users'), where('id', 'in', studentIds.slice(0, 30)));
  }, [firestore, studentIds]);

  const { data: studentProfiles } = useCollection(studentProfilesQuery);

  const studentProfilesMap = useMemo(() => {
    const map: Record<string, any> = {};
    studentProfiles?.forEach(p => {
      map[p.id] = p;
    });
    return map;
  }, [studentProfiles]);

  const formattedDate = format(selectedDate, 'yyyy-MM-dd');
  const attendanceQuery = useMemoFirebase(() => {
    if (!firestore || !id || !user || !activeRole) return null;
    return query(collection(firestore, 'attendance'), where('classId', '==', id as string), where('date', '==', formattedDate));
  }, [firestore, id, user, activeRole, formattedDate]);

  const { data: attendanceRecords } = useCollection(attendanceQuery);

  const allAttendanceQuery = useMemoFirebase(() => {
    if (!firestore || !id || !user || !activeRole) return null;
    return query(collection(firestore, 'attendance'), where('classId', '==', id as string));
  }, [firestore, id, user, activeRole]);

  const { data: allAttendance } = useCollection(allAttendanceQuery);

  const submissionsQuery = useMemoFirebase(() => {
    if (!firestore || !user || !activeRole || !id) return null;
    if (activeRole === 'STUDENT') {
      return query(collection(firestore, 'quizSubmissions'), where('classId', '==', id), where('studentId', '==', user.uid), limit(100));
    }
    return query(collection(firestore, 'quizSubmissions'), where('classId', '==', id), limit(500));
  }, [firestore, user, activeRole, id]);

  const { data: allSubmissions } = useCollection(submissionsQuery);

  const studentSubmissionMap = useMemo(() => {
    const map: Record<string, string> = {}; 
    if (activeRole === 'STUDENT' && allSubmissions) {
      allSubmissions.forEach(s => {
        if (s.studentId === user?.uid) {
          map[s.quizId] = s.id;
        }
      });
    }
    return map;
  }, [allSubmissions, activeRole, user]);

  const analyticsData = useMemo(() => {
    if (activeRole === 'TEACHER') {
      const uniqueDates = new Set(allAttendance?.map(a => a.date) || []);
      return {
        totalQuizzes: quizzes?.length || 0,
        totalClassesConducted: uniqueDates.size
      };
    } else if (activeRole === 'STUDENT') {
      const studentSubmissions = allSubmissions?.filter(s => s.studentId === user?.uid) || [];
      const attemptedQuizzes = studentSubmissions.length;
      
      const attendanceSummary = allAttendance?.filter(a => a.studentId === user?.uid && a.isPublished).reduce((acc, curr) => {
        if (curr.status === 'present') acc.present++;
        if (curr.status === 'absent') acc.absent++;
        return acc;
      }, { present: 0, absent: 0 }) || { present: 0, absent: 0 };

      const totalRecords = attendanceSummary.present + attendanceSummary.absent;
      const percentage = totalRecords > 0 ? ((attendanceSummary.present / totalRecords) * 100).toFixed(0) : 0;

      return {
        attemptedQuizzes,
        attendanceSummary,
        percentage
      };
    }
    return null;
  }, [activeRole, quizzes, allAttendance, allSubmissions, user]);

  const publishedRecord = useMemo(() => attendanceRecords?.find(r => r.isPublished && r.publishedAt), [attendanceRecords]);
  
  const lockStatus = useMemo(() => {
    if (!publishedRecord) return 'draft';
    const pubDate = publishedRecord.publishedAt.toDate ? publishedRecord.publishedAt.toDate() : new Date(publishedRecord.publishedAt);
    const minsSincePub = differenceInMinutes(now, pubDate);
    if (minsSincePub >= 30) return 'locked';
    return 'editable-published';
  }, [publishedRecord, now]);

  const timeRemaining = useMemo(() => {
    if (lockStatus !== 'editable-published' || !publishedRecord) return 0;
    const pubDate = publishedRecord.publishedAt.toDate ? publishedRecord.publishedAt.toDate() : new Date(publishedRecord.publishedAt);
    return Math.max(0, 30 - differenceInMinutes(now, pubDate));
  }, [lockStatus, publishedRecord, now]);

  const handleMarkAttendance = (studentId: string, status: 'present' | 'absent' | 'late' | 'excused') => {
    if (!firestore || !user || !id || lockStatus === 'locked') return;

    const recordId = `${id}_${studentId}_${formattedDate}`;
    const recordRef = doc(firestore, 'attendance', recordId);
    const existingRecord = attendanceRecords?.find(r => r.studentId === studentId);

    const updateData: any = {
      id: recordId,
      classId: id as string,
      studentId,
      teacherId: user.uid,
      date: formattedDate,
      status,
      isPublished: existingRecord?.isPublished || false,
      updatedAt: new Date().toISOString()
    };

    setDocumentNonBlocking(recordRef, updateData, { merge: true });
  };

  const handlePublishAttendance = async () => {
    if (!attendanceRecords || attendanceRecords.length === 0 || !firestore) return;
    setIsPublishing(true);
    try {
      attendanceRecords.forEach(record => {
        const ref = doc(firestore, 'attendance', record.id);
        const updateData: any = {
          isPublished: true,
          updatedAt: new Date().toISOString()
        };
        if (!record.publishedAt) {
          updateData.publishedAt = serverTimestamp();
          if (record.status === 'present') {
            grantXp(firestore, record.studentId, 100);
          }
        }
        updateDocumentNonBlocking(ref, updateData);
      });
      toast({ title: lockStatus === 'editable-published' ? "Attendance Updated" : "Attendance Published", description: "Students can now view their records." });
    } catch (err) {
      toast({ variant: "destructive", title: "Publication Failed" });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleManualAddStudent = async () => {
    if (!studentIdInput || !firestore || !user || !cls) return;
    setIsAddingStudent(true);
    const targetDisplayId = studentIdInput.trim().toUpperCase();
    try {
      const uq = query(collection(firestore, 'users'), where('displayId', '==', targetDisplayId), limit(1));
      const snap = await getDocs(uq);
      if (snap.empty) {
        toast({ variant: "destructive", title: "Student Not Found" });
        return;
      }
      const studentDoc = snap.docs[0];
      const studentData = studentDoc.data();
      const enrollmentRef = doc(collection(firestore, 'enrollments'));
      setDocumentNonBlocking(enrollmentRef, {
        id: enrollmentRef.id,
        studentId: studentDoc.id,
        studentDisplayId: studentData.displayId,
        studentName: studentData.username,
        studentPhotoURL: studentData.photoURL || null,
        classId: id as string,
        enrolledAt: new Date().toISOString(),
        status: 'active',
        classTeacherId: user.uid
      }, {});
      toast({ title: "Enrolled", description: studentData.username });
      setStudentIdInput('');
    } catch (e) {
      toast({ variant: "destructive", title: "Enrollment Error" });
    } finally {
      setIsAddingStudent(false);
    }
  };

  const handleRemoveStudent = (enrId: string) => {
    if (!firestore) return;
    deleteDocumentNonBlocking(doc(firestore, 'enrollments', enrId));
  };

  const handleAddResource = async (type: 'pdf' | 'link') => {
    if (!resourceTitle || !firestore || !id) {
      toast({ variant: "destructive", title: "Missing Title", description: "Please provide a title for the material." });
      return;
    }

    setIsAddingResource(true);
    try {
      let finalUrl = resourceLink;

      if (type === 'pdf') {
        if (!resourceFile) {
          toast({ variant: "destructive", title: "No File", description: "Please select a PDF file." });
          setIsAddingResource(false);
          return;
        }
        
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = reader.result as string;
          saveResourceToFirestore(base64, 'pdf');
        };
        reader.readAsDataURL(resourceFile);
      } else {
        if (!resourceLink.startsWith('http')) {
          toast({ variant: "destructive", title: "Invalid URL", description: "Please provide a valid link starting with http or https." });
          setIsAddingResource(false);
          return;
        }
        saveResourceToFirestore(resourceLink, 'link');
      }
    } catch (e) {
      toast({ variant: "destructive", title: "Upload Failed" });
      setIsAddingResource(false);
    }
  };

  const saveResourceToFirestore = (url: string, type: 'pdf' | 'link') => {
    const resourceRef = doc(collection(firestore, 'classResources'));
    setDocumentNonBlocking(resourceRef, {
      id: resourceRef.id,
      classId: id as string,
      title: resourceTitle,
      type,
      url,
      createdAt: new Date().toISOString()
    }, {});
    
    toast({ title: "Resource Shared", description: `${resourceTitle} is now available to students.` });
    setResourceTitle('');
    setResourceLink('');
    setResourceFile(null);
    setIsAddingResource(false);
  };

  const handleRemoveResource = (resourceId: string) => {
    if (!firestore) return;
    deleteDocumentNonBlocking(doc(firestore, 'classResources', resourceId));
  };

  const downloadPdf = (dataUri: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUri;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="clay-button bg-card" onClick={() => router.push('/dashboard/classes')}>
            <ChevronLeft className="h-6 w-6" />
          </Button>
          <div>
            {isClassLoading ? <Skeleton className="h-10 w-64 mb-1" /> : <h1 className="text-3xl font-headline font-bold">{cls?.name}</h1>}
            <p className="text-muted-foreground">{cls?.description || 'Curriculum Overview'}</p>
          </div>
        </div>
        {cls?.enrollmentCode && activeRole === 'TEACHER' && (
          <div className="flex items-center gap-2 p-3 bg-primary/10 rounded-2xl border border-primary/20">
            <QrCode className="h-5 w-5 text-primary" />
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Join Code</p>
              <p className="font-mono font-bold text-lg">{cls.enrollmentCode}</p>
            </div>
          </div>
        )}
      </div>

      <Tabs defaultValue="quizzes" className="w-full">
        <TabsList className="bg-muted/30 p-1 rounded-2xl mb-8 flex-wrap h-auto">
          <TabsTrigger value="quizzes" className="rounded-xl px-8 py-2">Quizzes</TabsTrigger>
          <TabsTrigger value="resources" className="rounded-xl px-8 py-2">Resources</TabsTrigger>
          <TabsTrigger value="attendance" className="rounded-xl px-8 py-2">Attendance</TabsTrigger>
          {activeRole === 'TEACHER' && <TabsTrigger value="students" className="rounded-xl px-8 py-2">Students</TabsTrigger>}
          <TabsTrigger value="analytics" className="rounded-xl px-8 py-2">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="quizzes" className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-headline font-bold">Assessments</h2>
            {activeRole === 'TEACHER' && (
              <Button onClick={() => router.push('/dashboard/ai-lab')} className="clay-button-primary">
                <BrainCircuit className="mr-2 h-4 w-4" /> AI Quiz Lab
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {isQuizzesLoading ? <Skeleton className="h-40 w-full" /> : quizzes?.map(quiz => {
              const submissionId = studentSubmissionMap[quiz.id];
              const hasSubmitted = !!submissionId;
              const expired = quiz.expirationDate && isAfter(new Date(), new Date(quiz.expirationDate));

              return (
                <Card key={quiz.id} className={`clay-card border-none hover:translate-y-[-4px] transition-all ${(hasSubmitted || expired) ? 'opacity-90' : ''}`}>
                  <CardHeader>
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex gap-2 items-center flex-wrap">
                        <Badge variant={quiz.overallDifficulty === 'hard' ? 'destructive' : 'secondary'} className="clay-badge">{quiz.overallDifficulty.toUpperCase()}</Badge>
                        {hasSubmitted && <Badge variant="default" className="clay-badge bg-success text-white"><CheckCircle2 className="h-3 w-3 mr-1" /> Submitted</Badge>}
                        {expired && <Badge variant="destructive" className="clay-badge bg-destructive text-white"><AlertCircle className="h-3 w-3 mr-1" /> Expired</Badge>}
                        {quiz.timerDurationMinutes && <Badge variant="outline" className="clay-badge"><Clock className="h-3 w-3 mr-1" /> {quiz.timerDurationMinutes}m</Badge>}
                      </div>
                      <span className="text-xs text-muted-foreground">{format(new Date(quiz.createdAt), 'MMM dd')}</span>
                    </div>
                    <CardTitle className="text-xl font-headline">{quiz.title}</CardTitle>
                    {quiz.expirationDate && (
                      <CardDescription className="flex items-center gap-1 mt-1 text-[10px]">
                        <CalendarIcon className="h-3 w-3" /> Ends: {format(new Date(quiz.expirationDate), 'MMM dd, p')}
                      </CardDescription>
                    )}
                  </CardHeader>
                  <CardFooter className="bg-muted/5 p-4 mt-auto">
                    {activeRole === 'STUDENT' ? (
                      hasSubmitted ? (
                        <Button className="w-full h-12 clay-button-secondary bg-success/20 text-success hover:bg-success/30 border-none" onClick={() => router.push(`/dashboard/submissions/${submissionId}`)}>
                          <Eye className="mr-2 h-4 w-4" /> View Results
                        </Button>
                      ) : expired ? (
                        <Button className="w-full h-12 clay-button opacity-50 cursor-not-allowed" disabled>
                          <AlertCircle className="mr-2 h-4 w-4" /> Assessment Closed
                        </Button>
                      ) : (
                        <Button className="w-full h-12 clay-button-primary" onClick={() => router.push(`/quizzes/${quiz.id}?classId=${id}`)}>
                          <Play className="mr-2 h-4 w-4" /> Start Quiz
                        </Button>
                      )
                    ) : (
                      <Button className="w-full h-12 clay-button-primary" onClick={() => router.push(`/dashboard/quizzes/${quiz.id}`)}>
                        View Details
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        <TabsContent value="resources" className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-headline font-bold">Learning Materials</h2>
            {activeRole === 'TEACHER' && (
              <div className="flex gap-2">
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="clay-button bg-card">
                      <LinkIcon className="mr-2 h-4 w-4" /> Share Link
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="clay-card border-none">
                    <DialogHeader>
                      <DialogTitle>Share Learning Link</DialogTitle>
                      <DialogDescription>Add a link to an external article, video, or website.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>Resource Title</Label>
                        <Input placeholder="e.g. Chapter 4 Reference Video" value={resourceTitle} onChange={e => setResourceTitle(e.target.value)} className="clay-input" />
                      </div>
                      <div className="space-y-2">
                        <Label>URL</Label>
                        <Input placeholder="https://..." value={resourceLink} onChange={e => setResourceLink(e.target.value)} className="clay-input" />
                      </div>
                    </div>
                    <DialogFooter>
                      <Button onClick={() => handleAddResource('link')} disabled={isAddingResource || !resourceTitle || !resourceLink} className="clay-button-primary w-full">
                        {isAddingResource ? <Loader2 className="animate-spin h-4 w-4" /> : 'Share Link'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                <Dialog>
                  <DialogTrigger asChild>
                    <Button className="clay-button-primary">
                      <FileText className="mr-2 h-4 w-4" /> Upload PDF
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="clay-card border-none">
                    <DialogHeader>
                      <DialogTitle>Upload PDF Document</DialogTitle>
                      <DialogDescription>Share reading materials or assignments as PDFs.</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>Document Title</Label>
                        <Input placeholder="e.g. Midterm Study Guide" value={resourceTitle} onChange={e => setResourceTitle(e.target.value)} className="clay-input" />
                      </div>
                      <div className="space-y-2">
                        <Label>Select File</Label>
                        <div 
                          className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer hover:bg-muted/30 transition-colors"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <input type="file" ref={fileInputRef} className="hidden" accept=".pdf" onChange={(e) => setResourceFile(e.target.files?.[0] || null)} />
                          {resourceFile ? (
                            <div className="flex flex-col items-center gap-2">
                              <FileText className="h-8 w-8 text-primary" />
                              <span className="text-sm font-bold">{resourceFile.name}</span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-2 text-muted-foreground">
                              <Plus className="h-8 w-8" />
                              <span className="text-xs font-bold uppercase tracking-widest">Select PDF</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <DialogFooter>
                      <Button onClick={() => handleAddResource('pdf')} disabled={isAddingResource || !resourceTitle || !resourceFile} className="clay-button-primary w-full">
                        {isAddingResource ? <Loader2 className="animate-spin h-4 w-4" /> : 'Upload Material'}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {isResourcesLoading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)
            ) : resources?.length === 0 ? (
              <div className="col-span-full py-20 text-center clay-card border-2 border-dashed bg-muted/5">
                <FileText className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-20" />
                <p className="font-bold text-lg text-muted-foreground">No resources shared yet.</p>
              </div>
            ) : resources?.map(res => (
              <Card key={res.id} className="clay-card border-none hover:translate-y-[-4px] transition-all group overflow-hidden">
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`p-2 rounded-xl ${res.type === 'pdf' ? 'bg-primary/10 text-primary' : 'bg-secondary/10 text-secondary'}`}>
                      {res.type === 'pdf' ? <FileText className="h-5 w-5" /> : <LinkIcon className="h-5 w-5" />}
                    </div>
                    <Badge variant="outline" className="text-[10px] font-bold uppercase tracking-widest h-5 px-1.5">{res.type}</Badge>
                  </div>
                  <CardTitle className="text-lg font-headline line-clamp-2">{res.title}</CardTitle>
                </CardHeader>
                <CardFooter className="pt-4 flex justify-between gap-2 border-t bg-muted/5 group-hover:bg-muted/10 transition-colors">
                  {res.type === 'link' ? (
                    <Button variant="ghost" className="flex-1 h-10 hover:text-primary transition-colors" asChild>
                      <a href={res.url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="mr-2 h-4 w-4" /> Open Link
                      </a>
                    </Button>
                  ) : (
                    <Button variant="ghost" className="flex-1 h-10 hover:text-primary transition-colors" onClick={() => downloadPdf(res.url, `${res.title}.pdf`)}>
                      <Download className="mr-2 h-4 w-4" /> Download PDF
                    </Button>
                  )}
                  {activeRole === 'TEACHER' && (
                    <Button variant="ghost" size="icon" className="h-10 w-10 text-destructive opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => handleRemoveResource(res.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </CardFooter>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="attendance" className="space-y-6">
          {activeRole === 'TEACHER' ? (
            <div className="space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-2xl font-headline font-bold">Manage Attendance</h2>
                    {lockStatus === 'locked' ? (
                      <Badge className="bg-destructive text-white flex items-center gap-1"><Lock className="h-3 w-3" /> Locked</Badge>
                    ) : lockStatus === 'editable-published' ? (
                      <Badge className="bg-success text-white flex items-center gap-1"><Unlock className="h-3 w-3" /> Editing Open ({timeRemaining}m left)</Badge>
                    ) : (
                      <Badge variant="outline" className="border-amber-500 text-amber-500">Draft</Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground text-sm">
                    {lockStatus === 'locked' 
                      ? "Attendance window is closed. Records are now permanent." 
                      : "Mark statuses and publish. You have 30 minutes after publishing to edit."}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <Popover>
                    <PopoverTrigger asChild>
                      <Button variant="outline" className="clay-button bg-card min-w-[200px] justify-start text-left font-normal">
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {format(selectedDate, "PPP")}
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0 clay-card" align="end">
                      <Calendar mode="single" selected={selectedDate} onSelect={(date) => date && setSelectedDate(date)} />
                    </PopoverContent>
                  </Popover>
                  <Button 
                    className="clay-button-primary" 
                    onClick={handlePublishAttendance} 
                    disabled={isPublishing || lockStatus === 'locked'}
                  >
                    {isPublishing ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : <Send className="h-4 w-4 mr-2" />}
                    {lockStatus === 'editable-published' ? 'Update & Save' : 'Submit & Publish'}
                  </Button>
                </div>
              </div>

              <Card className="clay-card border-none overflow-hidden">
                <CardContent className="p-0">
                  <div className="divide-y">
                    {isEnrollmentsLoading ? <Skeleton className="h-16 w-full" /> : enrollments?.map((enr) => {
                      const record = attendanceRecords?.find(r => r.studentId === enr.studentId);
                      const studentProfile = studentProfilesMap[enr.studentId];
                      const photoURL = studentProfile?.photoURL || enr.studentPhotoURL;

                      return (
                        <div key={enr.id} className="p-4 flex items-center justify-between hover:bg-muted/5 transition-colors">
                          <div className="flex items-center gap-4">
                            <Avatar className="h-10 w-10">
                              <AvatarImage src={photoURL} className="object-cover" />
                              <AvatarFallback className="bg-primary/10 text-primary font-bold">
                                {(enr.studentName || 'S').substring(0, 1).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-bold text-sm">{enr.studentName}</p>
                              <div className="flex items-center gap-2">
                                <p className="text-[10px] text-muted-foreground uppercase font-bold tracking-widest">{enr.studentDisplayId}</p>
                                {record?.isPublished && <Badge variant="ghost" className="h-4 px-1 text-[8px] bg-success/10 text-success">Live</Badge>}
                              </div>
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <AttendanceButton 
                              status="present" 
                              active={record?.status === 'present'} 
                              onClick={() => handleMarkAttendance(enr.studentId, 'present')} 
                              disabled={lockStatus === 'locked'}
                              icon={<CheckCircle2 className="h-4 w-4" />}
                              label="Present"
                            />
                            <AttendanceButton 
                              status="absent" 
                              active={record?.status === 'absent'} 
                              onClick={() => handleMarkAttendance(enr.studentId, 'absent')} 
                              disabled={lockStatus === 'locked'}
                              icon={<XCircle className="h-4 w-4" />}
                              label="Absent"
                            />
                            <AttendanceButton 
                              status="late" 
                              active={record?.status === 'late'} 
                              onClick={() => handleMarkAttendance(enr.studentId, 'late')} 
                              disabled={lockStatus === 'locked'}
                              icon={<Clock className="h-4 w-4" />}
                              label="Late"
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="space-y-6 text-center py-20">
               <div className="max-w-md mx-auto space-y-4">
                 <div className="p-6 bg-primary/10 rounded-3xl inline-block">
                    <img src="/attendance.png" alt="Attendance" className="h-12 w-12 object-contain" />
                 </div>
                 <h3 className="text-2xl font-headline font-bold">Your Attendance Hub</h3>
                 <p className="text-muted-foreground">View your published attendance history below.</p>
               </div>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-12 text-left">
                  {allAttendance?.filter(r => r.studentId === user?.uid && r.isPublished).map(r => (
                    <Card key={r.id} className="clay-card border-none p-6 flex items-center justify-between">
                       <div className="flex items-center gap-4">
                          <div className={`p-3 rounded-2xl ${r.status === 'present' ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'}`}>
                            {r.status === 'present' ? <CheckCircle2 /> : <XCircle />}
                          </div>
                          <div>
                            <p className="font-bold">{format(new Date(r.date), 'MMMM dd, yyyy')}</p>
                            <p className="text-xs text-muted-foreground capitalize">{r.status}</p>
                          </div>
                       </div>
                    </Card>
                  ))}
               </div>
            </div>
          )}
        </TabsContent>

        <TabsContent value="students" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <Card className="clay-card border-none p-6 h-fit">
              <CardTitle className="mb-4">Enroll Student</CardTitle>
              <div className="space-y-4">
                <Input placeholder="STU-XXXXXX" value={studentIdInput} onChange={e => setStudentIdInput(e.target.value)} className="clay-input" />
                <Button onClick={handleManualAddStudent} disabled={isAddingStudent} className="w-full clay-button-primary">Add Student</Button>
              </div>
            </Card>
            <Card className="lg:col-span-2 clay-card border-none overflow-hidden">
               <div className="divide-y">
                 {enrollments?.map(enr => {
                   const studentProfile = studentProfilesMap[enr.studentId];
                   const photoURL = studentProfile?.photoURL || enr.studentPhotoURL;

                   return (
                     <div key={enr.id} className="p-4 flex items-center justify-between group">
                        <div className="flex items-center gap-4">
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={photoURL} className="object-cover" />
                            <AvatarFallback className="bg-primary/10 text-primary font-bold">
                              {(enr.studentName || 'S').charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-bold text-sm">{enr.studentName}</p>
                            <p className="text-[10px] uppercase font-bold text-muted-foreground">{enr.studentDisplayId}</p>
                          </div>
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => handleRemoveStudent(enr.id)} className="opacity-0 group-hover:opacity-100 text-destructive"><Trash2 className="h-4 w-4" /></Button>
                     </div>
                   );
                 })}
               </div>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="analytics" className="space-y-8 py-10">
          <div className="flex items-center gap-4 mb-8">
            <div className="p-3 bg-amber-500/10 rounded-2xl">
              <Trophy className="h-8 w-8 text-amber-500" />
            </div>
            <div>
              <h2 className="text-2xl font-headline font-bold">Class Intelligence Dashboard</h2>
              <p className="text-muted-foreground">Real-time performance metrics and engagement data.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {activeRole === 'TEACHER' ? (
              <>
                <AnalyticsMetricCard 
                  title="Quizzes Posted" 
                  value={analyticsData?.totalQuizzes} 
                  icon={<FileCheck className="text-primary" />} 
                  description="Total assessments created"
                />
                <AnalyticsMetricCard 
                  title="Classes Conducted" 
                  value={analyticsData?.totalClassesConducted} 
                  icon={<Activity className="text-secondary" />} 
                  description="Unique attendance dates"
                />
                <AnalyticsMetricCard 
                  title="Total Students" 
                  value={enrollments?.length || 0} 
                  icon={<Users className="text-success" />} 
                  description="Active enrolled students"
                />
                <AnalyticsMetricCard 
                  title="Curriculum Health" 
                  value="Excellent" 
                  icon={<Target className="text-amber-500" />} 
                  description="Overall engagement score"
                />
              </>
            ) : (
              <>
                <AnalyticsMetricCard 
                  title="Quizzes Attempted" 
                  value={analyticsData?.attemptedQuizzes} 
                  icon={<FileCheck className="text-primary" />} 
                  description="Completed assessments"
                />
                <AnalyticsMetricCard 
                  title="Attendance Summary" 
                  value={`${analyticsData?.attendanceSummary?.present} / ${analyticsData?.attendanceSummary?.present + analyticsData?.attendanceSummary?.absent}`} 
                  icon={<CalendarCheck className="text-secondary" />} 
                  description="Total Present records"
                />
                <AnalyticsMetricCard 
                  title="Total Absences" 
                  value={analyticsData?.attendanceSummary?.absent} 
                  icon={<XCircle className="text-destructive" />} 
                  description="Missed class sessions"
                />
                <AnalyticsMetricCard 
                  title="Attendance Rate" 
                  value={`${analyticsData?.percentage}%`} 
                  icon={<Target className="text-success" />} 
                  description="Success rate per class"
                />
              </>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function AnalyticsMetricCard({ title, value, icon, description }: any) {
  const titleLower = title?.toLowerCase() || '';
  const isAttendance = titleLower.includes('attendance');
  const isCancelled = titleLower.includes('absences') || titleLower.includes('missed') || titleLower.includes('abandoned');
  const isSummary = titleLower.includes('score') || 
                  titleLower.includes('rate') || 
                  titleLower.includes('summary') || 
                  titleLower.includes('quizzes') || 
                  titleLower.includes('conducted');

  return (
    <Card className="clay-card border-none p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="p-3 bg-muted/50 rounded-2xl">
          {isAttendance ? (
            <img src="/attendance.png" alt="Attendance" className="h-8 w-8 object-contain" />
          ) : isCancelled ? (
            <img src="/cancelled.png" alt="Cancelled" className="h-8 w-8 object-contain" />
          ) : isSummary ? (
            <img src="/summary.png" alt="Summary" className="h-8 w-8 object-contain" />
          ) : (
            icon
          )}
        </div>
      </div>
      <h3 className="text-3xl font-bold tracking-tight">{value}</h3>
      <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest mt-1">{title}</p>
      <p className="text-[10px] text-muted-foreground/60 mt-3">{description}</p>
    </Card>
  );
}

function AttendanceButton({ status, active, onClick, icon, label, disabled }: any) {
  const colorClass = active 
    ? (status === 'present' ? 'bg-success text-success-foreground' : status === 'absent' ? 'bg-destructive text-destructive-foreground' : 'bg-warning text-warning-foreground')
    : 'bg-muted/30 text-muted-foreground hover:bg-muted/50 border border-muted-foreground/10';

  return (
    <Button 
      variant="ghost" 
      size="sm" 
      disabled={disabled}
      onClick={onClick}
      className={`rounded-xl px-4 py-2 h-auto flex flex-col gap-1 transition-all ${colorClass} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      {icon}
      <span className="text-[10px] font-bold uppercase tracking-widest">{label}</span>
    </Button>
  );
}

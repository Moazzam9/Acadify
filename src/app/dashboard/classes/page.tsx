
"use client";

import { useState, useMemo, Suspense } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BookOpen, Users, Plus, ChevronRight, GraduationCap, Loader2, UserPlus, SearchX } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { collection, query, where, doc, getDocs, limit } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from '@/hooks/use-toast';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';

function ClassesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const firestore = useFirestore();
  const { user } = useUser();

  const queryFilter = searchParams.get('q')?.toLowerCase() || "";

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: profile } = useDoc(userProfileRef);

  const enrollmentsQuery = useMemoFirebase(() => {
    if (!firestore || !user || profile?.role !== 'STUDENT') return null;
    return query(collection(firestore, 'enrollments'), where('studentId', '==', user.uid));
  }, [firestore, user, profile]);

  const { data: enrollments } = useCollection(enrollmentsQuery);

  const classesQuery = useMemoFirebase(() => {
    if (!firestore || !profile || !user) return null;
    
    if (profile.role === 'TEACHER') {
      return query(collection(firestore, 'classes'), where('teacherId', '==', user.uid));
    } 
    
    if (profile.role === 'STUDENT' && enrollments) {
      const classIds = enrollments.map(e => e.classId);
      if (classIds.length === 0) return null;
      return query(collection(firestore, 'classes'), where('id', 'in', classIds.slice(0, 10)));
    }

    return null;
  }, [firestore, profile, user, enrollments]);

  const { data: classes, isLoading } = useCollection(classesQuery);

  const filteredClasses = useMemo(() => {
    if (!classes) return [];
    if (!queryFilter) return classes;
    return classes.filter(cls => 
      cls.name?.toLowerCase().includes(queryFilter) || 
      cls.description?.toLowerCase().includes(queryFilter)
    );
  }, [classes, queryFilter]);

  const [isCreating, setIsCreating] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [newClassDesc, setNewClassDesc] = useState('');

  const [isJoining, setIsJoining] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const handleCreateClass = () => {
    if (!newClassName || !user || !firestore) return;
    setIsCreating(true);
    const classRef = doc(collection(firestore, 'classes'));
    const enrollmentCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    
    setDocumentNonBlocking(classRef, {
      id: classRef.id,
      name: newClassName,
      description: newClassDesc,
      teacherId: user.uid,
      enrollmentCode,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      studentIds: [],
      quizIds: []
    }, {});

    toast({ title: "Class Created", description: `${newClassName} is ready for students.` });
    setNewClassName('');
    setNewClassDesc('');
    setIsCreating(false);
  };

  const handleJoinClass = async () => {
    if (!joinCode || !user || !firestore || !profile) return;
    setIsJoining(true);
    
    try {
      const q = query(collection(firestore, 'classes'), where('enrollmentCode', '==', joinCode), limit(1));
      const querySnapshot = await getDocs(q);
      
      if (querySnapshot.empty) {
        toast({ variant: "destructive", title: "Invalid Code", description: "No class found with this enrollment code." });
        setIsJoining(false);
        return;
      }

      const classDoc = querySnapshot.docs[0];
      const classData = classDoc.data();
      
      const existingQuery = query(
        collection(firestore, 'enrollments'),
        where('classId', '==', classDoc.id),
        where('studentId', '==', user.uid),
        limit(1)
      );
      const existingSnapshot = await getDocs(existingQuery);
      if (!existingSnapshot.empty) {
        toast({ variant: "destructive", title: "Already Enrolled", description: "You are already a member of this class." });
        setIsJoining(false);
        return;
      }

      const enrollmentRef = doc(collection(firestore, 'enrollments'));
      
      setDocumentNonBlocking(enrollmentRef, {
        id: enrollmentRef.id,
        studentId: user.uid,
        studentName: profile.username || user.displayName || "Student",
        studentPhotoURL: profile.photoURL || null,
        studentDisplayId: profile.displayId || "NO ID",
        classId: classDoc.id,
        enrolledAt: new Date().toISOString(),
        status: 'active',
        classTeacherId: classData.teacherId
      }, {});

      toast({ title: "Welcome to the Class!", description: `You've joined ${classData.name}.` });
      setJoinCode('');
      setIsJoining(false);
    } catch (err) {
      console.error(err);
      toast({ variant: "destructive", title: "Join Failed", description: "An error occurred while joining." });
      setIsJoining(false);
    }
  };

  return (
    <div className="space-y-6 lg:space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl lg:text-3xl font-headline font-bold truncate">Your Classrooms</h1>
          <p className="text-muted-foreground mt-1 text-sm lg:text-base">Manage your active learning environments.</p>
        </div>
        
        {profile?.role === 'TEACHER' ? (
          <Dialog>
            <DialogTrigger asChild>
              <Button className="rounded-full shadow-lg h-10 lg:h-12 px-6 clay-button-primary w-full sm:w-auto shrink-0">
                <Plus className="mr-2 h-4 w-4" /> Create Class
              </Button>
            </DialogTrigger>
            <DialogContent className="clay-card border-none">
              <DialogHeader>
                <DialogTitle>Create New Classroom</DialogTitle>
                <DialogDescription>Setup a new space for your students and AI-powered quizzes.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Class Name</Label>
                  <Input placeholder="e.g. Advanced Biology 101" value={newClassName} onChange={e => setNewClassName(e.target.value)} className="clay-input" />
                </div>
                <div className="space-y-2">
                  <Label>Description</Label>
                  <Input placeholder="Brief overview of the course" value={newClassDesc} onChange={e => setNewClassDesc(e.target.value)} className="clay-input" />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={handleCreateClass} disabled={isCreating || !newClassName} className="clay-button-primary w-full">
                  {isCreating ? <Loader2 className="animate-spin h-4 w-4" /> : 'Create Class'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        ) : (
          <Dialog>
            <DialogTrigger asChild>
              <Button className="rounded-full shadow-lg h-10 lg:h-12 px-6 clay-button-primary w-full sm:w-auto shrink-0">
                <UserPlus className="mr-2 h-4 w-4" /> Join with ID
              </Button>
            </DialogTrigger>
            <DialogContent className="clay-card border-none">
              <DialogHeader>
                <DialogTitle>Join a Classroom</DialogTitle>
                <DialogDescription>Enter the 6-character code provided by your teacher.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label>Enrollment Code</Label>
                  <Input placeholder="ABC123" value={joinCode} onChange={e => setJoinCode(e.target.value.toUpperCase())} className="clay-input text-center text-2xl font-bold tracking-widest" maxLength={6} />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={handleJoinClass} disabled={isJoining || joinCode.length < 6} className="clay-button-primary w-full">
                  {isJoining ? <Loader2 className="animate-spin h-4 w-4" /> : 'Join Class'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-6">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="overflow-hidden clay-card border-none">
              <Skeleton className="h-32 w-full rounded-none" />
              <CardHeader>
                <Skeleton className="h-6 w-3/4 mb-2" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
              <CardContent>
                <div className="flex gap-4">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-16" />
                </div>
              </CardContent>
            </Card>
          ))
        ) : filteredClasses.length > 0 ? (
          filteredClasses.map((cls) => (
            <Card key={cls.id} className="group hover:border-primary/50 transition-all duration-300 clay-card border-none overflow-hidden shadow-sm hover:shadow-xl">
              <div className="h-28 lg:h-32 bg-primary/10 relative flex items-center justify-center">
                <GraduationCap className="h-12 lg:h-16 w-12 lg:w-16 text-primary/20 group-hover:scale-110 transition-transform duration-500" />
                <div className="absolute bottom-3 left-3 lg:bottom-4 lg:left-4">
                  <div className="bg-background/80 backdrop-blur-sm px-2 lg:px-3 py-1 rounded-full text-[10px] lg:text-xs font-bold text-primary border border-primary/20">
                    {profile?.role === 'TEACHER' ? 'Instructor' : 'Enrolled'}
                  </div>
                </div>
              </div>
              <CardHeader className="p-4 lg:p-6">
                <CardTitle className="font-headline text-lg lg:text-xl truncate">{cls.name}</CardTitle>
                <CardDescription className="line-clamp-2 min-h-[36px] lg:min-h-[40px] text-xs lg:text-sm">{cls.description}</CardDescription>
              </CardHeader>
              <CardContent className="px-4 lg:px-6 pb-4">
                <div className="flex items-center gap-4 lg:gap-6 text-xs lg:text-sm text-muted-foreground font-medium">
                  <div className="flex items-center gap-1.5 lg:gap-2">
                    <Users className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                    Class Activity
                  </div>
                </div>
              </CardContent>
              <CardFooter className="border-t bg-muted/10 p-3 lg:p-4">
                <Button className="w-full justify-between hover:translate-x-1 transition-transform text-sm h-10 lg:h-12" variant="ghost" onClick={() => router.push(`/dashboard/classes/${cls.id}`)}>
                  Open Classroom <ChevronRight className="h-4 w-4" />
                </Button>
              </CardFooter>
            </Card>
          ))
        ) : (
          <div className="col-span-full py-20 text-center clay-card border-2 border-dashed bg-muted/5">
            {queryFilter ? (
              <>
                <SearchX className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-20" />
                <p className="font-bold text-lg">No matches found</p>
                <p className="text-sm text-muted-foreground">Try searching for something else.</p>
              </>
            ) : (
              <>
                <BookOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-20" />
                <p className="font-bold text-lg">No classes found</p>
                <p className="text-sm text-muted-foreground">
                  {profile?.role === 'TEACHER' ? 'Start by creating your first classroom.' : 'Join a class using a code from your teacher.'}
                </p>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function ClassesPage() {
  return (
    <Suspense fallback={
      <div className="space-y-6 lg:space-y-8 animate-in fade-in duration-500">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <Skeleton className="h-8 w-48 mb-2" />
            <Skeleton className="h-4 w-72" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-6">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="overflow-hidden clay-card border-none">
              <Skeleton className="h-32 w-full rounded-none" />
              <CardHeader>
                <Skeleton className="h-6 w-3/4 mb-2" />
                <Skeleton className="h-4 w-full" />
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    }>
      <ClassesPageContent />
    </Suspense>
  );
}

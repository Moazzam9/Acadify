
"use client";

import { useState, useMemo, Suspense } from 'react';
import { useFirestore, useCollection, useUser, useMemoFirebase, useDoc } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Trophy, Medal, Crown, BookOpen, Users, Target, Activity, SearchX } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { collection, query, where, limit, doc } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { useSearchParams } from 'next/navigation';

function LeaderboardPageContent() {
  const searchParams = useSearchParams();
  const firestore = useFirestore();
  const { user } = useUser();
  const [selectedClassId, setSelectedClassId] = useState<string>('');

  const queryFilter = searchParams.get('q')?.toLowerCase() || "";

  const profileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);
  const { data: profile } = useDoc(profileRef);
  const role = profile?.role?.toUpperCase();

  const classesQuery = useMemoFirebase(() => {
    if (!firestore || !user || !role) return null;
    if (role === 'TEACHER') {
      return query(collection(firestore, 'classes'), where('teacherId', '==', user.uid));
    }
    return null;
  }, [firestore, user, role]);

  const enrollmentsQuery = useMemoFirebase(() => {
    if (!firestore || !user || role !== 'STUDENT') return null;
    return query(collection(firestore, 'enrollments'), where('studentId', '==', user.uid));
  }, [firestore, user, role]);

  const { data: teacherClasses } = useCollection(classesQuery);
  const { data: studentEnrollments } = useCollection(enrollmentsQuery);

  const studentClassIds = useMemo(() => studentEnrollments?.map(e => e.classId) || [], [studentEnrollments]);
  const studentClassesQuery = useMemoFirebase(() => {
    if (!firestore || studentClassIds.length === 0) return null;
    return query(collection(firestore, 'classes'), where('id', 'in', studentClassIds.slice(0, 10)));
  }, [firestore, studentClassIds]);
  const { data: studentClasses } = useCollection(studentClassesQuery);

  const availableClasses = role === 'TEACHER' ? teacherClasses : studentClasses;

  useMemo(() => {
    if (availableClasses && availableClasses.length > 0 && !selectedClassId) {
      setSelectedClassId(availableClasses[0].id);
    }
  }, [availableClasses, selectedClassId]);

  const selectedClassEnrollmentsQuery = useMemoFirebase(() => {
    if (!firestore || !selectedClassId) return null;
    return query(collection(firestore, 'enrollments'), where('classId', '==', selectedClassId));
  }, [firestore, selectedClassId]);
  const { data: classEnrollments, isLoading: isEnrollmentsLoading } = useCollection(selectedClassEnrollmentsQuery);

  // Query for student profiles to get latest photos
  const studentIds = useMemo(() => {
    return classEnrollments?.map(enr => enr.studentId) || [];
  }, [classEnrollments]);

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

  const classSubmissionsQuery = useMemoFirebase(() => {
    if (!firestore || !selectedClassId || !user || !role) return null;
    
    // Satisfy Security Rules by providing appropriate filter
    if (role === 'TEACHER') {
      return query(
        collection(firestore, 'quizSubmissions'), 
        where(`quizTeachersReadAccess.${user.uid}`, '==', true),
        where('classId', '==', selectedClassId),
        limit(500)
      );
    }

    return query(
      collection(firestore, 'quizSubmissions'), 
      where('classId', '==', selectedClassId),
      limit(500)
    );
  }, [firestore, selectedClassId, user, role]);
  
  const { data: allSubmissions } = useCollection(classSubmissionsQuery);

  const classAttendanceQuery = useMemoFirebase(() => {
    if (!firestore || !selectedClassId) return null;
    return query(collection(firestore, 'attendance'), where('classId', '==', selectedClassId));
  }, [firestore, selectedClassId]);
  const { data: allAttendance } = useCollection(classAttendanceQuery);

  const rankings = useMemo(() => {
    if (!classEnrollments || !allSubmissions || !allAttendance) return [];

    const studentStats: Record<string, { studentId: string, name: string, photoURL: string, score: number, attendanceCount: number, quizCount: number }> = {};

    classEnrollments.forEach(enr => {
      const latestProfile = studentProfilesMap[enr.studentId];
      studentStats[enr.studentId] = {
        studentId: enr.studentId,
        name: latestProfile?.username || enr.studentName || 'Unknown Student',
        photoURL: latestProfile?.photoURL || enr.studentPhotoURL || '',
        score: 0,
        attendanceCount: 0,
        quizCount: 0
      };
    });

    allAttendance.forEach(record => {
      if (studentStats[record.studentId] && record.status === 'present') {
        studentStats[record.studentId].score += 50;
        studentStats[record.studentId].attendanceCount += 1;
      }
    });

    allSubmissions.forEach(sub => {
      if (studentStats[sub.studentId]) {
        studentStats[sub.studentId].score += (sub.score || 0);
        studentStats[sub.studentId].quizCount += 1;
      }
    });

    return Object.values(studentStats).sort((a, b) => b.score - a.score);
  }, [classEnrollments, allSubmissions, allAttendance, studentProfilesMap]);

  const filteredRankings = useMemo(() => {
    if (!rankings) return [];
    if (!queryFilter) return rankings;
    return rankings.filter(r => r.name.toLowerCase().includes(queryFilter));
  }, [rankings, queryFilter]);

  const selectedClassName = availableClasses?.find(c => c.id === selectedClassId)?.name || 'Select Class';

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="bg-amber-500/10 p-3 rounded-2xl text-amber-500">
            <Trophy className="h-8 w-8" />
          </div>
          <div>
            <h1 className="text-3xl font-headline font-bold">Class Leaderboards</h1>
            <p className="text-muted-foreground text-sm">Top performers based on attendance and assessments.</p>
          </div>
        </div>

        <div className="w-full md:w-64">
          <Select value={selectedClassId} onValueChange={setSelectedClassId}>
            <SelectTrigger className="clay-input h-12">
              <BookOpen className="h-4 w-4 mr-2 text-primary" />
              <SelectValue placeholder="Select a classroom" />
            </SelectTrigger>
            <SelectContent>
              {availableClasses?.map(cls => (
                <SelectItem key={cls.id} value={cls.id}>{cls.name}</SelectItem>
              ))}
              {!availableClasses?.length && <SelectItem value="none" disabled>No classes found</SelectItem>}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!selectedClassId ? (
        <Card className="clay-card border-none bg-muted/5 flex flex-col items-center justify-center py-24 text-center">
          <BookOpen className="h-16 w-16 text-muted-foreground/20 mb-4" />
          <h3 className="text-xl font-bold">No Classroom Selected</h3>
          <p className="text-muted-foreground max-w-xs mx-auto mt-2">Please select a class from the dropdown above to view the intelligence rankings.</p>
        </Card>
      ) : isEnrollmentsLoading ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="clay-card border-none p-8 flex flex-col items-center">
                <Skeleton className="h-20 w-20 rounded-full mb-4" />
                <Skeleton className="h-4 w-24 mb-2" />
                <Skeleton className="h-8 w-16" />
              </Card>
            ))}
          </div>
          <Card className="clay-card border-none p-0 overflow-hidden">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 p-4 border-b last:border-0">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-12" />
              </div>
            ))}
          </Card>
        </div>
      ) : filteredRankings.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {filteredRankings.slice(0, 3).map((student, idx) => {
              // Only show trophy/crown for top 3 overall, but search might filter these
              // For UX, we'll keep the top 3 visually distinct if they match search
              const originalRank = rankings.findIndex(r => r.studentId === student.studentId);
              
              return (
                <Card key={student.studentId} className={`clay-card border-none relative overflow-hidden ${originalRank === 0 ? 'border-amber-400 border-2 shadow-amber-400/10 shadow-xl scale-105 z-10' : ''}`}>
                  <CardHeader className="text-center pb-2">
                    <div className="flex justify-center mb-4">
                      <div className="relative">
                        <Avatar className="h-20 w-20 border-4 border-background shadow-lg">
                          <AvatarImage src={student.photoURL || `https://picsum.photos/seed/${student.studentId}/200/200`} className="object-cover" />
                          <AvatarFallback>{student.name.charAt(0)}</AvatarFallback>
                        </Avatar>
                        <div className="absolute -bottom-2 -right-2 bg-background rounded-full p-1 shadow-md border">
                          {originalRank === 0 ? <Crown className="h-6 w-6 text-amber-500" /> : originalRank === 1 ? <Medal className="h-6 w-6 text-slate-400" /> : originalRank === 2 ? <Medal className="h-6 w-6 text-orange-500" /> : <Trophy className="h-4 w-4 text-primary" />}
                        </div>
                      </div>
                    </div>
                    <CardTitle className="font-headline text-lg truncate px-4">{student.name}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-center">
                    <div className="text-3xl font-bold text-primary">{Math.round(student.score)} <span className="text-sm text-muted-foreground">PTS</span></div>
                    <div className="grid grid-cols-2 gap-2 mt-4">
                      <div className="bg-muted/30 p-2 rounded-xl">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Quizzes</p>
                        <p className="text-sm font-bold">{student.quizCount}</p>
                      </div>
                      <div className="bg-muted/30 p-2 rounded-xl">
                        <p className="text-[10px] uppercase font-bold text-muted-foreground">Attendance</p>
                        <p className="text-sm font-bold">{student.attendanceCount}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card className="clay-card border-none overflow-hidden">
            <CardHeader className="border-b bg-muted/5">
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" /> Class Standings: {selectedClassName}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y">
                {filteredRankings.slice(3).map((student, idx) => {
                  const originalRank = rankings.findIndex(r => r.studentId === student.studentId);
                  return (
                    <div key={student.studentId} className="flex items-center gap-4 p-4 hover:bg-muted/20 transition-colors">
                      <div className="w-8 text-center font-bold text-muted-foreground">{originalRank + 1}</div>
                      <Avatar className="h-10 w-10">
                        <AvatarImage src={student.photoURL || `https://picsum.photos/seed/${student.studentId}/100/100`} className="object-cover" />
                        <AvatarFallback>{student.name.charAt(0)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="font-bold truncate">{student.name}</p>
                        <div className="flex items-center gap-3 mt-0.5">
                          <span className="text-[10px] font-medium text-muted-foreground uppercase flex items-center gap-1">
                            <Target className="h-2.5 w-2.5" /> {student.quizCount} Quizzes
                          </span>
                          <span className="text-[10px] font-medium text-muted-foreground uppercase flex items-center gap-1">
                            <Activity className="h-2.5 w-2.5" /> {student.attendanceCount} Present
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-primary">{Math.round(student.score)} PTS</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </>
      ) : (
        <div className="text-center py-20 clay-card border-2 border-dashed bg-muted/5">
          {queryFilter ? (
            <>
              <SearchX className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-20" />
              <p className="font-bold text-lg">No students found matching "{queryFilter}"</p>
              <p className="text-sm text-muted-foreground">Try a different name or clear the search.</p>
            </>
          ) : (
            <>
              <BookOpen className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-20" />
              <p className="text-muted-foreground font-bold text-lg">No active rankings for this class.</p>
              <p className="text-sm text-muted-foreground">Encourage students to participate in quizzes and attend sessions to see growth data.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function LeaderboardPage() {
  return (
    <Suspense fallback={
      <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <Skeleton className="h-12 w-12 rounded-2xl" />
            <div>
              <Skeleton className="h-8 w-48 mb-2" />
              <Skeleton className="h-4 w-72" />
            </div>
          </div>
        </div>
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <Card key={i} className="clay-card border-none p-8 flex flex-col items-center">
                <Skeleton className="h-20 w-20 rounded-full mb-4" />
                <Skeleton className="h-4 w-24 mb-2" />
                <Skeleton className="h-8 w-16" />
              </Card>
            ))}
          </div>
        </div>
      </div>
    }>
      <LeaderboardPageContent />
    </Suspense>
  );
}

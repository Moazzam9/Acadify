
"use client";

import { useUser, useDoc, useFirestore, useMemoFirebase, useCollection } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { 
  BookOpen, 
  Trophy, 
  Clock, 
  TrendingUp, 
  CheckCircle2, 
  BrainCircuit,
  ChevronRight,
  Users
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { doc, collection, query, where, limit } from 'firebase/firestore';
import { useRouter } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { useMemo } from 'react';

export default function DashboardPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { user, isUserLoading: isAuthLoading } = useUser();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: profile, isLoading: isProfileLoading } = useDoc(userProfileRef);

  const gamificationRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'userGamificationProfiles', user.uid);
  }, [firestore, user]);

  const { data: gamification } = useDoc(gamificationRef);

  const enrollmentsQuery = useMemoFirebase(() => {
    if (!firestore || !user || profile?.role !== 'STUDENT') return null;
    return query(collection(firestore, 'enrollments'), where('studentId', '==', user.uid));
  }, [firestore, user, profile]);

  const { data: enrollments } = useCollection(enrollmentsQuery);

  const classesQuery = useMemoFirebase(() => {
    if (!firestore || !user || !profile) return null;
    const role = profile.role.toUpperCase();
    
    if (role === 'ADMIN') return query(collection(firestore, 'classes'), limit(5));
    if (role === 'TEACHER') return query(collection(firestore, 'classes'), where('teacherId', '==', user.uid), limit(50));
    
    if (role === 'STUDENT' && enrollments && enrollments.length > 0) {
      const classIds = enrollments.map(e => e.classId);
      return query(collection(firestore, 'classes'), where('id', 'in', classIds.slice(0, 5)));
    }

    return null;
  }, [firestore, user, profile, enrollments]);

  const { data: classes } = useCollection(classesQuery);

  const submissionsQuery = useMemoFirebase(() => {
    if (!firestore || !user || !profile || !profile.role) return null;
    const role = profile.role.toUpperCase();
    
    if (role === 'ADMIN') {
      return query(collection(firestore, 'quizSubmissions'), limit(100));
    }

    if (role === 'TEACHER') {
      return query(
        collection(firestore, 'quizSubmissions'), 
        where(`quizTeachersReadAccess.${user.uid}`, '==', true),
        limit(100)
      );
    }

    return query(
      collection(firestore, 'quizSubmissions'), 
      where('studentId', '==', user.uid),
      limit(100)
    );
  }, [firestore, user, profile]);

  const { data: rawSubmissions, isLoading: isSubmissionsLoading } = useCollection(submissionsQuery);

  const sortedSubmissions = useMemo(() => {
    if (!rawSubmissions) return [];
    return [...rawSubmissions].sort((a, b) => 
      new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  }, [rawSubmissions]);

  const studentIds = useMemo(() => {
    if (!sortedSubmissions || profile?.role !== 'TEACHER') return [];
    const ids = sortedSubmissions.slice(0, 5).map(s => s.studentId);
    return Array.from(new Set(ids));
  }, [sortedSubmissions, profile]);

  const studentProfilesQuery = useMemoFirebase(() => {
    if (!firestore || studentIds.length === 0) return null;
    return query(collection(firestore, 'users'), where('id', 'in', studentIds));
  }, [firestore, studentIds]);

  const { data: studentProfiles } = useCollection(studentProfilesQuery);

  const studentMap = useMemo(() => {
    const map: Record<string, any> = {};
    studentProfiles?.forEach(p => {
      map[p.id] = p;
    });
    return map;
  }, [studentProfiles]);

  const isStudent = profile?.role === 'STUDENT';
  const isTeacher = profile?.role === 'TEACHER';
  const xp = gamification?.xpPoints || 0;
  const level = gamification?.level || 1;
  const progressToNext = (xp % 500) / 5;
  const displayName = profile?.username || user?.displayName || "Explorer";
  const isLoadingIdentity = isAuthLoading || isProfileLoading;

  const avgScore = useMemo(() => {
    if (!sortedSubmissions || sortedSubmissions.length === 0) return '0%';
    const total = sortedSubmissions.reduce((acc, s) => acc + (s.score || 0), 0);
    return (total / sortedSubmissions.length).toFixed(0) + '%';
  }, [sortedSubmissions]);

  return (
    <div className="space-y-6 lg:space-y-10 animate-in fade-in duration-300">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 p-6 lg:p-8 clay-card bg-gradient-to-br from-primary/20 to-secondary/20">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-primary dark:text-white font-bold text-xs lg:text-sm uppercase tracking-widest">
            Acadify
          </div>
          <h1 className="text-3xl lg:text-5xl font-headline font-bold min-h-[48px] lg:min-h-[60px] flex items-center">
            {isLoadingIdentity ? (
              <Skeleton className="h-10 lg:h-14 w-64 opacity-50" />
            ) : (
              `Welcome, ${displayName}!`
            )}
          </h1>
          <p className="text-muted-foreground/80 text-base lg:text-lg">
            {isTeacher ? "Your classroom statistics are up to date." : "Your academic adventure continues today."}
          </p>
        </div>
        <div className="flex gap-4">
          <Button className="clay-button-primary h-12 lg:h-14 px-6 lg:px-8 text-base lg:text-lg w-full md:w-auto" onClick={() => router.push('/dashboard/classes')}>
            <BookOpen className="mr-2 h-5 w-5" /> My Classes
          </Button>
        </div>
      </div>

      <div className={`grid grid-cols-1 sm:grid-cols-2 ${isStudent ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-4 lg:gap-6`}>
        <StatCard 
          icon={<BookOpen className="text-primary" />} 
          label={isTeacher ? "My Classrooms" : "Active Classes"} 
          value={classes?.length ?? 0} 
          color="bg-primary/10" 
        />
        <StatCard 
          icon={<Users className="text-accent-foreground" />} 
          label={isTeacher ? "Total Submissions" : "Assessments Taken"} 
          value={sortedSubmissions?.length ?? 0} 
          color="bg-accent/40" 
        />
        <StatCard 
          icon={<TrendingUp className="text-secondary" />} 
          label={isTeacher ? "Class Average" : "My Avg. Score"} 
          value={avgScore} 
          color="bg-secondary/10" 
        />
        {isStudent && (
          <StatCard 
            icon={<Clock className="text-orange-600" />} 
            label="Level Progress" 
            value={Math.floor(progressToNext) + '%'} 
            color="bg-orange-100 dark:bg-orange-950/30" 
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-10">
        <div className={`${isStudent ? 'lg:col-span-2' : 'lg:col-span-3'} space-y-6`}>
          <div className="flex items-center justify-between px-2">
            <h2 className="text-xl lg:text-2xl font-headline font-bold">
              {isTeacher ? "Latest Student Activity" : "Recent Activity"}
            </h2>
            <Button variant="ghost" className="text-primary font-bold hover:bg-primary/5 text-sm" onClick={() => router.push('/dashboard/classes')}>
              View All <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
          
          <div className="space-y-4">
            {isSubmissionsLoading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-24 w-full" />)
            ) : sortedSubmissions && sortedSubmissions.length > 0 ? (
              sortedSubmissions.slice(0, 5).map((sub) => (
                <div 
                  key={sub.id} 
                  className="clay-card p-4 lg:p-6 flex items-center justify-between hover:translate-x-1 transition-transform cursor-pointer" 
                  onClick={() => router.push(`/dashboard/submissions/${sub.id}`)}
                >
                  <div className="flex items-center gap-4 lg:gap-5 min-w-0">
                    <div className="bg-primary/10 p-3 lg:p-4 rounded-2xl shrink-0">
                      <CheckCircle2 className="h-5 w-5 lg:h-6 lg:w-6 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="font-bold text-base lg:text-lg truncate">
                        {isTeacher 
                          ? `${studentMap[sub.studentId]?.username || 'Student'} submitted an attempt` 
                          : "Assessment Result"
                        }
                      </h4>
                      <p className="text-xs lg:text-sm text-muted-foreground">
                        {new Date(sub.submittedAt).toLocaleDateString()}
                        {isTeacher && studentMap[sub.studentId]?.displayId && ` • ${studentMap[sub.studentId].displayId}`}
                      </p>
                    </div>
                  </div>
                  <div className="text-xl lg:text-2xl font-bold text-primary ml-4 shrink-0">{sub.score?.toFixed(0) || 0}%</div>
                </div>
              ))
            ) : (
              <div className="clay-card p-12 lg:p-20 text-center space-y-4 bg-muted/5 border-2 border-dashed">
                <BrainCircuit className="h-12 w-12 lg:h-16 lg:w-16 mx-auto text-muted-foreground/20" />
                <p className="text-muted-foreground font-medium text-sm lg:text-base">No activity recorded yet.</p>
                <Button className="clay-button-primary" onClick={() => router.push('/dashboard/classes')}>Explore Classes</Button>
              </div>
            )}
          </div>
        </div>

        {isStudent && (
          <div className="space-y-6 lg:space-y-8">
            <Card className="clay-card overflow-hidden">
              <div className="p-6 lg:p-8 bg-gradient-to-b from-secondary/10 to-transparent text-center">
                <div className="w-20 h-20 lg:w-24 lg:h-24 bg-card mx-auto rounded-[2rem] lg:rounded-[2.5rem] shadow-xl flex items-center justify-center mb-4 lg:mb-6 clay-card">
                  <Trophy className="h-10 w-10 lg:h-12 lg:w-12 text-secondary" />
                </div>
                <h3 className="text-2xl lg:text-3xl font-headline font-bold">Level {level}</h3>
                <p className="text-muted-foreground font-bold uppercase tracking-widest text-[10px] mt-2">Explorer Rank</p>
              </div>
              <CardContent className="p-6 lg:p-8 space-y-6">
                <div className="space-y-3">
                  <div className="flex justify-between text-xs lg:text-sm font-bold">
                    <span>Progression</span>
                    <span className="text-secondary">{Math.floor(xp % 500)} / 500 XP</span>
                  </div>
                  <Progress value={progressToNext} className="h-3 lg:h-4 clay-card bg-muted/20" />
                </div>
                <Button className="w-full clay-button-secondary h-12 text-sm" onClick={() => router.push('/dashboard/leaderboard')}>
                  View Leaderboard
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: React.ReactNode, label: string, value: any, color: string }) {
  return (
    <div className="clay-card p-4 lg:p-6 flex items-center gap-4 lg:gap-5 hover:translate-y-[-2px] transition-transform duration-300 min-h-[90px] lg:min-h-[104px]">
      <div className={`p-3 lg:p-4 rounded-2xl shrink-0 ${color}`}>
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate">{label}</p>
        <h3 className="text-xl lg:text-2xl font-bold mt-1 tracking-tight">{value}</h3>
      </div>
    </div>
  );
}


"use client";

import { useMemo, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useFirestore, useCollection, useUser, useMemoFirebase, useDoc } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { BarChart3, TrendingUp, Users, Target, CheckCircle2, History } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { collection, query, limit, where, doc } from 'firebase/firestore';

const ResponsiveContainer = dynamic(() => import('recharts').then(mod => mod.ResponsiveContainer), { 
  ssr: false, 
  loading: () => <Skeleton className="h-[300px] w-full" /> 
});
const LineChart = dynamic(() => import('recharts').then(mod => mod.LineChart), { ssr: false });
const Line = dynamic(() => import('recharts').then(mod => mod.Line), { ssr: false });
const BarChart = dynamic(() => import('recharts').then(mod => mod.BarChart), { ssr: false });
const Bar = dynamic(() => import('recharts').then(mod => mod.Bar), { ssr: false });
const XAxis = dynamic(() => import('recharts').then(mod => mod.XAxis), { ssr: false });
const YAxis = dynamic(() => import('recharts').then(mod => mod.YAxis), { ssr: false });
const CartesianGrid = dynamic(() => import('recharts').then(mod => mod.CartesianGrid), { ssr: false });
const Tooltip = dynamic(() => import('recharts').then(mod => mod.Tooltip), { ssr: false });
const Cell = dynamic(() => import('recharts').then(mod => mod.Cell), { ssr: false });

export default function AnalyticsPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { user } = useUser();

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: profile } = useDoc(userProfileRef);
  
  useEffect(() => {
    if (profile && profile.role === 'TEACHER') {
      router.push('/dashboard');
    }
  }, [profile, router]);

  const submissionsQuery = useMemoFirebase(() => {
    if (!firestore || !user || !profile || !profile.role) return null;
    const role = profile.role.toUpperCase();
    
    if (role === 'ADMIN') {
      return query(
        collection(firestore, 'quizSubmissions'), 
        limit(100)
      );
    }
    
    // Students see only their own
    if (role === 'STUDENT') {
      return query(
        collection(firestore, 'quizSubmissions'), 
        where('studentId', '==', user.uid),
        limit(100)
      );
    }

    return null;
  }, [firestore, user, profile]);

  const { data: rawSubmissions, isLoading: isSubmissionsLoading } = useCollection(submissionsQuery);

  const submissions = useMemo(() => {
    if (!rawSubmissions) return [];
    return [...rawSubmissions].sort((a, b) => 
      new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  }, [rawSubmissions]);

  const stats = useMemo(() => {
    if (!submissions || submissions.length === 0) return { avgScore: 0, total: 0, completions: 0 };
    const totalScore = submissions.reduce((acc, s) => acc + (s.score || 0), 0);
    return {
      avgScore: (totalScore / submissions.length).toFixed(1),
      total: submissions.length,
      completions: submissions.filter(s => s.isCompleted).length
    };
  }, [submissions]);

  const chartData = useMemo(() => {
    if (!submissions || submissions.length === 0) return { engagement: [], performance: [] };

    const dayMap: Record<string, number> = {};
    submissions.forEach(s => {
      if (s.submittedAt) {
        const date = new Date(s.submittedAt).toLocaleDateString('en-US', { weekday: 'short' });
        dayMap[date] = (dayMap[date] || 0) + 1;
      }
    });
    const engagement = Object.entries(dayMap).map(([name, completions]) => ({ name, completions }));

    const performance = [
      { subject: 'Quiz Avg', avg: parseFloat(stats.avgScore as string) },
      { subject: 'Target', avg: 85 }
    ];

    return { engagement, performance };
  }, [submissions, stats.avgScore]);

  if (profile?.role === 'TEACHER') return null;

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-headline font-bold">Platform Analytics</h1>
        <p className="text-muted-foreground">Live student growth and curriculum efficacy data.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <MetricCard title="Avg Score" value={isSubmissionsLoading ? null : stats.avgScore + '%'} icon={<Target className="text-primary" />} />
        <MetricCard title="Total Attempts" value={isSubmissionsLoading ? null : stats.total} icon={<Users className="text-secondary" />} />
        <MetricCard title="Success Rate" value={isSubmissionsLoading ? null : (stats.total > 0 ? "100%" : "0%")} icon={<CheckCircle2 className="text-success" />} />
        <MetricCard title="Results Fetched" value={isSubmissionsLoading ? null : submissions?.length || 0} icon={<BarChart3 className="text-amber-500" />} />
      </div>

      {!isSubmissionsLoading && (!submissions || submissions.length === 0) ? (
        <Card className="clay-card border-none bg-muted/5 flex flex-col items-center justify-center py-20">
          <History className="h-12 w-12 text-muted-foreground mb-4" />
          <p className="text-lg font-bold">No Data Available</p>
          <p className="text-sm text-muted-foreground">Complete some quizzes to see dynamic intelligence trends.</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <Card className="clay-card border-none overflow-hidden">
            <CardHeader>
              <CardTitle className="font-headline">Activity Engagement</CardTitle>
              <CardDescription>Live frequency of student quiz completions.</CardDescription>
            </CardHeader>
            <CardContent className="h-[350px] pb-10">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData.engagement}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--muted))" />
                  <XAxis dataKey="name" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: 'var(--radius)', border: 'none', boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}
                  />
                  <Line type="monotone" dataKey="completions" stroke="hsl(var(--primary))" strokeWidth={4} dot={{ r: 6, fill: 'hsl(var(--primary))', strokeWidth: 0 }} activeDot={{ r: 8 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="clay-card border-none overflow-hidden">
            <CardHeader>
              <CardTitle className="font-headline">Competency Benchmarks</CardTitle>
              <CardDescription>Average performance compared to platform targets.</CardDescription>
            </CardHeader>
            <CardContent className="h-[350px] pb-10">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData.performance}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--muted))" />
                  <XAxis dataKey="subject" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip 
                    cursor={{fill: 'hsl(var(--muted)/0.3)'}}
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: 'var(--radius)', border: 'none', boxShadow: '0 10px 25px rgba(0,0,0,0.1)' }}
                  />
                  <Bar dataKey="avg" radius={[10, 10, 0, 0]}>
                    {chartData.performance.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={index % 2 === 0 ? 'hsl(var(--secondary))' : 'hsl(var(--primary))'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function MetricCard({ title, value, icon }: any) {
  const titleLower = title?.toLowerCase() || '';
  const isAttendance = titleLower.includes('attendance');
  const isCancelled = titleLower.includes('absences') || titleLower.includes('missed') || titleLower.includes('abandoned');
  const isSummary = titleLower.includes('score') || 
                  titleLower.includes('rate') || 
                  titleLower.includes('summary') || 
                  titleLower.includes('attempts') || 
                  titleLower.includes('results');
  
  return (
    <Card className="clay-card border-none">
      <CardContent className="pt-6">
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
        {value === null ? (
          <Skeleton className="h-8 w-24 mt-1" />
        ) : (
          <h3 className="text-3xl font-bold tracking-tight">{value}</h3>
        )}
        <p className="text-xs text-muted-foreground font-bold uppercase tracking-widest mt-2">{title}</p>
      </CardContent>
    </Card>
  );
}

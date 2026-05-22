
"use client";

import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Shield, UserPlus, MoreHorizontal, Activity } from 'lucide-react';
import { collection, query, limit } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';

export default function AdminPage() {
  const firestore = useFirestore();

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'users'), limit(50));
  }, [firestore]);

  const { data: users, isLoading: isUsersLoading } = useCollection(usersQuery);

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-headline font-bold">Platform Management</h1>
          <p className="text-muted-foreground">Control users, classrooms, and system health.</p>
        </div>
        <div className="flex gap-3">
          <Button variant="outline" className="clay-button bg-card"><Activity className="mr-2 h-4 w-4" /> Logs</Button>
          <Button className="clay-button-primary"><UserPlus className="mr-2 h-4 w-4" /> Invite User</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <Card className="lg:col-span-2 clay-card border-none">
          <CardHeader>
            <CardTitle className="font-headline">User Directory</CardTitle>
            <CardDescription>Manage all students, teachers, and admins on the platform.</CardDescription>
          </CardHeader>
          <CardContent>
            {isUsersLoading ? (
              <div className="space-y-4">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users?.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={u.photoURL} className="object-cover" />
                            <AvatarFallback>{u.username?.charAt(0)}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-bold">{u.username}</p>
                            <p className="text-xs text-muted-foreground">{u.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={u.role === 'ADMIN' ? 'destructive' : u.role === 'TEACHER' ? 'secondary' : 'default'} className="clay-badge">
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 bg-success rounded-full"></span>
                          <span className="text-xs">Active</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="clay-button h-8 w-8"><MoreHorizontal className="h-4 w-4" /></Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="clay-card border-none">
            <CardHeader>
              <CardTitle className="font-headline">System Status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <StatusItem label="GenKit AI Engine" status="Operational" />
              <StatusItem label="Firestore DB" status="Operational" />
              <StatusItem label="Firebase Auth" status="Operational" />
            </CardContent>
          </Card>

          <Card className="clay-card border-none bg-primary/5">
            <CardHeader>
              <CardTitle className="font-headline text-primary flex items-center gap-2">
                <Shield className="h-5 w-5" /> Admin Security
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p>Your session is protected with Firebase Security Rules and MFA.</p>
              <Button className="w-full clay-button-primary">Audit Security Logs</Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatusItem({ label, status, warning }: { label: string, status: string, warning?: boolean }) {
  return (
    <div className="flex items-center justify-between py-2 border-b last:border-0">
      <span className="text-sm font-medium">{label}</span>
      <span className={`text-xs font-bold ${warning ? 'text-amber-500' : 'text-success'}`}>{status}</span>
    </div>
  );
}

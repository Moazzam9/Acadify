
"use client";

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, useUser } from '@/firebase';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc } from 'firebase/firestore';
import { useFirestore } from '@/firebase';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, UserPlus, GraduationCap, BookOpen } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import Link from 'next/link';

export default function SignupPage() {
  const router = useRouter();
  const auth = useAuth();
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (user && !isUserLoading) {
      router.push('/dashboard');
    }
  }, [user, isUserLoading, router]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || !username || !role) {
      toast({ variant: "destructive", title: "Missing Fields", description: "Please fill in all requirements." });
      return;
    }

    setIsLoading(true);
    
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = userCredential.user;

      // Update Auth Profile for instant availability
      await updateProfile(newUser, { displayName: username });

      // Save role hint for instant dashboard rendering
      const finalRole = role.toUpperCase();
      localStorage.setItem('user_role_hint', finalRole);

      const displayId = finalRole === 'STUDENT' 
        ? `STU-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
        : null;

      const userDocRef = doc(firestore, 'users', newUser.uid);
      setDocumentNonBlocking(userDocRef, {
        id: newUser.uid,
        email: newUser.email,
        username: username,
        role: finalRole,
        displayId: displayId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }, {});

      const gamificationDocRef = doc(firestore, 'userGamificationProfiles', newUser.uid);
      setDocumentNonBlocking(gamificationDocRef, {
        id: newUser.uid,
        userId: newUser.uid,
        xpPoints: 0,
        level: 1,
        lastActivityAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }, {});

      toast({ title: "Account Created", description: `Welcome to Acadify, ${username}!` });
    } catch (error: any) {
      toast({ 
        variant: "destructive", 
        title: "Signup failed", 
        description: error.message || "Could not create account."
      });
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center px-4 py-12">
      <div className="mb-8 flex flex-col items-center animate-in fade-in slide-in-from-top-4 duration-700">
        <div className="bg-primary/10 p-4 rounded-3xl mb-4">
          <img src="/logo.png" alt="Acadify Logo" className="h-12 w-12 object-contain" />
        </div>
        <h1 className="text-4xl font-headline font-bold">Join Acadify</h1>
      </div>

      <Card className="w-full max-w-md shadow-2xl border-t-4 border-t-primary animate-in zoom-in-95 duration-500">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl font-headline">Create Account</CardTitle>
          <CardDescription>
            Join the intelligent future of learning.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSignup}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Full Name</label>
              <Input 
                placeholder="Jane Doe" 
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required 
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Email Address</label>
              <Input 
                type="email" 
                placeholder="name@university.edu" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Password</label>
              <Input 
                type="password" 
                placeholder="••••••••" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required 
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">I am a...</label>
              <Select value={role} onValueChange={(v: any) => setRole(v)}>
                <SelectTrigger className="h-12">
                  <SelectValue placeholder="Select your role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="STUDENT">
                    <div className="flex items-center gap-2">
                      <BookOpen className="h-4 w-4" /> Student
                    </div>
                  </SelectItem>
                  <SelectItem value="TEACHER">
                    <div className="flex items-center gap-2">
                      <GraduationCap className="h-4 w-4" /> Teacher
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button className="w-full h-12 text-lg shadow-lg shadow-primary/20" type="submit" disabled={isLoading || isUserLoading}>
              {isLoading ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <><UserPlus className="mr-2 h-5 w-5" /> Create Account</>}
            </Button>
            <div className="text-center text-sm">
              <span className="text-muted-foreground">Already have an account? </span>
              <Link href="/login" className="text-primary font-bold hover:underline">Sign In</Link>
            </div>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}

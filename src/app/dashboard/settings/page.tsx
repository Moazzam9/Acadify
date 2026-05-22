
"use client";

import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { User as UserIcon, Bell, Copy, Check, Loader2, Camera, Trash2 } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { doc, collection, query, where, getDocs } from 'firebase/firestore';
import { Skeleton } from '@/components/ui/skeleton';
import { useState, useEffect, useRef } from 'react';
import { updateDocumentNonBlocking, deleteDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { deleteUser } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export default function SettingsPage() {
  const router = useRouter();
  const firestore = useFirestore();
  const { user, isUserLoading: isAuthLoading } = useUser();
  const [hasCopied, setHasCopied] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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

  useEffect(() => {
    if (profile?.username && !nameInput) {
      setNameInput(profile.username);
    }
  }, [profile, nameInput]);

  const handleSave = () => {
    if (!userProfileRef) return;
    
    if (!nameInput.trim()) {
      toast({ variant: "destructive", title: "Invalid Name", description: "Your name cannot be empty." });
      return;
    }

    setIsSaving(true);
    
    updateDocumentNonBlocking(userProfileRef, {
      username: nameInput.trim(),
      updatedAt: new Date().toISOString()
    });

    setTimeout(() => {
      setIsSaving(false);
      toast({ title: "Settings Saved", description: "Your profile information has been updated successfully." });
    }, 600);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userProfileRef) return;

    if (file.size > 2 * 1024 * 1024) {
      toast({ variant: "destructive", title: "File too large", description: "Please upload an image smaller than 2MB." });
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64 = reader.result as string;
      updateDocumentNonBlocking(userProfileRef, {
        photoURL: base64,
        updatedAt: new Date().toISOString()
      });
      
      if (gamificationRef) {
        updateDocumentNonBlocking(gamificationRef, {
          photoURL: base64,
          updatedAt: new Date().toISOString()
        });
      }

      toast({ title: "Avatar Updated", description: "Your profile picture has been saved." });
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteAccount = async () => {
    if (!user || !firestore) return;

    setIsDeleting(true);
    try {
      // 1. Delete Primary User Profile from Firestore
      if (userProfileRef) {
        deleteDocumentNonBlocking(userProfileRef);
      }

      // 2. Delete Gamification Profile from Firestore
      if (gamificationRef) {
        deleteDocumentNonBlocking(gamificationRef);
      }

      // 3. Cleanup related data (Enrollments and Submissions)
      const enrollmentsQuery = query(collection(firestore, 'enrollments'), where('studentId', '==', user.uid));
      const enrollmentsSnap = await getDocs(enrollmentsQuery);
      enrollmentsSnap.forEach(d => deleteDocumentNonBlocking(d.ref));

      const submissionsQuery = query(collection(firestore, 'quizSubmissions'), where('studentId', '==', user.uid));
      const submissionsSnap = await getDocs(submissionsQuery);
      submissionsSnap.forEach(d => deleteDocumentNonBlocking(d.ref));

      // 4. Delete the User from Firebase Auth
      await deleteUser(user);

      toast({ title: "Account Deleted", description: "All your data has been permanently removed." });
      router.push('/');
    } catch (error: any) {
      console.error('Account deletion error:', error);
      if (error.code === 'auth/requires-recent-login') {
        toast({ 
          variant: "destructive", 
          title: "Security Verification Required", 
          description: "Please sign out and sign back in to confirm your identity before deleting your account." 
        });
      } else {
        toast({ 
          variant: "destructive", 
          title: "Deletion Failed", 
          description: error.message || "An error occurred while removing your account." 
        });
      }
      setIsDeleting(false);
    }
  };

  const copyId = () => {
    if (profile?.displayId) {
      navigator.clipboard.writeText(profile.displayId);
      setHasCopied(true);
      toast({ title: "Copied!", description: "Student ID copied to clipboard." });
      setTimeout(() => setHasCopied(false), 2000);
    }
  };

  const isStudent = profile?.role === 'STUDENT';
  const displayName = profile?.username || user?.displayName || "Explorer";
  const emailAddress = profile?.email || user?.email || "";
  const isGlobalLoading = isAuthLoading || isProfileLoading;

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-300">
      <div>
        <h1 className="text-3xl font-headline font-bold">Account Settings</h1>
        <p className="text-muted-foreground">Manage your identity and platform preferences.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-4">
          <Card className="clay-card border-none">
            <CardContent className="p-6 text-center">
              <div className="relative inline-block mb-4">
                <Avatar className="h-24 w-24 border-none clay-button">
                  {profile?.photoURL ? (
                    <AvatarImage src={profile.photoURL} className="object-cover" />
                  ) : user ? (
                    <AvatarImage src={`https://picsum.photos/seed/${user.uid}/200/200`} />
                  ) : null}
                  <AvatarFallback className="bg-primary/10 text-primary text-2xl">
                    {displayName.charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 bg-primary text-primary-foreground p-2 rounded-full shadow-lg hover:scale-110 transition-transform"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  className="hidden" 
                  accept="image/*" 
                  onChange={handlePhotoUpload}
                />
              </div>

              <div className="min-h-[2.5rem] flex flex-col items-center">
                {isGlobalLoading ? (
                  <Skeleton className="h-6 w-32 mb-1" />
                ) : (
                  <h3 className="font-bold text-lg">{displayName}</h3>
                )}
                {isGlobalLoading ? (
                  <Skeleton className="h-4 w-40" />
                ) : (
                  <p className="text-sm text-muted-foreground">{emailAddress}</p>
                )}
              </div>

              {profile?.displayId && (
                <div className="mt-6 p-3 bg-muted/30 rounded-2xl border border-dashed border-primary/20">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Unique Identifier</p>
                  <div className="flex items-center justify-center gap-2">
                    <code className="text-lg font-bold text-primary">{profile.displayId}</code>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={copyId}>
                      {hasCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              )}

              <Button 
                variant="outline" 
                className="mt-4 w-full clay-button bg-card" 
                onClick={() => fileInputRef.current?.click()}
              >
                Change Avatar
              </Button>
            </CardContent>
          </Card>
          
          {isStudent && (
            <div className="clay-card p-4 space-y-2 bg-muted/20 border-none">
              <h4 className="text-xs font-bold uppercase text-muted-foreground tracking-widest">Platform Stats</h4>
              <div className="flex justify-between text-sm">
                <span className="font-medium">Total XP</span>
                <span className="font-bold text-primary">{gamification?.xpPoints ?? 0}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">Rank</span>
                <span className="font-bold text-secondary">Level {gamification?.level ?? 1}</span>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-8">
          <Card className="clay-card border-none">
            <CardHeader>
              <CardTitle className="font-headline">Profile Information</CardTitle>
              <CardDescription>Update your public identity on Acadify.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label className="font-bold">Display Name</Label>
                  <Input 
                    value={nameInput} 
                    onChange={(e) => setNameInput(e.target.value)}
                    className="clay-input" 
                    placeholder="e.g. Jane Doe" 
                  />
                </div>
                <div className="space-y-2">
                  <Label className="font-bold">Email Address</Label>
                  <Input value={emailAddress} disabled className="clay-input opacity-60 cursor-not-allowed" />
                  <p className="text-[10px] text-muted-foreground italic">Email is managed by authentication providers.</p>
                </div>
              </div>
            </CardContent>
            <CardFooter className="border-t bg-muted/5">
              <Button onClick={handleSave} className="clay-button-primary" disabled={isSaving || isGlobalLoading}>
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : 'Save Changes'}
              </Button>
            </CardFooter>
          </Card>

          <Card className="clay-card border-none border-destructive/20 bg-destructive/5 overflow-hidden">
            <CardHeader>
              <CardTitle className="text-destructive font-headline flex items-center gap-2">
                <Trash2 className="h-5 w-5" /> Danger Zone
              </CardTitle>
              <CardDescription>Permanently remove your account and all associated data from Acadify.</CardDescription>
            </CardHeader>
            <CardFooter>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" className="clay-button bg-destructive text-white" disabled={isDeleting || isGlobalLoading}>
                    {isDeleting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : 'Delete Account'}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="clay-card border-none">
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-headline text-destructive">Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This action is permanent and cannot be undone. All your progress, levels, and classroom enrollments will be erased from our database.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel className="clay-button">Cancel</AlertDialogCancel>
                    <AlertDialogAction 
                      onClick={handleDeleteAccount}
                      className="clay-button-primary bg-destructive text-white hover:bg-destructive/90"
                    >
                      Delete Forever
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  );
}

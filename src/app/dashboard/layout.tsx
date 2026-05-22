
"use client";

import { useEffect, useState, Suspense } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useUser, useDoc, useMemoFirebase, useFirestore } from '@/firebase';
import { SidebarNav } from '@/components/dashboard/SidebarNav';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Search, Menu } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Toaster } from '@/components/ui/toaster';
import { doc } from 'firebase/firestore';
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';

function SearchBar() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || "");

  useEffect(() => {
    setSearchQuery(searchParams.get('q') || "");
  }, [searchParams]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams(searchParams.toString());
    if (searchQuery.trim()) {
      params.set('q', searchQuery.trim());
    } else {
      params.delete('q');
    }
    router.push(`${pathname}?${params.toString()}`);
  };

  return (
    <form onSubmit={handleSearchSubmit} className="relative w-full max-w-[400px] group hidden sm:block">
      <Search className="absolute left-6 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
      <input 
        className="clay-input w-full pl-14 text-sm font-medium" 
        placeholder="Search classes or names..." 
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />
    </form>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const firestore = useFirestore();
  const { user, isUserLoading: isAuthLoading } = useUser();
  const { toast } = useToast();
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  
  const [roleHint, setRoleHint] = useState<string | null>(null);

  const userProfileRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: profile, isLoading: isProfileLoading } = useDoc(userProfileRef);

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.push('/login');
    }
  }, [user, isAuthLoading, router]);

  useEffect(() => {
    const savedHint = localStorage.getItem('user_role_hint');
    if (savedHint) {
      setRoleHint(savedHint.toUpperCase());
    }
  }, []);

  useEffect(() => {
    if (profile?.role) {
      const formattedRole = profile.role.toUpperCase();
      localStorage.setItem('user_role_hint', formattedRole);
      setRoleHint(formattedRole);
    }
  }, [profile]);

  const activeRole = (profile?.role || roleHint)?.toUpperCase();
  const displayName = profile?.username || user?.displayName || "Explorer";
  const isLoading = isAuthLoading || isProfileLoading;

  return (
    <div className="min-h-screen bg-background text-foreground flex overflow-x-hidden">
      <div className="hidden lg:block w-72 shrink-0">
        <SidebarNav role={activeRole} />
      </div>
      
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <header className="h-20 lg:h-24 sticky top-0 z-30 px-4 lg:px-10 flex items-center justify-between bg-background/80 backdrop-blur-md border-b">
          <div className="flex items-center gap-4 lg:gap-0 flex-1">
            <div className="lg:hidden">
              <Sheet open={isMobileNavOpen} onOpenChange={setIsMobileNavOpen}>
                <SheetTrigger asChild>
                  <Button variant="ghost" size="icon" className="clay-button bg-card h-10 w-10">
                    <Menu className="h-5 w-5" />
                  </Button>
                </SheetTrigger>
                <SheetContent side="left" className="p-0 w-72 border-none">
                  <SheetHeader className="sr-only">
                    <SheetTitle>Navigation Menu</SheetTitle>
                    <SheetDescription>Access your tools and classrooms.</SheetDescription>
                  </SheetHeader>
                  <SidebarNav role={activeRole} onNavigate={() => setIsMobileNavOpen(false)} isMobile />
                </SheetContent>
              </Sheet>
            </div>

            <Suspense fallback={
              <div className="relative w-full max-w-[400px] group hidden sm:block">
                <Search className="absolute left-6 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground transition-colors" />
                <input 
                  className="clay-input w-full pl-14 text-sm font-medium opacity-50" 
                  placeholder="Search classes or names..." 
                  disabled
                />
              </div>
            }>
              <SearchBar />
            </Suspense>
          </div>
          
          <div className="flex items-center gap-2 lg:gap-6">
            <ThemeToggle />
            
            <div 
              className="flex items-center gap-3 lg:gap-4 pl-3 lg:pl-6 border-l h-10 lg:h-12 cursor-pointer hover:bg-muted/5 transition-colors px-4 rounded-xl"
              onClick={() => router.push('/dashboard/settings')}
            >
              <div className="text-right hidden sm:block min-w-[120px]">
                <div className="flex flex-col items-end">
                  {isLoading ? (
                    <Skeleton className="h-4 w-24 mb-1" />
                  ) : (
                    <p className="text-sm font-bold leading-none truncate max-w-[150px]">
                      {displayName}
                    </p>
                  )}
                  {isLoading ? (
                    <Skeleton className="h-3 w-16 mt-1" />
                  ) : (
                    <div className="flex items-center gap-2 text-primary/70 dark:text-white font-bold text-[9px] uppercase tracking-widest mt-1.5">
                      Acadify {activeRole && `• ${activeRole}`}
                    </div>
                  )}
                </div>
              </div>
              <Avatar className="h-10 w-10 lg:h-12 lg:w-12 clay-button border-none cursor-pointer hover:scale-105 transition-transform shrink-0">
                {profile?.photoURL ? (
                  <AvatarImage src={profile.photoURL} className="object-cover" />
                ) : user ? (
                  <AvatarImage src={`https://picsum.photos/seed/${user.uid}/100/100`} />
                ) : null}
                <AvatarFallback>
                  {isLoading ? "" : displayName.charAt(0)}
                </AvatarFallback>
              </Avatar>
            </div>
          </div>
        </header>

        <main className="p-4 lg:p-10 flex-1 max-w-[1600px] mx-auto w-full overflow-y-auto">
          {children}
        </main>
      </div>
      <Toaster />
    </div>
  );
}

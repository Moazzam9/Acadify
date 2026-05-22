
"use client";

import { useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import { 
  LayoutDashboard, 
  BookOpen, 
  Users, 
  Trophy, 
  Settings, 
  BrainCircuit, 
  LogOut,
  BarChart3
} from 'lucide-react';
import { useAuth } from '@/firebase';
import { signOut } from 'firebase/auth';

interface NavItem {
  title: string;
  href: string;
  icon: React.ReactNode;
  roles: string[];
}

const navItems: NavItem[] = [
  { title: 'Dashboard', href: '/dashboard', icon: <LayoutDashboard className="h-5 w-5" />, roles: ['ADMIN', 'TEACHER', 'STUDENT'] },
  { title: 'My Classes', href: '/dashboard/classes', icon: <BookOpen className="h-5 w-5" />, roles: ['TEACHER', 'STUDENT'] },
  { title: 'AI Lab', href: '/dashboard/ai-lab', icon: <BrainCircuit className="h-5 w-5" />, roles: ['TEACHER'] },
  { title: 'Leaderboard', href: '/dashboard/leaderboard', icon: <Trophy className="h-5 w-5" />, roles: ['STUDENT', 'TEACHER'] },
  { title: 'Analytics', href: '/dashboard/analytics', icon: <BarChart3 className="h-5 w-5" />, roles: ['ADMIN'] },
  { title: 'Settings', href: '/dashboard/settings', icon: <Settings className="h-5 w-5" />, roles: ['ADMIN', 'TEACHER', 'STUDENT'] },
];

interface SidebarNavProps {
  role?: string | null;
  onNavigate?: () => void;
  isMobile?: boolean;
}

export function SidebarNav({ role, onNavigate, isMobile }: SidebarNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const auth = useAuth();
  
  const visibleItems = useMemo(() => {
    const activeRole = role?.toUpperCase();
    if (activeRole) {
      return navItems.filter(item => item.roles.includes(activeRole));
    }
    // Universal items shown if role is not yet resolved
    return navItems.filter(item => 
      item.roles.includes('STUDENT') && 
      item.roles.includes('TEACHER') && 
      item.roles.includes('ADMIN')
    );
  }, [role]);

  const handleLogout = async () => {
    localStorage.removeItem('user_role_hint');
    await signOut(auth);
    router.push('/');
    onNavigate?.();
  };

  const handleNavigate = (href: string) => {
    router.push(href);
    onNavigate?.();
  };

  return (
    <div className={cn(
      "flex flex-col h-full bg-background p-6 space-y-10",
      !isMobile && "fixed w-72 border-r"
    )}>
      <div className="flex items-center gap-3 px-4">
        <div className="bg-transparent h-12 w-12 rounded-2xl clay-button flex items-center justify-center shrink-0">
          <img src="/logo.png" alt="Acadify Logo" className="h-8 w-8 object-contain" />
        </div>
        <div className="min-w-0">
          <span className="font-headline font-bold text-2xl block leading-none truncate">Acadify</span>
          <span className="text-[10px] font-bold text-primary uppercase tracking-[0.2em] block">Platform</span>
        </div>
      </div>

      <nav className="flex-1 space-y-3 overflow-y-auto pr-2 custom-scrollbar">
        {visibleItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <button
              key={item.href}
              onClick={() => handleNavigate(item.href)}
              className={cn(
                "w-full flex items-center justify-between px-6 py-4 rounded-2xl transition-all duration-300 group",
                isActive 
                  ? "bg-primary text-primary-foreground shadow-[6px_6px_12px_rgba(0,0,0,0.1),inset_4px_4px_8px_rgba(255,255,255,0.3)] scale-[1.02]" 
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground hover:translate-x-1"
              )}
            >
              <div className="flex items-center gap-4">
                <div className={cn(
                  "p-2 rounded-xl transition-colors",
                  isActive ? "bg-white/20" : "bg-muted group-hover:bg-primary/10"
                )}>
                  {item.icon}
                </div>
                <span className="font-bold tracking-tight text-sm lg:text-base">{item.title}</span>
              </div>
            </button>
          );
        })}
      </nav>

      <div className="pt-6 border-t shrink-0">
        <button 
          onClick={handleLogout}
          className="w-full flex items-center gap-4 px-6 py-4 rounded-2xl text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-all duration-300"
        >
          <div className="p-2 bg-muted rounded-xl transition-colors">
            <LogOut className="h-5 w-5" />
          </div>
          <span className="font-bold text-sm lg:text-base">Logout</span>
        </button>
      </div>
    </div>
  );
}

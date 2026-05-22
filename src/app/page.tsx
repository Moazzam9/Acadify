
"use client";

import { useRouter } from 'next/navigation';
import { useUser } from '@/firebase';
import { Button } from '@/components/ui/button';
import { GraduationCap, BrainCircuit, Rocket, FileText, ArrowRight } from 'lucide-react';
import Link from 'next/link';

export default function Home() {
  const router = useRouter();
  const { user } = useUser();

  const handleGetStarted = () => {
    if (user) {
      router.push('/dashboard');
    } else {
      router.push('/signup');
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="px-6 py-4 flex items-center justify-between border-b bg-background/50 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="Acadify Logo" className="h-8 w-8 object-contain" />
          <span className="text-2xl font-headline font-bold text-foreground">Acadify</span>
        </div>
        <div className="flex gap-4">
          <Button variant="ghost" asChild>
            <Link href="/login">Sign In</Link>
          </Button>
          <Button onClick={handleGetStarted} className="rounded-full px-6 bg-primary hover:bg-primary/90">
            Get Started
          </Button>
        </div>
      </header>

      <main className="flex-1">
        <section 
          className="max-w-7xl mx-auto px-6 py-24 flex flex-col lg:flex-row items-center gap-16 relative overflow-hidden rounded-[3rem] my-12"
          style={{ backgroundImage: 'url(/bp.png)', backgroundSize: 'cover', backgroundPosition: 'center' }}
        >
          {/* Readability overlay */}
          <div className="absolute inset-0 bg-background/60 backdrop-blur-[2px] z-0" />
          
          <div className="relative z-10 flex-1 space-y-8 animate-in fade-in slide-in-from-left-8 duration-1000">
            <h1 className="text-6xl md:text-7xl font-headline font-bold leading-tight">
              Learning Reimagined with <span className="text-primary bg-clip-text text-transparent bg-gradient-to-r from-primary to-secondary">AI Intelligence</span>
            </h1>
            <p className="text-xl text-muted-foreground leading-relaxed max-w-2xl">
              Acadify transforms static materials into dynamic learning paths. Generate quizzes from PDFs, get deep conceptual feedback, and master any subject through our gamified ecosystem.
            </p>
            <div className="flex flex-wrap gap-4 pt-4">
              <Button size="lg" className="h-14 px-8 text-lg rounded-full shadow-xl shadow-primary/20 bg-primary hover:bg-primary/90" onClick={handleGetStarted}>
                Create Your Account <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
              <Button size="lg" variant="outline" className="h-14 px-8 text-lg rounded-full border-primary/20 text-primary hover:bg-primary/5">
                Explore Features
              </Button>
            </div>
          </div>
          <div className="relative z-10 flex-1 grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-right-8 duration-1000">
            <div className="space-y-4 pt-12">
              <FeatureCard 
                icon={<FileText className="text-primary" />} 
                title="AI Quiz Gen" 
                desc="Turn any PDF into interactive MCQs in seconds." 
              />
              <FeatureCard 
                icon={<BrainCircuit className="text-secondary" />} 
                title="Smart Feedback" 
                desc="Deep insights into why answers were wrong." 
              />
            </div>
            <div className="space-y-4">
              <FeatureCard 
                icon={<GraduationCap className="text-primary" />} 
                title="Class Hub" 
                desc="Simple management for teachers and students." 
              />
              <FeatureCard 
                icon={<Rocket className="text-secondary" />} 
                title="XP System" 
                desc="Stay motivated with points and badges." 
              />
            </div>
          </div>
        </section>

        <section 
          className="py-24 border-y border-primary/10 relative overflow-hidden"
          style={{ backgroundImage: 'url(/bp2.png)', backgroundSize: 'cover', backgroundPosition: 'center' }}
        >
          {/* Readability overlay */}
          <div className="absolute inset-0 bg-background/80 backdrop-blur-[1px] z-0" />
          
          <div className="max-w-4xl mx-auto px-6 text-center relative z-10">
            <h2 className="text-4xl font-headline font-bold mb-6">Built for the Modern Classroom</h2>
            <p className="text-xl text-muted-foreground mb-12">Whether you're an educator looking to automate assessment or a student aiming for academic excellence, Acadify provides the tools to succeed.</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-8 bg-background rounded-3xl border border-primary/10 shadow-sm">
                <div className="text-4xl font-bold text-primary mb-2">98%</div>
                <div className="text-sm font-medium text-muted-foreground">Accuracy in AI Feedback</div>
              </div>
              <div className="p-8 bg-background rounded-3xl border border-secondary/10 shadow-sm">
                <div className="text-4xl font-bold text-secondary mb-2">10s</div>
                <div className="text-sm font-medium text-muted-foreground">Quiz Generation Time</div>
              </div>
              <div className="p-8 bg-background rounded-3xl border border-primary/10 shadow-sm">
                <div className="text-4xl font-bold text-primary mb-2">50k+</div>
                <div className="text-sm font-medium text-muted-foreground">Questions Generated</div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t py-12 px-6 bg-muted/30">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-2">
            <img src="/logo.png" alt="Acadify Logo" className="h-6 w-6 object-contain" />
            <span className="text-xl font-headline font-bold">Acadify</span>
          </div>
          <div className="text-center text-muted-foreground text-sm">
            <p>© 2025 Acadify Education. All Rights Reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({ icon, title, desc }: { icon: React.ReactNode, title: string, desc: string }) {
  return (
    <div className="bg-card p-6 rounded-3xl border border-border shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1">
      <div className="w-12 h-12 bg-muted/50 rounded-2xl flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-lg font-headline font-bold mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
    </div>
  );
}

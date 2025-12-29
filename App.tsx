
import React, { useState, useEffect, useRef } from 'react';
import { Plus, Trophy, ShieldCheck, User as UserIcon, LogOut, Loader2 } from 'lucide-react';
import { DayEntry, UserProfile } from './types';
import { verifyGymProof, getDailyMotivation, getRealTimeEnvironment, editGymImage, generateVeoVideo } from './geminiService';
import HabitCard from './components/HabitCard';
import ConnectionLine from './components/ConnectionLine';
import Onboarding from './components/Onboarding';

declare global {
  interface AIStudio {
    hasSelectedApiKey: () => Promise<boolean>;
    openSelectKey: () => Promise<void>;
  }
  interface Window {
    // Removed readonly modifier to avoid declaration conflicts with other possible augmentations
    aistudio: AIStudio;
  }
}

const App: React.FC = () => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [entries, setEntries] = useState<DayEntry[]>([]);
  const [motivation, setMotivation] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedProfile = localStorage.getItem('stride_profile');
    const savedData = localStorage.getItem('stride_habit_data');
    
    if (savedProfile) {
      setProfile(JSON.parse(savedProfile));
    }
    
    if (savedData) {
      setEntries(JSON.parse(savedData));
    } else {
      addNewDay(1);
    }
  }, []);

  useEffect(() => {
    if (entries.length > 0) {
      localStorage.setItem('stride_habit_data', JSON.stringify(entries));
      const last = entries[entries.length - 1];
      getDailyMotivation(last.dayNumber, false).then(setMotivation);
    }
  }, [entries.length]);

  const addNewDay = (num?: number) => {
    const nextDayNum = num || entries.length + 1;
    const lastEntry = entries[entries.length - 1];
    
    let nextDate = new Date();
    if (lastEntry) {
      nextDate = new Date(lastEntry.date);
      nextDate.setDate(nextDate.getDate() + 1);
    }

    const newDay: DayEntry = {
      id: crypto.randomUUID(),
      dayNumber: nextDayNum,
      date: nextDate.toISOString(),
      isGymVerified: false,
      isPersonVerified: false,
      isComplete: false
    };

    setEntries(prev => [...prev, newDay]);
    setTimeout(() => scrollRef.current?.scrollTo({ left: scrollRef.current.scrollWidth, behavior: 'smooth' }), 100);
  };

  const handleOnboarding = (data: UserProfile) => {
    setProfile(data);
    localStorage.setItem('stride_profile', JSON.stringify(data));
  };

  const handleUpload = async (dayId: string, base64: string) => {
    if (!profile) return;
    setIsLoading(true);
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject);
      });
      const envData = await getRealTimeEnvironment(position.coords.latitude, position.coords.longitude);
      
      const previousImages = entries.filter(e => e.imageUrl).map(e => e.imageUrl!);
      const { isGym, isPersonMatched, isDuplicate, message } = await verifyGymProof(base64, profile.profileImage, previousImages);

      if (isDuplicate) {
        alert("INTEGRITY VIOLATION: Duplicate image detected.");
        return;
      }

      setEntries(prev => prev.map(entry => {
        if (entry.id === dayId) {
          return {
            ...entry,
            imageUrl: base64,
            isGymVerified: isGym,
            isPersonVerified: isPersonMatched,
            verificationMessage: message,
            location: {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              ...envData
            },
            isComplete: isGym && isPersonMatched
          };
        }
        return entry;
      }));

      if (!isGym || !isPersonMatched) {
        alert(`Verification Failed: ${message}. Re-upload correct proof.`);
      }
    } catch (err) {
      console.error(err);
      alert("Sensor failure. Check connectivity.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleEditImage = async (dayId: string, prompt: string) => {
    const entry = entries.find(e => e.id === dayId);
    if (!entry?.imageUrl) return;
    setIsLoading(true);
    try {
      const edited = await editGymImage(entry.imageUrl, prompt);
      setEntries(prev => prev.map(e => e.id === dayId ? { ...e, imageUrl: edited } : e));
    } catch (err) {
      alert("Refinement failed.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnimate = async (dayId: string) => {
    const hasKey = await window.aistudio.hasSelectedApiKey();
    if (!hasKey) {
      await window.aistudio.openSelectKey();
    }
    setEntries(prev => prev.map(e => e.id === dayId ? { ...e, isGeneratingVideo: true } : e));
    try {
      const entry = entries.find(e => e.id === dayId);
      if (!entry?.imageUrl) return;
      const video = await generateVeoVideo(entry.imageUrl);
      setEntries(prev => prev.map(e => e.id === dayId ? { ...e, videoUrl: video, isGeneratingVideo: false } : e));
    } catch (err) {
      setEntries(prev => prev.map(e => e.id === dayId ? { ...e, isGeneratingVideo: false } : e));
    }
  };

  if (!profile) return <Onboarding onComplete={handleOnboarding} />;

  const currentStreak = entries.filter(e => e.isComplete).length;
  const lastIsComplete = entries.length > 0 && entries[entries.length - 1].isComplete;

  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 md:p-8 flex flex-col overflow-hidden selection:bg-emerald-500/30">
      {/* Dynamic Background */}
      <div className="fixed top-0 left-0 w-full h-full -z-10 pointer-events-none opacity-20">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-emerald-500 blur-[200px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-500 blur-[200px] rounded-full" />
      </div>

      <header className="flex flex-col lg:flex-row lg:items-center justify-between mb-12 gap-6 relative z-10">
        <div className="flex items-center gap-5">
          <div className="bg-gradient-to-br from-emerald-400 to-cyan-500 p-4 rounded-3xl shadow-2xl shadow-emerald-500/20 rotate-3 transition-transform hover:rotate-0">
            <ShieldCheck className="w-10 h-10 text-black" />
          </div>
          <div>
            <h1 className="text-5xl font-black tracking-tighter uppercase italic bg-clip-text text-transparent bg-gradient-to-r from-white via-zinc-400 to-zinc-600 leading-none">STRIDE</h1>
            <p className="text-zinc-500 text-[10px] font-bold uppercase tracking-[0.4em] mt-1">High-Performance Neural Tracker</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="bg-zinc-900/40 backdrop-blur-3xl border border-white/5 p-4 rounded-[2rem] flex items-center gap-4 shadow-xl">
             <img src={profile.profileImage} className="w-12 h-12 rounded-2xl object-cover border border-white/10" alt="Identity" />
             <div className="pr-4">
               <p className="text-[10px] text-zinc-500 uppercase font-black">Agent Identity</p>
               <p className="text-sm font-bold truncate max-w-[120px]">{profile.name}</p>
             </div>
          </div>

          <div className="bg-zinc-900/40 backdrop-blur-3xl border border-white/5 p-4 rounded-[2rem] flex items-center gap-4 shadow-xl">
            <div className="bg-orange-500/20 p-2 rounded-xl">
              <Trophy className="w-6 h-6 text-orange-500" />
            </div>
            <div>
              <p className="text-[10px] text-zinc-500 uppercase font-black">Active Phase</p>
              <p className="text-2xl font-black tabular-nums">{currentStreak}</p>
            </div>
          </div>
          
          <button 
            onClick={() => addNewDay()}
            disabled={!lastIsComplete || isLoading}
            className={`px-10 py-5 rounded-[2.5rem] flex items-center gap-3 font-black transition-all group ${
              !lastIsComplete || isLoading
                ? 'bg-zinc-800 text-zinc-600 cursor-not-allowed opacity-40' 
                : 'bg-white text-black hover:scale-105 active:scale-95 shadow-2xl shadow-emerald-500/10'
            }`}
          >
            <Plus className={`w-6 h-6 transition-transform group-hover:rotate-90`} />
            <span className="uppercase tracking-tighter text-lg">Initialize Cycle</span>
          </button>
        </div>
      </header>

      {motivation && (
        <div className="mb-10 bg-white/5 border border-white/10 p-6 rounded-[2.5rem] flex items-center gap-6 backdrop-blur-3xl animate-in fade-in slide-in-from-top-10 duration-1000 relative z-10">
          <div className="w-1 h-14 bg-gradient-to-b from-emerald-400 via-cyan-400 to-blue-500 rounded-full shadow-[0_0_20px_rgba(16,185,129,0.5)]" />
          <p className="italic text-zinc-100 font-bold text-xl leading-tight tracking-tight">"{motivation}"</p>
        </div>
      )}

      <main 
        ref={scrollRef}
        className="flex-1 flex items-center overflow-x-auto gap-0 pb-20 px-12 relative no-scrollbar snap-x scroll-smooth z-10"
      >
        {entries.map((entry, index) => (
          <React.Fragment key={entry.id}>
            <div className="snap-center">
                <HabitCard 
                    entry={entry} 
                    onUpload={(base64) => handleUpload(entry.id, base64)}
                    onEdit={(prompt) => handleEditImage(entry.id, prompt)}
                    onAnimate={() => handleAnimate(entry.id)}
                    isProcessing={isLoading && index === entries.length - 1}
                />
            </div>
            {index < entries.length - 1 && (
              <ConnectionLine 
                isBroken={!entries[index].isComplete} 
              />
            )}
          </React.Fragment>
        ))}
      </main>

      <footer className="mt-auto pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between text-zinc-600 text-[10px] font-black tracking-[0.3em] uppercase gap-4 relative z-10">
        <p>STRIDE VERIFIED INFRASTRUCTURE • V2.4 NEURAL ENGINE</p>
        <div className="flex gap-10 items-center">
            <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 bg-emerald-500 rounded-full shadow-[0_0_12px_rgba(16,185,129,0.8)]"></div>
                <span className="text-zinc-400">Identity Valid</span>
            </div>
            <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 bg-zinc-800 rounded-full"></div>
                <span>Sync Idle</span>
            </div>
        </div>
      </footer>
    </div>
  );
};

export default App;

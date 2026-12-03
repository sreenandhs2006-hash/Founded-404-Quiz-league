import { useEffect, useState } from 'react';
import { collection, query, where, getDocs, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Play, CheckCircle, Search } from 'lucide-react';

interface Quiz {
  id: string;
  date: string;
  title: string;
  isActive: boolean;
}

export function HomePage() {
  const { user, userData, loading: authLoading } = useAuth();
  const [activeQuizzes, setActiveQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completedQuizIds, setCompletedQuizIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    async function loadTodayQuiz() {
      try {
        const q = query(
          collection(db, 'quizzes'),
          orderBy('date', 'desc'),
          limit(5)
        );
        const snapshot = await getDocs(q);
        const data = snapshot.docs.map(doc => {
          const d = doc.data();
          return {
            id: doc.id,
            ...d,
            isActive: d.isActive !== false
          };
        }).filter(item => item.isActive) as Quiz[];
        setActiveQuizzes(data);
      } catch (err: any) {
        console.error("Failed to load quizzes:", err);
        if (err?.message?.includes("Quota exceeded")) {
           setError("Database quota exceeded. Please try again tomorrow.");
        } else {
           setError("Failed to load databanks. Please try again later.");
        }
      } finally {
        setLoading(false);
      }
    }
    loadTodayQuiz();
  }, []);

  useEffect(() => {
    if (userData?.completedQuizzes) {
      setCompletedQuizIds(new Set(userData.completedQuizzes));
    }
  }, [userData]);

  return (
    <div className="flex-1 flex gap-6 overflow-hidden">
      <div className="flex-1 flex flex-col text-center justify-center items-center py-12 px-6 relative">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(245,158,11,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(245,158,11,0.05)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none opacity-20 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />

        <div className="bg-amber-500/10 text-amber-500 text-xs font-bold uppercase tracking-[0.2em] py-1.5 px-4 rounded-full mb-8 border border-amber-500/20 z-10 relative">
          June 08 - July 05
        </div>
        
        <div className="mb-6 z-10 relative flex justify-center w-full">
          <h1 className="text-5xl sm:text-7xl font-black uppercase tracking-tighter leading-[0.85] italic flex flex-col items-center group cursor-default">
            <span className="bg-gradient-to-br from-zinc-100 to-zinc-500 bg-clip-text text-transparent group-hover:scale-105 transition-transform duration-500">FOUNDED <span className="text-amber-500">404</span></span>
            <span className="text-sm tracking-[0.5em] text-zinc-500 mt-4 font-mono font-bold bg-zinc-900/80 px-4 py-1 rounded backdrop-blur border border-zinc-800">LEAGUE</span>
          </h1>
        </div>
        
        <p className="text-lg text-zinc-400 mb-12 max-w-lg mx-auto z-10 relative">
          A monthly long quiz league. Answer 20 questions daily. Earn your spot on the leaderboard.
        </p>

        {authLoading || loading ? (
          <div className="text-zinc-600 font-mono text-sm tracking-widest uppercase z-10 relative animate-pulse">Initializing...</div>
        ) : error ? (
          <div className="bg-red-500/10 border border-red-500/20 p-6 rounded-xl w-full max-w-md text-center z-10 relative">
            <div className="text-red-400 font-mono text-sm mb-2">{error}</div>
            <button onClick={() => window.location.reload()} className="text-[10px] uppercase tracking-widest text-zinc-400 hover:text-zinc-300 transition-colors mt-2">
              Reload Page
            </button>
          </div>
        ) : activeQuizzes.length > 0 ? (
          <div className="w-full max-w-md space-y-4 text-left z-10 relative">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2 mb-4">
              <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-widest">Active Quizzes</h2>
            </div>
            
            <div className="relative mb-4">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Search quizzes by title or date..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg py-2 pl-10 pr-4 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/50 transition-all backdrop-blur"
              />
            </div>

            {activeQuizzes.filter(quiz => 
              quiz.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
              quiz.date.toLowerCase().includes(searchQuery.toLowerCase())
            ).length === 0 ? (
              <div className="text-zinc-500 text-sm text-center py-4 bg-zinc-900/50 rounded-xl border border-zinc-800">
                No quizzes found matching your search.
              </div>
            ) : (
              activeQuizzes.filter(quiz => 
                quiz.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                quiz.date.toLowerCase().includes(searchQuery.toLowerCase())
              ).map(quiz => {
                const isCompleted = completedQuizIds.has(quiz.id);
                return (
                  <div key={quiz.id} className={`p-5 rounded-xl border flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors ${isCompleted ? 'bg-zinc-950 border-zinc-800/50 opacity-80' : 'bg-zinc-900 border-zinc-700 hover:border-amber-500/50'}`}>
                    <div className="text-left w-full sm:w-auto">
                      <div className="flex items-center gap-2 mb-1">
                        <div className="text-[10px] font-mono text-zinc-500 tracking-widest uppercase">{quiz.date}</div>
                        {isCompleted && <span className="text-[9px] uppercase font-bold tracking-widest text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">Attempted</span>}
                      </div>
                      <div className="text-lg font-bold text-zinc-100">{quiz.title}</div>
                    </div>
                    {user ? (
                      isCompleted ? (
                        <Link to={`/quiz/${quiz.id}`} className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 px-4 py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 transition-colors shrink-0 w-full sm:w-auto">
                          <CheckCircle className="w-4 h-4" /> Review
                        </Link>
                      ) : (
                        <Link to={`/quiz/${quiz.id}`} className="bg-amber-500 hover:bg-amber-400 text-zinc-950 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 transition-colors shrink-0 w-full sm:w-auto shadow-[0_0_15px_rgba(245,158,11,0.2)] hover:shadow-[0_0_25px_rgba(245,158,11,0.4)]">
                          <Play className="w-4 h-4 fill-current pt-0.5" /> Play Now
                        </Link>
                      )
                    ) : (
                      <div className="text-[10px] text-zinc-500 tracking-widest font-bold uppercase border border-zinc-800 bg-zinc-900/50 px-4 py-2 rounded-lg text-center w-full sm:w-auto">
                        Login to play
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="bg-zinc-900 p-8 rounded-xl border border-zinc-800 w-full max-w-md z-10 relative">
            <div className="text-xl font-bold text-zinc-600 uppercase tracking-widest mb-2 italic">No Active Quiz</div>
            <p className="text-zinc-500 text-sm">Check back later for the next round of questions.</p>
          </div>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { collection, query, orderBy, limit, getDocs, updateDoc, doc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Trophy, Medal, Loader2 } from 'lucide-react';

interface Player {
  id: string;
  displayName: string;
  cumulativeScore: number;
  cumulativeTime?: number;
  avatarUrl: string;
}

export function LeaderboardPage() {
  const { isAdmin } = useAuth();
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchLeaderboard() {
      try {
        const q = query(collection(db, 'users'), orderBy('cumulativeScore', 'desc'), limit(10));
        const snapshot = await getDocs(q);
        let data = snapshot.docs.map(d => ({
          id: d.id,
          ...d.data()
        })) as Player[];

        // Sort in memory to handle ties by time
        data.sort((a, b) => {
          if (b.cumulativeScore !== a.cumulativeScore) {
            return b.cumulativeScore - a.cumulativeScore;
          }
          const timeA = a.cumulativeTime || Infinity;
          const timeB = b.cumulativeTime || Infinity;
          return timeA - timeB;
        });
        
        setPlayers(data);
      } catch (err: any) {
        console.error("Failed to load leaderboard:", err);
        if (err?.message?.includes("Quota exceeded")) {
           setError("Database quota exceeded. Please try again tomorrow.");
        } else {
           setError("Failed to load leaderboard. Please try again later.");
        }
      } finally {
        setLoading(false);
      }
    }
    fetchLeaderboard();
  }, []);

  return (
    <div className="w-full h-full flex flex-col overflow-hidden px-2 pt-2">
      <div className="flex-1 bg-zinc-900 border border-zinc-800 rounded-xl flex flex-col overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-zinc-800 flex justify-between items-center bg-zinc-900/80 sticky top-0 shrink-0">
          <div className="flex items-center gap-3">
            <Trophy className="w-6 h-6 text-amber-500" />
            <h2 className="text-lg font-bold tracking-wide uppercase italic">Global Leaderboard</h2>
          </div>
          <div className="flex gap-2">
            <button className="px-4 py-1.5 bg-zinc-800 text-amber-500 text-[10px] font-bold rounded-lg tracking-widest uppercase border border-zinc-700">Cumulative</button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse whitespace-nowrap">
            <thead className="bg-zinc-900/90 backdrop-blur sticky top-0 z-10">
              <tr className="text-[10px] uppercase font-bold text-zinc-500 tracking-widest border-b border-zinc-800">
                <th className="py-4 px-4 sm:px-6 w-16 text-center">Pos</th>
                <th className="py-4 px-4 sm:px-6">Competitor</th>
                <th className="py-4 px-4 sm:px-6 text-right">Time</th>
                <th className="py-4 px-4 sm:px-6 text-right">Points</th>
              </tr>
            </thead>
            
            {loading ? (
              <tbody>
                <tr><td colSpan={4} className="p-8 text-center text-zinc-500 font-mono text-sm">LOADING LEADERBOARD...</td></tr>
              </tbody>
            ) : error ? (
              <tbody>
                <tr><td colSpan={4} className="p-8 text-center text-red-500 font-mono text-sm">{error}</td></tr>
              </tbody>
            ) : players.length === 0 ? (
              <tbody>
                <tr><td colSpan={4} className="p-8 text-center text-zinc-500">No players discovered yet.</td></tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-zinc-800/50">
                {players.map((player, idx) => {
                  const t = player.cumulativeTime || 0;
                  return (
                    <tr key={player.id} className={`${idx === 0 ? 'bg-amber-500/5' : 'hover:bg-zinc-800/30'} transition-colors`}>
                      <td className={`py-4 px-4 sm:px-6 text-center font-mono font-bold ${idx === 0 ? 'text-amber-500' : idx === 1 ? 'text-zinc-300' : idx === 2 ? 'text-amber-700' : 'text-zinc-500'}`}>
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      
                      <td className="py-4 px-4 sm:px-6 flex items-center gap-3 min-w-[200px] overflow-hidden">
                        {player.avatarUrl ? (
                           <img src={player.avatarUrl} alt={player.displayName} className="w-8 h-8 rounded bg-zinc-800 border border-zinc-700 shrink-0" />
                        ) : (
                           <div className="w-8 h-8 rounded bg-zinc-800 border border-zinc-700 flex items-center justify-center text-zinc-400 font-bold text-xs uppercase shrink-0">
                             {player.displayName?.charAt(0) || '?'}
                           </div>
                        )}
                        <span className={`font-medium truncate ${idx === 0 ? 'text-amber-500' : 'text-zinc-200'}`}>
                          {player.displayName}
                        </span>
                      </td>
                      
                      <td className="py-4 px-4 sm:px-6 text-right font-mono text-zinc-500 text-xs">
                        {t > 0 ? `${Math.floor(t / 60)}m ${t % 60}s` : '--'}
                      </td>

                      <td className={`py-4 px-4 sm:px-6 text-right font-mono ${idx === 0 ? 'text-amber-500 font-bold' : 'text-zinc-300'}`}>
                        {player.cumulativeScore.toLocaleString()}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            )}
          </table>
        </div>
        
        <div className="p-4 border-t border-zinc-800 flex justify-between text-[10px] text-zinc-500 font-mono shrink-0">
          <span>MAX SCORE INCREASES DAILY</span>
          <span>TIES RESOLVED BY LOWEST CUMULATIVE TIME</span>
        </div>
      </div>
    </div>
  );
}

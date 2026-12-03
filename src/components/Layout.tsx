import { Outlet, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { loginWithGoogle, logout, db } from '../lib/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import { Trophy, Home, Settings, LogIn, LogOut, CheckCircle } from 'lucide-react';
import { useState, useEffect } from 'react';

function ProfileSetupModal({ user, userData }: { user: any, userData: any }) {
  const [name, setName] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
     if (userData?.displayName) {
        setName(userData.displayName);
     }
  }, [userData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return alert("Display name is required.");
    
    setIsUpdating(true);
    try {
       await updateDoc(doc(db, 'users', user.uid), {
         displayName: name.trim(),
         profileSetupCompleted: true
       });
    } catch (err) {
       console.error(err);
       alert("Error setting up profile.");
    }
    setIsUpdating(false);
  };

  if (!userData) return null;
  if (userData.profileSetupCompleted || userData.mobile) return null; // Profile is setup

  return (
    <div className="fixed inset-0 z-[100] bg-zinc-950/90 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 max-w-md w-full shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-amber-500"></div>
        <h2 className="text-2xl font-black uppercase italic mb-2">Competitor Setup</h2>
        <p className="text-sm text-zinc-400 mb-8">Before entering the league, please confirm your registration details.</p>
        
        <form onSubmit={handleSubmit} className="space-y-4 text-left">
          <div>
            <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Display Name (Public)</label>
            <input 
              type="text" 
              value={name} 
              onChange={e => setName(e.target.value)} 
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-100 focus:border-amber-500 outline-none transition-all" 
              required 
            />
          </div>
          <button 
            type="submit" 
            disabled={isUpdating}
            className="w-full bg-amber-500 text-zinc-950 py-3 mt-4 rounded-lg font-bold uppercase tracking-widest text-xs hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
          >
            {isUpdating ? 'Saving...' : <><CheckCircle className="w-4 h-4" /> Enter League</>}
          </button>
        </form>
      </div>
    </div>
  );
}

export function Layout() {
  const { user, userData, isAdmin, loading } = useAuth();

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans overflow-x-hidden">
      <header className="sticky top-0 z-50 h-16 border-b border-zinc-800 px-4 sm:px-8 flex items-center justify-between bg-zinc-900/50 backdrop-blur">
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-4 group">
            <div className="w-10 h-10 bg-amber-500 rounded flex items-center justify-center font-bold text-zinc-950 group-hover:bg-amber-400 transition-colors">
              404
            </div>
            <div className="hidden sm:block">
              <h1 className="text-xl font-bold tracking-tight uppercase italic group-hover:text-amber-500 transition-colors">Founded 404</h1>
              <p className="text-[10px] text-zinc-500 tracking-[0.2em] uppercase font-semibold">Monthly Quiz League</p>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-4 sm:gap-6">
          <nav className="flex items-center gap-4 sm:gap-6 font-medium text-sm">
            <Link to="/" className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors uppercase tracking-widest text-xs font-bold" title="Dashboard">
              <Home className="w-5 h-5 sm:w-4 sm:h-4" /> <span className="hidden sm:block">Dashboard</span>
            </Link>
            <Link to="/leaderboard" className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors uppercase tracking-widest text-xs font-bold" title="Leaderboard">
              <Trophy className="w-5 h-5 sm:w-4 sm:h-4" /> <span className="hidden sm:block">Leaderboard</span>
            </Link>
            {isAdmin && (
              <Link to="/admin" className="flex items-center gap-2 text-zinc-400 hover:text-white transition-colors uppercase tracking-widest text-xs font-bold" title="Admin">
                <Settings className="w-5 h-5 sm:w-4 sm:h-4" /> <span className="hidden sm:block">Admin</span>
              </Link>
            )}
          </nav>

          <div className="h-8 w-px bg-zinc-800 hidden sm:block"></div>

          <div className="flex items-center gap-4">
            {!loading && (
              user ? (
                <div className="flex items-center gap-3">
                  <div className="text-right hidden sm:block text-xs">
                    <p className="font-medium text-zinc-300">{user.displayName}</p>
                    {isAdmin && <p className="text-[10px] text-amber-500 font-bold uppercase tracking-widest">Admin</p>}
                  </div>
                  <Link to="/profile" title="Profile" className="w-10 h-10 flex items-center justify-center rounded-full bg-zinc-800 hover:border-amber-500 hover:text-amber-500 hover:bg-amber-500/10 text-zinc-400 transition-colors border border-zinc-700">
                    <LogOut className="w-4 h-4 hidden" />
                    {user.photoURL ? <img src={user.photoURL} alt="Avatar" className="w-full h-full rounded-full object-cover" /> : <div className="font-bold text-xs">{user.displayName?.charAt(0)}</div>}
                  </Link>
                </div>
              ) : (
                <button 
                  onClick={loginWithGoogle}
                  className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 px-4 py-1.5 rounded-lg text-xs font-bold transition-colors tracking-widest uppercase"
                >
                  <LogIn className="w-4 h-4" />
                  Login
                </button>
              )
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 flex flex-col">
        <Outlet />
      </main>
      
      {!loading && user && userData && <ProfileSetupModal user={user} userData={userData} />}
      
      <footer className="h-12 bg-zinc-900 border-t border-zinc-800 px-4 sm:px-8 flex items-center justify-between text-[10px] text-zinc-500 font-mono uppercase tracking-widest mt-auto shrink-0">
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline">QUIZOLOGY &copy; {new Date().getFullYear()}</span>
        </div>
        <div>
          A QUIZOLOGY INITIATIVE
        </div>
      </footer>
    </div>
  );
}

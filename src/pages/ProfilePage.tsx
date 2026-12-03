import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { User as UserIcon, LogOut, CheckCircle, Medal } from 'lucide-react';
import { logout } from '../lib/firebase';

export function ProfilePage() {
  const { user, userData } = useAuth();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (userData) {
      setName(userData.displayName || '');
      setMobile(userData.mobile || '');
    }
  }, [userData]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const mobileClean = mobile.replace(/\\s/g, '');
    if (!/^(?:\\+91|91)?[6-9]\\d{9}$/.test(mobileClean)) {
       return alert("Please enter a valid Indian mobile number starting with +91");
    }
    setIsUpdating(true);
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: name,
        mobile: mobile,
      });
      alert('Profile updated successfully!');
    } catch (err) {
      console.error(err);
      alert('Failed to update profile.');
    }
    setIsUpdating(false);
  };

  if (!user || !userData) {
    return <div className="p-8 text-center text-zinc-500 font-mono text-sm tracking-widest uppercase">Please login to view profile.</div>;
  }

  return (
    <div className="flex-1 w-full max-w-2xl mx-auto py-8">
      <div className="flex items-center gap-4 mb-8 pb-6 border-b border-zinc-800">
        {userData.avatarUrl ? (
          <img src={userData.avatarUrl} alt="Avatar" className="w-16 h-16 rounded-lg bg-zinc-900 border border-zinc-800" />
        ) : (
          <div className="w-16 h-16 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center">
            <UserIcon className="w-8 h-8 text-zinc-600" />
          </div>
        )}
        <div>
          <h1 className="text-3xl font-black text-zinc-100 uppercase tracking-tight">{userData.displayName}</h1>
          <p className="text-zinc-500 text-[10px] font-mono tracking-widest uppercase">Competitor Profile</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 mb-8">
        <div className="bg-amber-500/10 border border-amber-500/20 p-6 rounded-xl">
          <p className="text-amber-500/70 text-[10px] uppercase font-mono tracking-widest mb-2 flex items-center gap-2"><Medal className="w-3 h-3 text-amber-500" /> Total Points</p>
          <p className="text-4xl font-black text-amber-500">{userData.cumulativeScore?.toLocaleString() || 0} <span className="text-sm font-medium">PTS</span></p>
        </div>
      </div>

      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 mb-8">
        <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-6">Profile Settings</h2>
        <form onSubmit={handleUpdate} className="space-y-4 text-left">
          <div>
            <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Display Name</label>
            <input 
              type="text" 
              value={name} 
              onChange={e => setName(e.target.value)} 
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 outline-none transition-all" 
              required 
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Mobile Number</label>
            <input 
              type="tel" 
              value={mobile} 
              onChange={e => setMobile(e.target.value)} 
              placeholder="e.g. +1 234 567 890" 
              className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 outline-none transition-all font-mono text-sm" 
              required 
            />
          </div>
          
          <button 
            type="submit" 
            disabled={isUpdating}
            className="w-full bg-amber-500 text-zinc-950 py-3 rounded-lg font-bold uppercase tracking-widest text-xs hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
          >
            {isUpdating ? 'Saving...' : <><CheckCircle className="w-4 h-4" /> Save Profile</>}
          </button>
        </form>
      </div>

      <button onClick={logout} className="w-full flex items-center justify-center gap-2 text-zinc-500 tracking-widest font-bold uppercase bg-zinc-900 border border-zinc-800 hover:border-red-500 hover:bg-red-500/10 hover:text-red-500 py-4 rounded-xl transition-colors text-xs">
        <LogOut className="w-4 h-4" /> Sign Out
      </button>
    </div>
  );
}

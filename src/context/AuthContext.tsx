import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  userData: any | null;
  isAdmin: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  userData: null,
  isAdmin: false,
  loading: true,
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<any | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubUserDoc: () => void;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const adminDoc = await getDoc(doc(db, 'admins', currentUser.uid));
          const adminEmails = ['sreenandh.s2006@gmail.com', 'sharonvarghese175@gmail.com', 'adithyadasu47@gmail.com', 'ksayanth44@gmail.com', 'quizsaga112@gmail.com'];
          const userEmail = currentUser.email?.toLowerCase() || '';
          const isUserAdmin = adminDoc.exists() || adminEmails.includes(userEmail);
          setIsAdmin(isUserAdmin);
          
          if (isUserAdmin && !adminDoc.exists()) {
             await setDoc(doc(db, 'admins', currentUser.uid), {
                email: userEmail,
                addedAt: serverTimestamp()
             }).catch(e => console.error(e));
          }
          
          unsubUserDoc = onSnapshot(doc(db, 'users', currentUser.uid), async (docSnap) => {
             if (docSnap.exists()) {
               setUserData(docSnap.data());
             } else {
               // Initialize user doc
               try {
                 await setDoc(doc(db, 'users', currentUser.uid), {
                   email: userEmail,
                   displayName: currentUser.displayName || 'Competitor',
                   avatarUrl: currentUser.photoURL || '',
                   role: 'player',
                   cumulativeScore: 0,
                   cumulativeTime: 0,
                   createdAt: serverTimestamp(),
                   profileSetupCompleted: false
                 });
               } catch (err) {
                 console.error("Error creating user profile", err);
               }
             }
          });
        } catch (e) {
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
        setUserData(null);
        if (unsubUserDoc) unsubUserDoc();
      }
      setLoading(false);
    });

    return () => {
      unsubscribe();
      if (unsubUserDoc) unsubUserDoc();
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, userData, isAdmin, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

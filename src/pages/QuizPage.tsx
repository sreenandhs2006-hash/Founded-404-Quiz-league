import { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { collection, query, orderBy, getDocs, addDoc, serverTimestamp, doc, getDoc, updateDoc, increment, runTransaction, where, setDoc, arrayUnion } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Timer, CheckCircle, XCircle, ArrowRight, Trophy } from 'lucide-react';
import confetti from 'canvas-confetti';

interface Question {
  id: string;
  text: string;
  imageUrl?: string;
  correctAnswers: string[];
  points: number;
  letterPattern?: string;
}

export function QuizPage() {
  const { quizId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60); // 1 minute per question
  
  const [userAnswers, setUserAnswers] = useState<Record<string, string>>({});
  const [currentInput, setCurrentInput] = useState('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [quizFinished, setQuizFinished] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [finalRank, setFinalRank] = useState<number | string>('-');
  const [timeTaken, setTimeTaken] = useState(0);
  const [quizSlidesLink, setQuizSlidesLink] = useState('');
  
  const startTimeRef = useRef(Date.now());
  
  const currentQ = questions[currentIndex];
  
  const inputRef = useRef<HTMLInputElement>(null);

  const boxesTemplate = useMemo(() => {
    if (!currentQ?.letterPattern) return null;
    const lengths = currentQ.letterPattern.split(/[,\s]+/).map(s => parseInt(s, 10)).filter(n => !isNaN(n));
    if (lengths.length === 0) return null;
    return lengths;
  }, [currentQ]);
  
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Confetti effect
  useEffect(() => {
    if (quizFinished && finalScore > 0 && !isSubmitting && !loading) {
      const duration = 2.5 * 1000;
      const animationEnd = Date.now() + duration;
      const defaults = { startVelocity: 30, spread: 360, ticks: 60, zIndex: 50 };

      const interval: any = setInterval(function() {
        const timeLeft = animationEnd - Date.now();

        if (timeLeft <= 0) {
          return clearInterval(interval);
        }

        const particleCount = 50 * (timeLeft / duration);
        confetti({
          ...defaults, particleCount,
          origin: { x: Math.random() * 0.5 + 0.25, y: Math.random() * 0.5 + 0.2 },
          colors: ['#f59e0b', '#fbbf24', '#fcd34d']
        });
      }, 250);
      
      return () => clearInterval(interval);
    }
  }, [quizFinished, finalScore, isSubmitting, loading]);

  // Load questions
  useEffect(() => {
    if (!quizId || !user) return;
    async function init() {
      try {
        // Fetch quiz metadata
        const quizDoc = await getDoc(doc(db, 'quizzes', quizId as string));
        if (quizDoc.exists()) {
          setQuizSlidesLink(quizDoc.data().slidesLink || '');
        }

        // Check submission first
        const subQ = query(collection(db, 'quizzes', quizId as string, 'submissions'), where("userId", "==", user.uid));
        const subSnap = await getDocs(subQ);
        const existingSub = subSnap.docs[0];
        
        const q = query(collection(db, 'quizzes', quizId as string, 'questions'), orderBy('order', 'asc'));
        const snapshot = await getDocs(q);
        const qData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Question[];
        setQuestions(qData);
        
        if (existingSub) {
           const subData = existingSub.data();
           setUserAnswers(subData.answers || {});
           setFinalScore(subData.score || 0);
           setTimeTaken(subData.timeTaken || 0);
           setQuizFinished(true);
        }
        
        setLoading(false);
      } catch (err: any) {
        console.error("Failed to load questions:", err);
        setErrorMsg(err.message || String(err));
        setLoading(false);
      }
    }
    init();
  }, [quizId, user]);

  // Timer logic
  useEffect(() => {
    if (loading || quizFinished || questions.length === 0) return;
    
    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          handleNextQuestion(); // Time's up
          return 60; // Reset for next
        }
        return prev - 1;
      });
    }, 1000);
    
    return () => clearInterval(timer);
  }, [currentIndex, loading, quizFinished, questions]);

  const handleNextQuestion = () => {
    // Save current input
    const currentQ = questions[currentIndex];
    if (!currentQ || isSubmitting) return;

    setUserAnswers(prev => ({
      ...prev,
      [currentQ.id]: currentInput.trim()
    }));
    
    setCurrentInput('');
    setTimeLeft(60);
    
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => Math.min(prev + 1, questions.length - 1));
    } else {
      finishQuiz();
    }
  };

  const finishQuiz = async () => {
    if (!user || !quizId) return;
    setQuizFinished(true);
    setIsSubmitting(true);
    
    try {
      // Calculate final score
      let score = 0;
      const finalAnswersRaw = { ...userAnswers, [questions[currentIndex].id]: currentInput.trim() };
      
      setUserAnswers(finalAnswersRaw);

      questions.forEach(q => {
        const uAnsRaw = (finalAnswersRaw[q.id] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const isMatch = q.correctAnswers.some(ca => ca.toLowerCase().replace(/[^a-z0-9]/g, '') === uAnsRaw);
        if (isMatch) {
          score += (q.points || 10);
        }
      });
      
      const sessionTimeTaken = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setFinalScore(score);
      setTimeTaken(sessionTimeTaken);

      // Check if user already submitted
      const subQ = query(collection(db, 'quizzes', quizId, 'submissions'), where("userId", "==", user.uid));
      const subSnap = await getDocs(subQ);
      if (!subSnap.empty) {
        setIsSubmitting(false);
        return;
      }

      // Add submission
      await addDoc(collection(db, 'quizzes', quizId, 'submissions'), {
        userId: user.uid,
        quizId,
        score,
        timeTaken: sessionTimeTaken,
        answers: finalAnswersRaw,
        createdAt: serverTimestamp()
      });

      // Update user cumulative score & fetch rank
      const userRef = doc(db, 'users', user.uid);
      const userDoc = await getDoc(userRef);
      if (userDoc.exists()) {
        await updateDoc(userRef, { 
          cumulativeScore: increment(score), 
          cumulativeTime: increment(sessionTimeTaken),
          completedQuizzes: arrayUnion(quizId)
        });
      } else {
        await setDoc(userRef, { 
          email: user.email || '',
          role: 'player',
          createdAt: serverTimestamp(),
          cumulativeScore: score, 
          cumulativeTime: sessionTimeTaken,
          displayName: user.displayName || 'Competitor',
          profileSetupCompleted: true,
          completedQuizzes: [quizId]
        });
      }
      
      // Calculate Rank removed to save quota
      setFinalRank('-');
      
      setIsSubmitting(false);
    } catch (err) {
      console.error(err);
      alert("Error submitting quiz.");
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return <div className="p-8 text-center text-zinc-500 font-mono text-sm tracking-widest uppercase">Please login to access the databanks.</div>;
  }

  if (loading) {
    return <div className="p-8 text-center text-zinc-500 font-mono text-sm tracking-widest uppercase">Loading databanks...</div>;
  }
  
  if (errorMsg) {
    if (errorMsg.includes("Quota exceeded")) {
      return (
        <div className="p-8 text-center text-red-500 font-mono text-sm tracking-widest uppercase">
          <div className="bg-red-500/10 border border-red-500/20 p-6 rounded-xl w-full max-w-md mx-auto">
            Database quota exceeded. Please try again tomorrow.
            <div className="mt-4"><button onClick={() => window.location.reload()} className="underline text-[10px] text-zinc-400">Reload Page</button></div>
          </div>
        </div>
      );
    }
    return <div className="p-8 text-center text-red-500 font-mono text-sm tracking-widest uppercase">Error: {errorMsg}</div>;
  }

  if (questions.length === 0) {
    return <div className="p-8 text-center text-zinc-500 font-mono text-sm tracking-widest uppercase">No questions found in this databank.</div>;
  }

  if (quizFinished) {
    return (
      <div className="max-w-3xl mx-auto w-full py-8">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 mb-8 text-center shadow-lg relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-amber-500"></div>
          <Trophy className="w-16 h-16 text-amber-500 mx-auto mb-6" />
          <h1 className="text-2xl font-bold uppercase tracking-widest text-zinc-100 mb-2 italic">Sequence Complete</h1>
          
          <div className="flex justify-center gap-6 my-8 flex-wrap">
            <div className="bg-zinc-950/50 p-4 border border-zinc-800 rounded-lg w-32">
              <p className="text-zinc-500 text-[10px] uppercase font-mono tracking-widest mb-1">Session Yield</p>
              <p className="text-2xl sm:text-3xl font-black text-amber-500">{finalScore} <span className="text-sm text-zinc-500 font-medium">PTS</span></p>
            </div>
            <div className="bg-zinc-950/50 p-4 border border-zinc-800 rounded-lg w-32">
              <p className="text-zinc-500 text-[10px] uppercase font-mono tracking-widest mb-1">Global Rank</p>
              <p className="text-2xl sm:text-3xl font-black text-zinc-100">#{finalRank}</p>
            </div>
            <div className="bg-zinc-950/50 p-4 border border-zinc-800 rounded-lg w-32">
              <p className="text-zinc-500 text-[10px] uppercase font-mono tracking-widest mb-1">Time</p>
              <p className="text-2xl sm:text-3xl font-black text-zinc-100">{Math.floor(timeTaken / 60)}m {timeTaken % 60}s</p>
            </div>
          </div>
          
          <button onClick={() => navigate('/leaderboard')} className="bg-amber-500 text-zinc-950 px-8 py-3 rounded-lg font-bold uppercase tracking-widest hover:bg-amber-400 transition-colors inline-block">
            View Standings
          </button>
        </div>

        {quizSlidesLink && (
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 sm:p-6 mb-8 shadow-sm">
            <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-widest border-b border-zinc-800 pb-2 mb-4">Slides Review</h2>
            <div className="w-full aspect-video rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
              <iframe 
                src={quizSlidesLink.includes('/edit') || quizSlidesLink.includes('/present') || quizSlidesLink.includes('/view') ? quizSlidesLink.replace(/\/(edit|present|view).*/, '/embed?start=false&loop=false&delayms=3000') : quizSlidesLink}
                frameBorder="0" 
                width="100%" 
                height="100%" 
                allowFullScreen={true}
                className="w-full h-full"
              ></iframe>
            </div>
            <div className="mt-4 text-right">
              <a href={quizSlidesLink} target="_blank" rel="noopener noreferrer" className="text-[10px] uppercase font-mono tracking-widest text-amber-500 hover:text-amber-400 transition-colors">
                Open in new tab ↗
              </a>
            </div>
          </div>
        )}

        <div className="space-y-4">
          <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-widest border-b border-zinc-800 pb-2 mb-4">Module Review</h2>
          {questions.map((q) => {
            const uAns = (userAnswers[q.id] || '');
            const uAnsRaw = uAns.toLowerCase().replace(/[^a-z0-9]/g, '');
            const isCorrect = q.correctAnswers.some(ca => ca.toLowerCase().replace(/[^a-z0-9]/g, '') === uAnsRaw);
            return (
              <div key={q.id} className={`p-5 rounded-xl border ${isCorrect ? 'border-amber-500/30 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900'}`}>
                <div className="flex gap-4">
                  <div className="shrink-0 pt-0.5 hidden sm:block">
                    {isCorrect ? <CheckCircle className="w-5 h-5 text-amber-500" /> : <XCircle className="w-5 h-5 text-zinc-600" />}
                  </div>
                  <div className="flex-1">
                    {q.imageUrl && (
                      <div className="mb-4 rounded border border-zinc-800 bg-zinc-950/50 w-full max-w-sm">
                        <img src={q.imageUrl} alt="Visual Attachment" className="w-full h-auto max-h-32 object-contain" referrerPolicy="no-referrer" />
                      </div>
                    )}
                    <p className="font-medium text-zinc-200 mb-2 text-sm">{q.text}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                      <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">Your Input</p>
                        <div className="flex items-center gap-2">
                          <span className="sm:hidden">{isCorrect ? <CheckCircle className="w-3.5 h-3.5 text-amber-500" /> : <XCircle className="w-3.5 h-3.5 text-zinc-600" />}</span>
                          <span className={`font-mono text-sm ${isCorrect ? 'text-amber-500' : 'text-zinc-400'} ${!uAns && 'italic opacity-50'}`}>{uAns || 'No Answer'}</span>
                        </div>
                      </div>
                      <div>
                        <p className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest mb-1">Valid Answers</p>
                        <div className="flex flex-wrap gap-1.5">
                          {q.correctAnswers.map((ca, i) => (
                            <span key={i} className="bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] px-2 py-0.5 rounded font-mono break-all">{ca}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-zinc-500">{isCorrect ? (q.points || 10) : 0} / {q.points || 10} PTS</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const renderBoxes = () => {
    if (!boxesTemplate) return null;
    let inputStr = currentInput.replace(/[^A-Z0-9]/g, '');
    let charIndex = 0;

    return (
      <div className="flex flex-wrap gap-3 sm:gap-4 items-center justify-center sm:justify-start w-full cursor-text" onClick={() => inputRef.current?.focus()}>
        {boxesTemplate.map((length, wordIdx) => (
          <div key={wordIdx} className="flex gap-1 sm:gap-1.5">
            {Array.from({ length }).map((_, charIdx) => {
               const char = inputStr[charIndex] || '';
               charIndex++;
               return (
                 <div key={charIdx} className={`w-8 h-12 flex-shrink-0 sm:w-10 sm:h-14 border-2 rounded ${char ? 'border-amber-500 text-amber-500 bg-amber-500/10' : 'border-zinc-700 text-zinc-500 bg-zinc-950'} flex items-center justify-center font-bold text-xl sm:text-2xl font-mono transition-colors`}>
                   {char}
                 </div>
               );
            })}
          </div>
        ))}
      </div>
    );
  };

  if (!currentQ && !quizFinished) {
    return <div className="p-8 text-center text-zinc-500 font-mono text-sm tracking-widest uppercase">Processing sequence...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto w-full flex-1 flex flex-col justify-center">
      <div className="flex items-center justify-between mb-6">
        <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 bg-zinc-900 px-3 py-1.5 rounded-md border border-zinc-800">
          Module {String(currentIndex + 1).padStart(2, '0')} / {String(questions.length).padStart(2, '0')}
        </div>
        <div className={`flex items-center gap-3 font-mono text-xl font-bold bg-zinc-900 pr-5 pl-2 py-2 rounded-full border transition-colors shadow-lg ${timeLeft <= 10 ? 'text-red-500 border-red-500/50 bg-red-500/10 shadow-red-500/20' : timeLeft <= 30 ? 'text-amber-500 border-amber-500/30' : 'text-emerald-500 border-zinc-800'}`}>
          <div className="relative w-8 h-8 flex items-center justify-center shrink-0">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
              <path
                className="text-zinc-800/50"
                strokeWidth="3.5"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className={`transition-all duration-1000 ease-linear ${timeLeft <= 10 ? 'text-red-500' : timeLeft <= 30 ? 'text-amber-500' : 'text-emerald-500'}`}
                strokeDasharray={`${(timeLeft / 60) * 100}, 100`}
                strokeWidth="3.5"
                strokeLinecap="round"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
          </div>
          <span className="z-10 relative tracking-wider tabular-nums">00:{timeLeft.toString().padStart(2, '0')}</span>
        </div>
      </div>
      
      <div className="bg-zinc-900 p-8 rounded-xl shadow-xl border border-zinc-800 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-1 h-full bg-amber-500"></div>
        {currentQ.imageUrl && (
          <div className="mb-8 rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
             <img src={currentQ.imageUrl} alt="Visual Attachment" className="w-full h-auto max-h-64 object-contain mx-auto" referrerPolicy="no-referrer" />
          </div>
        )}
        <div className="text-xl sm:text-2xl font-medium mb-10 leading-snug text-zinc-100">
          {currentQ.text}
        </div>
        
        <div className="relative mb-8">
          {boxesTemplate ? (
             <div className="relative flex justify-center sm:justify-start">
               {renderBoxes()}
               <input 
                 ref={inputRef}
                 type="text" 
                 value={currentInput}
                 onChange={e => setCurrentInput(e.target.value.toUpperCase())}
                 className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10 text-[16px]"
                 autoFocus
                 onKeyDown={e => {
                   if (e.key === 'Enter') handleNextQuestion();
                 }}
               />
             </div>
          ) : (
            <input 
              type="text" 
              value={currentInput}
              onChange={e => setCurrentInput(e.target.value.toUpperCase())}
              placeholder="Input data..."
              className="w-full text-lg p-5 bg-zinc-950/50 border border-zinc-700 rounded-lg focus:border-amber-500 focus:ring-1 focus:ring-amber-500 text-amber-500 font-mono outline-none transition-all placeholder:text-zinc-600"
              autoFocus
              onKeyDown={e => {
                if (e.key === 'Enter') handleNextQuestion();
              }}
            />
          )}
        </div>
        
        <div className="flex justify-between items-center pt-6 border-t border-zinc-800">
          <span className="text-[10px] text-zinc-500 font-mono uppercase tracking-widest">Yield: {currentQ.points} PTS</span>
          <button 
            onClick={handleNextQuestion}
            className="flex items-center gap-2 bg-zinc-100 hover:bg-white text-zinc-900 px-6 py-2.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-colors"
          >
            {currentIndex === questions.length - 1 ? 'Submit' : 'Next Question'} 
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
      
      {/* Progress track */}
      <div className="mt-8 flex gap-1 h-1.5 overflow-hidden rounded-full bg-zinc-900 border border-zinc-800 p-0.5">
        {questions.map((_, idx) => (
          <div key={idx} className={`h-full flex-1 rounded-sm ${idx < currentIndex ? 'bg-amber-500/50' : idx === currentIndex ? 'bg-amber-500' : 'bg-transparent'}`} />
        ))}
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { collection, addDoc, query, orderBy, getDocs, serverTimestamp, doc, setDoc, deleteDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { Plus, Trash2, Settings, Loader2, Eye, EyeOff, AlertTriangle } from 'lucide-react';

export function AdminPage() {
  const { isAdmin } = useAuth();
  const [quizzes, setQuizzes] = useState<{id: string, date: string, title: string, isActive: boolean, slidesLink?: string}[]>([]);
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  
  // Quiz Form
  const [quizDate, setQuizDate] = useState(new Date().toISOString().split('T')[0]);
  const [quizTitle, setQuizTitle] = useState('');
  
  // Question Form
  const [qText, setQText] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qPoints, setQPoints] = useState(10);
  const [answersText, setAnswersText] = useState('');
  const [letterPattern, setLetterPattern] = useState('');
  const [questionCount, setQuestionCount] = useState(0);
  
  // Upload status
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadMessage, setUploadMessage] = useState({ text: '', type: '' });

  useEffect(() => {
    if (isAdmin) loadQuizzes();
  }, [isAdmin]);
  
  const [existingQuestions, setExistingQuestions] = useState<any[]>([]);
  const [editingQuestionId, setEditingQuestionId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedQuizId) loadQuestions(selectedQuizId);
  }, [selectedQuizId]);

  async function loadQuestions(quizId: string) {
    const qSnap = await getDocs(query(collection(db, 'quizzes', quizId, 'questions'), orderBy('order', 'asc')));
    setExistingQuestions(qSnap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    setQuestionCount(qSnap.size);
  }

  function handleEditQuestion(q: any) {
    setEditingQuestionId(q.id);
    setQText(q.text || '');
    setQImageUrl(q.imageUrl || '');
    setQPoints(q.points || 10);
    setAnswersText((q.correctAnswers || []).join(', '));
    setLetterPattern(q.letterPattern || '');
  }

  function handleCancelEdit() {
    setEditingQuestionId(null);
    setQText('');
    setQImageUrl('');
    setLetterPattern('');
    setAnswersText('');
    setQPoints(10);
  }

  async function loadQuizzes() {
    try {
      const q = query(collection(db, 'quizzes'), orderBy('date', 'desc'));
      const snapshot = await getDocs(q);
      setQuizzes(snapshot.docs.map(doc => {
        const data = doc.data() as any;
        return { id: doc.id, ...data, isActive: data.isActive !== false };
      }));
    } catch (err: any) {
      console.error("Failed to load quizzes in Admin:", err);
      if (err?.message?.includes("Quota exceeded")) {
        alert("Database quota exceeded. You cannot load or edit databanks today.");
      }
    }
  }

  async function createQuiz(e: React.FormEvent) {
    e.preventDefault();
    try {
      const newQuizRef = doc(collection(db, 'quizzes'));
      await setDoc(newQuizRef, {
        date: quizDate,
        title: quizTitle || `Quiz ${quizDate}`,
        isActive: false,
        createdAt: serverTimestamp(),
      });
      setQuizTitle('');
      
      const newQuiz = {
        id: newQuizRef.id,
        date: quizDate,
        title: quizTitle || `Quiz ${quizDate}`,
        isActive: false,
      };
      setQuizzes(prev => [...prev, newQuiz].sort((a, b) => b.date.localeCompare(a.date)));
      
      setSelectedQuizId(newQuizRef.id);
    } catch (err) {
      console.error(err);
      alert("Error creating quiz.");
    }
  }

  async function submitQuiz(quizId: string) {
    try {
       await setDoc(doc(db, 'quizzes', quizId), { isActive: true }, { merge: true });
       alert("Question set submitted and active!");
       setQuizzes(prev => prev.map(q => q.id === quizId ? { ...q, isActive: true } : q));
    } catch (err) {
       console.error(err);
       alert("Error submitting quiz.");
    }
  }

  const [toggleProgress, setToggleProgress] = useState<{[key: string]: boolean}>({});

  async function updateSlidesLink(quizId: string, url: string) {
    try {
      await updateDoc(doc(db, 'quizzes', quizId), { slidesLink: url });
      setQuizzes(prev => prev.map(q => q.id === quizId ? { ...q, slidesLink: url } : q));
      alert("Slides link updated!");
    } catch(err) {
      alert("Error saving slides link");
    }
  }

  async function toggleQuizActive(quizId: string, currentStatus: boolean) {
    const isCurrentlyActive = currentStatus !== false;
    try {
      setToggleProgress(prev => ({ ...prev, [quizId]: true }));
      await updateDoc(doc(db, 'quizzes', quizId), { isActive: !isCurrentlyActive });
      
      setQuizzes(prev => prev.map(q => q.id === quizId ? { ...q, isActive: !isCurrentlyActive } : q));
    } catch (err) {
      console.error(err);
      alert("Error updating quiz status: " + (err as Error).message);
    } finally {
      setToggleProgress(prev => {
        const next = { ...prev };
        delete next[quizId];
        return next;
      });
    }
  }

  async function saveQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedQuizId) return alert("Select a quiz first.");
    
    // Split by comma or newline and clean up
    const correctAnswers = answersText.split(/[,\\n]+/).map(a => a.trim().toUpperCase()).filter(a => a.length > 0).slice(0, 10);
    
    if (correctAnswers.length === 0) return alert("Please provide at least one answer.");
    if (!editingQuestionId && questionCount >= 20) return alert("Maximum of 20 questions reached for this quiz.");

    try {
      const payload: any = {
        text: qText,
        type: 'fill-in-the-blank',
        correctAnswers,
        points: Number(qPoints),
      };
      if (qImageUrl.trim().length > 0) {
        payload.imageUrl = qImageUrl.trim();
      }
      if (letterPattern.trim().length > 0) {
        payload.letterPattern = letterPattern.trim();
      }

      if (editingQuestionId) {
        await updateDoc(doc(db, 'quizzes', selectedQuizId, 'questions', editingQuestionId), payload);
        alert("Question updated!");
        setExistingQuestions(prev => prev.map(q => q.id === editingQuestionId ? { ...q, ...payload } as any : q));
      } else {
        payload.order = Date.now();
        payload.createdAt = serverTimestamp();
        const docRef = await addDoc(collection(db, 'quizzes', selectedQuizId, 'questions'), payload);
        alert("Question added!");
        setExistingQuestions(prev => [...prev, { id: docRef.id, ...payload } as any]);
        setQuestionCount(prev => prev + 1);
      }

      handleCancelEdit(); // clears form
    } catch (err) {
      console.error(err);
      alert("Error saving question.");
    }
  }

  const handleImageInput = (file: File) => {
    if (file.size > 500000) {
      setUploadMessage({ text: 'Image must be smaller than 500KB', type: 'error' });
      setTimeout(() => setUploadMessage({ text: '', type: '' }), 5000);
      return;
    }
    
    setIsUploadingImage(true);
    setUploadProgress(0);
    setUploadMessage({ text: '', type: '' });
    
    const interval = setInterval(() => {
      setUploadProgress(p => p >= 90 ? p : p + 15);
    }, 100);

    const reader = new FileReader();
    reader.onload = (ev) => {
      setTimeout(() => {
        clearInterval(interval);
        setUploadProgress(100);
        if (ev.target?.result) setQImageUrl(ev.target.result as string);
        setUploadMessage({ text: 'Image attached successfully!', type: 'success' });
        setTimeout(() => {
          setIsUploadingImage(false);
          setTimeout(() => setUploadMessage({ text: '', type: '' }), 3000);
        }, 1000);
      }, 800);
    };
    reader.onerror = () => {
      clearInterval(interval);
      setIsUploadingImage(false);
      setUploadMessage({ text: 'Failed to read image file', type: 'error' });
      setTimeout(() => setUploadMessage({ text: '', type: '' }), 5000);
    };
    reader.readAsDataURL(file);
  };

  if (!isAdmin) {
    return <div className="p-8 text-center text-zinc-500 font-mono text-sm tracking-widest uppercase">Access Denied. Admins only.</div>;
  }

  return (
    <div className="max-w-6xl mx-auto w-full">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <Settings className="w-6 h-6 text-zinc-500" />
          <h1 className="text-2xl font-bold uppercase tracking-tight italic">Admin Control Panel</h1>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-8">
          <div className="bg-zinc-900 p-6 rounded-xl border border-zinc-800 shadow-sm">
            <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-6">1. Create New Quiz Round</h2>
            <form onSubmit={createQuiz} className="space-y-5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Date (ID)</label>
                <input type="date" value={quizDate} onChange={e => setQuizDate(e.target.value)} className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all font-mono text-sm" required />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Quiz Title</label>
                <input type="text" value={quizTitle} onChange={e => setQuizTitle(e.target.value)} placeholder="e.g. Day 1: Tech Trivia" className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all" required />
              </div>
              <button type="submit" className="bg-zinc-800 text-amber-500 px-4 py-3 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-zinc-700 w-full transition-colors flex justify-center items-center gap-2 border border-zinc-700">
                <Plus className="w-4 h-4" /> Initialize Sequence
              </button>
            </form>
          </div>
          
          <div className="bg-zinc-900 p-6 rounded-xl border border-zinc-800 shadow-sm">
            <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-6">Quiz Databanks</h2>
            <div className="space-y-3 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
              {quizzes.map(q => (
                <div key={q.id} 
                  onClick={() => setSelectedQuizId(q.id)}
                  className={`p-4 rounded-lg border cursor-pointer transition-colors ${selectedQuizId === q.id ? 'border-amber-500/50 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950/30 hover:border-zinc-700 hover:bg-zinc-800/50'}`}>
                  <div className="flex justify-between items-center gap-2">
                    <div>
                      <div className={`text-sm font-bold ${selectedQuizId === q.id ? 'text-amber-500' : 'text-zinc-300'}`}>{q.title}</div>
                      <div className="text-[10px] font-mono text-zinc-500 mt-1 uppercase tracking-widest">{q.date} • {q.isActive ? 'Active' : 'Inactive'}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <button onClick={(e) => { e.stopPropagation(); toggleQuizActive(q.id, q.isActive); }} disabled={toggleProgress[q.id]} className={`p-2 transition-colors ${toggleProgress[q.id] ? 'text-zinc-500 cursor-not-allowed' : 'text-zinc-400 hover:text-amber-500'}`} title={q.isActive ? "Make Inactive" : "Make Active"}>
                        {toggleProgress[q.id] ? <Loader2 className="w-4 h-4 animate-spin" /> : q.isActive ? <Eye className="w-4 h-4 text-emerald-500" /> : <EyeOff className="w-4 h-4 text-zinc-500" />}
                      </button>
                      {selectedQuizId === q.id && <div className="w-2 h-2 rounded-full bg-amber-500"></div>}
                    </div>
                  </div>
                  {selectedQuizId === q.id && (
                    <div className="mt-4 pt-3 border-t border-amber-500/20" onClick={(e) => e.stopPropagation()}>
                      <label className="block text-[10px] font-bold uppercase text-amber-500/70 tracking-widest mb-2">Google Slides URL</label>
                      <input 
                        type="url" 
                        placeholder="https://docs.google.com/presentation/d/..."
                        defaultValue={q.slidesLink || ''}
                        onBlur={(e) => {
                          if (e.target.value !== (q.slidesLink || '')) {
                            updateSlidesLink(q.id, e.target.value);
                          }
                        }}
                        className="w-full bg-zinc-950/50 border border-zinc-700/50 rounded-md p-2 text-zinc-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all text-xs font-mono" 
                      />
                    </div>
                  )}
                </div>
              ))}
              {quizzes.length === 0 && <div className="text-zinc-600 text-sm italic py-4">No archives found.</div>}
            </div>
          </div>
        </div>

        <div>
          <div className={`bg-zinc-900 p-6 rounded-xl border border-zinc-800 shadow-sm transition-opacity duration-300 ${selectedQuizId ? 'opacity-100' : 'opacity-40 pointer-events-none'}`}>
            <h2 className="text-xs font-bold uppercase tracking-widest text-zinc-500 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span>2. {editingQuestionId ? 'Edit' : 'Add'} Question Payload</span>
              <div className="flex items-center gap-2">
                {selectedQuizId && <span className="text-[10px] font-mono text-zinc-400 border border-zinc-700 bg-zinc-800/50 px-2 py-0.5 rounded">COUNT: <span className={questionCount >= 20 ? 'text-red-500' : 'text-amber-500'}>{questionCount}</span>/20</span>}
                {selectedQuizId && <span className="text-[10px] font-mono text-amber-500 border border-amber-500/30 px-2 py-0.5 rounded">TARGET: {selectedQuizId}</span>}
              </div>
            </h2>
            {!selectedQuizId && <p className="text-[10px] font-mono text-red-400 mb-4 uppercase tracking-widest bg-red-400/10 p-2 rounded border border-red-400/20">Awaiting databank selection...</p>}
            
            <form onSubmit={saveQuestion} className="space-y-5">
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Question Text</label>
                <textarea value={qText} onChange={e => setQText(e.target.value)} rows={3} className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all resize-none" required disabled={!selectedQuizId} />
              </div>
              <div onPaste={(e) => {
                const items = e.clipboardData?.items;
                if (!items) return;
                for (let i = 0; i < items.length; i++) {
                  if (items[i].type.indexOf('image') !== -1) {
                    const file = items[i].getAsFile();
                    if (file) {
                      handleImageInput(file);
                    }
                  }
                }
              }}>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Optional Visual / Image URL</label>
                
                <div className="flex flex-col gap-3">
                  <input 
                    type="url" 
                    value={qImageUrl.startsWith('data:') ? 'base64_image_data_pasted' : qImageUrl} 
                    onChange={e => {
                      if (!qImageUrl.startsWith('data:')) {
                        setQImageUrl(e.target.value);
                      }
                    }} 
                    placeholder="Paste image URL, or upload/paste image file here" 
                    className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all" 
                    disabled={!selectedQuizId || isUploadingImage} 
                    readOnly={qImageUrl.startsWith('data:')}
                  />
                  
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center gap-4">
                      <label className={`cursor-pointer bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest border border-zinc-700 transition-colors ${(!selectedQuizId || isUploadingImage) && 'opacity-50 pointer-events-none'}`}>
                        Upload File
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          disabled={!selectedQuizId || isUploadingImage}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              handleImageInput(file);
                            }
                          }}
                        />
                      </label>
                      {qImageUrl && !isUploadingImage && (
                        <button type="button" onClick={() => setQImageUrl('')} className="text-xs text-red-500 hover:text-red-400 font-bold uppercase tracking-widest transition-colors">
                          Clear Image
                        </button>
                      )}
                    </div>
                    
                    {isUploadingImage && (
                      <div className="w-full max-w-sm mt-2">
                        <div className="flex justify-between text-[10px] text-amber-500 font-mono mb-1 tracking-widest">
                          <span>UPLOADING...</span>
                          <span>{uploadProgress}%</span>
                        </div>
                        <div className="h-1 bg-zinc-800 rounded-full overflow-hidden">
                          <div className="h-full bg-amber-500 transition-all duration-300 ease-out" style={{ width: `${uploadProgress}%` }}></div>
                        </div>
                      </div>
                    )}
                    
                    {uploadMessage.text && (
                      <div className={`text-[10px] font-bold uppercase tracking-widest mt-1 ${uploadMessage.type === 'success' ? 'text-emerald-500' : 'text-red-500'}`}>
                        {uploadMessage.text}
                      </div>
                    )}
                  </div>
                </div>

                {qImageUrl && !isUploadingImage && (
                  <div className="mt-4 p-2 bg-zinc-950/50 border border-zinc-800 rounded-lg max-w-[200px] animate-in fade-in zoom-in-95 duration-300">
                    <img src={qImageUrl} alt="Preview" className="w-full h-auto object-contain rounded" referrerPolicy="no-referrer" />
                  </div>
                )}
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Accepted Answers <span className="text-zinc-600 font-normal lowercase">(comma separated, max 10)</span></label>
                <textarea value={answersText} onChange={e => setAnswersText(e.target.value.toUpperCase())} rows={3} placeholder="e.g. APPLE, APPLES" className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all resize-none font-mono text-sm" required disabled={!selectedQuizId} />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Letter Count / Pattern <span className="text-zinc-600 font-normal lowercase">(e.g. 5 or 5,4)</span></label>
                <input type="text" value={letterPattern} onChange={e => setLetterPattern(e.target.value)} placeholder="e.g. 5,4" className="w-full bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-zinc-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all font-mono text-sm" disabled={!selectedQuizId} />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-2">Point Value</label>
                <input type="number" value={qPoints} onChange={e => setQPoints(Number(e.target.value))} className="w-max bg-zinc-950/50 border border-zinc-800 rounded-lg p-3 text-amber-500 font-mono font-bold focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition-all" required disabled={!selectedQuizId} />
              </div>
              <div className="pt-4 flex flex-col gap-3">
                <button type="submit" disabled={!selectedQuizId} className="bg-zinc-800 text-amber-500 px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-zinc-700 w-full transition-colors flex justify-center items-center gap-2 border border-zinc-700">
                  <Plus className="w-4 h-4" /> {editingQuestionId ? 'Save Question' : 'Add Question'}
                </button>
                <button 
                  type="button" 
                  onClick={handleCancelEdit}
                  disabled={!selectedQuizId} 
                  className="bg-zinc-950 text-red-500 px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-zinc-900 border border-zinc-800 hover:border-red-500/50 w-full transition-colors flex justify-center items-center gap-2"
                >
                  {editingQuestionId ? 'Cancel Edit' : 'Clear Form'}
                </button>
                {selectedQuizId && quizzes.find(q => q.id === selectedQuizId)?.isActive === false && (
                  <button type="button" onClick={() => submitQuiz(selectedQuizId)} className="bg-amber-500 text-zinc-950 px-6 py-3 rounded-lg text-xs font-bold uppercase tracking-widest hover:bg-amber-400 w-full transition-colors flex justify-center items-center gap-2 mt-2">
                    Submit Question Set
                  </button>
                )}
              </div>
            </form>

            {/* Existing Questions List */}
            {selectedQuizId && existingQuestions.length > 0 && (
              <div className="mt-8 pt-8 border-t border-zinc-800">
                <h3 className="text-[10px] font-bold uppercase text-zinc-500 tracking-widest mb-4">Questions in Databank</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                  {existingQuestions.map((q, idx) => (
                    <div key={q.id} className={`p-4 rounded border ${editingQuestionId === q.id ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950/30'}`}>
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <p className="text-zinc-300 text-sm font-medium line-clamp-2">{idx + 1}. {q.text}</p>
                          <div className="mt-2 text-[10px] font-mono text-zinc-500 flex gap-3">
                            <span>PTS: {q.points}</span>
                            <span>ANS: {q.correctAnswers?.length || 0}</span>
                            {q.imageUrl && <span>🖼️ IMG</span>}
                          </div>
                        </div>
                        <button 
                          onClick={() => handleEditQuestion(q)}
                          className="px-3 py-1 bg-zinc-800 hover:bg-zinc-700 text-amber-500 text-[10px] font-bold uppercase tracking-widest rounded border border-zinc-700 transition-colors shrink-0"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

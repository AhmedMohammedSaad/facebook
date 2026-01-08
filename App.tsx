import React, { useState, useEffect } from 'react';
import { UserSettings, FacebookUser, FBPage, LoadingState, GeneratedPost } from './types';
import { generatePostContent, generatePostImage, validateApiKey } from './services/geminiService';
import { loginToFacebook, publishToFacebook, initFacebook } from './services/facebookService';

// Icons
import { Cog6ToothIcon, PaperAirplaneIcon, PhotoIcon, CalendarDaysIcon, ArrowPathIcon } from '@heroicons/react/24/outline';
import { CheckCircleIcon, ExclamationTriangleIcon } from '@heroicons/react/24/solid';

const App: React.FC = () => {
  // State
  const [settings, setSettings] = useState<UserSettings>({ geminiApiKey: '', fbAppId: '' });
  const [showSettings, setShowSettings] = useState(false);
  const [apiKeyValid, setApiKeyValid] = useState<boolean | null>(null);
  
  const [topic, setTopic] = useState('');
  const [loadingState, setLoadingState] = useState<LoadingState>(LoadingState.IDLE);
  const [posts, setPosts] = useState<GeneratedPost[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  
  const [fbUser, setFbUser] = useState<FacebookUser | null>(null);
  const [selectedPage, setSelectedPage] = useState<FBPage | null>(null);
  const [scheduleMode, setScheduleMode] = useState(false);

  // Load API Key and App ID from local storage on mount
  useEffect(() => {
    const savedKey = localStorage.getItem('gemini_api_key');
    const savedAppId = localStorage.getItem('fb_app_id');
    
    if (savedKey) {
      setSettings(prev => ({ ...prev, geminiApiKey: savedKey }));
      validateApiKey(savedKey).then(setApiKeyValid);
    } else {
        setShowSettings(true);
    }

    if (savedAppId) {
        setSettings(prev => ({ ...prev, fbAppId: savedAppId }));
        initFacebook(savedAppId);
    }
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingState(LoadingState.GENERATING_TEXT); // reused for validation spinner
    
    // Validate Gemini
    const isValid = await validateApiKey(settings.geminiApiKey);
    setApiKeyValid(isValid);
    setLoadingState(LoadingState.IDLE);
    
    if (isValid) {
      localStorage.setItem('gemini_api_key', settings.geminiApiKey);
      if (settings.fbAppId) {
          localStorage.setItem('fb_app_id', settings.fbAppId);
          initFacebook(settings.fbAppId);
      }
      setShowSettings(false);
      setErrorMsg('');
    } else {
      setErrorMsg('مفتاح Google API غير صحيح.');
    }
  };

  const handleGenerate = async () => {
    if (!apiKeyValid) {
        setShowSettings(true);
        return;
    }
    if (!topic.trim()) return;

    setLoadingState(LoadingState.GENERATING_TEXT);
    setErrorMsg('');
    setPosts([]);

    try {
      const generatedPosts = await generatePostContent(topic, settings.geminiApiKey);
      setPosts(generatedPosts);
      setLoadingState(LoadingState.IDLE);
      
      // Auto-start image generation
      generateImagesForPosts(generatedPosts);
    } catch (err) {
      console.error(err);
      setErrorMsg('حدث خطأ أثناء توليد النصوص. تأكد من الاتصال بالإنترنت والمفتاح.');
      setLoadingState(LoadingState.ERROR);
    }
  };

  const generateImagesForPosts = async (currentPosts: GeneratedPost[]) => {
    setLoadingState(LoadingState.GENERATING_IMAGES);
    
    const updatedPosts = [...currentPosts];
    
    for (let i = 0; i < updatedPosts.length; i++) {
        updatedPosts[i].imageStatus = 'loading';
        setPosts([...updatedPosts]); 

        try {
            const base64Image = await generatePostImage(updatedPosts[i].imagePrompt + ", high quality, islamic style, educational, soft colors", settings.geminiApiKey);
            if (base64Image) {
                updatedPosts[i].imageUrl = base64Image;
                updatedPosts[i].imageStatus = 'completed';
            } else {
                updatedPosts[i].imageStatus = 'error';
            }
        } catch (e) {
            updatedPosts[i].imageStatus = 'error';
        }
        setPosts([...updatedPosts]);
    }
    setLoadingState(LoadingState.IDLE);
  };

  const handleRegenerateImage = async (postId: string, prompt: string) => {
    const newPosts = posts.map(p => p.id === postId ? { ...p, imageStatus: 'loading' as const } : p);
    setPosts(newPosts);

    try {
        const base64Image = await generatePostImage(prompt + ", high quality, islamic style, soft lighting", settings.geminiApiKey);
        setPosts(prev => prev.map(p => 
            p.id === postId 
            ? { ...p, imageUrl: base64Image || undefined, imageStatus: base64Image ? 'completed' : 'error' } 
            : p
        ));
    } catch (e) {
        setPosts(prev => prev.map(p => p.id === postId ? { ...p, imageStatus: 'error' } : p));
    }
  };

  const handleFBLogin = async () => {
    if (!settings.fbAppId) {
        alert("يرجى إدخال Facebook App ID في الإعدادات أولاً.");
        setShowSettings(true);
        return;
    }

    try {
        const user = await loginToFacebook();
        setFbUser(user);
        if (user.pages.length > 0) {
            setSelectedPage(user.pages[0]);
        } else {
            alert("تم تسجيل الدخول، ولكن لم يتم العثور على صفحات تديرها.");
        }
    } catch (e) {
        alert('فشل تسجيل الدخول: ' + e);
    }
  };

  const handlePublishAll = async () => {
    if (!selectedPage) {
        alert('يرجى اختيار صفحة فيسبوك أولاً');
        return;
    }

    const selectedPosts = posts.filter(p => p.selected);
    if (selectedPosts.length === 0) return;

    setLoadingState(LoadingState.PUBLISHING);
    
    let successCount = 0;
    // Publish one by one
    for (const post of selectedPosts) {
        // Construct the message with hashtags
        const fullContent = `${post.content}\n\n${post.hashtags.join(' ')}`;
        const success = await publishToFacebook(selectedPage, fullContent, post.imageUrl);
        if (success) successCount++;
    }

    setLoadingState(LoadingState.SUCCESS);
    setTimeout(() => {
        setLoadingState(LoadingState.IDLE);
        if (successCount > 0) {
            alert(`تم نشر ${successCount} بوست بنجاح!`);
            setPosts([]); 
            setTopic('');
        }
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-gray-50 text-gray-800 font-sans pb-20">
      
      {/* Header */}
      <header className="bg-white shadow-sm sticky top-0 z-20 border-b border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-primary-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-primary-200">
              م
            </div>
            <h1 className="text-xl font-bold text-gray-900 font-heading">المُحفِّظ <span className="text-primary-600 text-sm font-normal bg-primary-50 px-2 py-0.5 rounded-full">AI Agent</span></h1>
          </div>
          <button 
            onClick={() => setShowSettings(true)}
            className="p-2 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-full transition-colors"
          >
            <Cog6ToothIcon className="w-6 h-6" />
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Input Section */}
        <section className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-8">
            <div className="max-w-3xl mx-auto text-center space-y-4">
                <h2 className="text-2xl font-bold font-heading text-gray-800">ما هو موضوع النشر اليوم؟</h2>
                <p className="text-gray-500">سأقوم بصياغة 5 بوستات احترافية وتصميم صور مناسبة للنشر على صفحتك.</p>
                
                <div className="relative">
                    <input 
                        type="text" 
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="مثال: فضل صلة الرحم، أهمية مراجعة القرآن، مسابقة للأطفال..."
                        className="w-full text-lg p-4 pl-12 rounded-xl border-2 border-gray-200 focus:border-primary-500 focus:ring-0 transition-all shadow-sm"
                        disabled={loadingState !== LoadingState.IDLE}
                    />
                    <button 
                        onClick={handleGenerate}
                        disabled={loadingState !== LoadingState.IDLE || !topic}
                        className={`absolute left-2 top-2 bottom-2 px-6 rounded-lg font-bold text-white transition-all flex items-center gap-2
                            ${loadingState !== LoadingState.IDLE || !topic 
                                ? 'bg-gray-300 cursor-not-allowed' 
                                : 'bg-primary-600 hover:bg-primary-700 shadow-md hover:shadow-lg'}`}
                    >
                        {loadingState === LoadingState.GENERATING_TEXT ? (
                            <>
                                <ArrowPathIcon className="w-5 h-5 animate-spin" />
                                جاري التفكير...
                            </>
                        ) : (
                            <>
                                <PaperAirplaneIcon className="w-5 h-5 -rotate-90" />
                                ابدأ
                            </>
                        )}
                    </button>
                </div>
            </div>
        </section>

        {/* Generated Content Area */}
        {posts.length > 0 && (
            <div className="space-y-8 animate-fade-in">
                
                <div className="flex items-center justify-between">
                    <h3 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                        <span className="w-2 h-8 bg-primary-500 rounded-full"></span>
                        المحتوى المقترح
                    </h3>
                    
                    {loadingState === LoadingState.GENERATING_IMAGES && (
                         <div className="text-accent-600 text-sm flex items-center gap-2 bg-accent-50 px-3 py-1 rounded-full animate-pulse">
                            <PhotoIcon className="w-4 h-4" />
                            جاري رسم الصور بالذكاء الاصطناعي...
                         </div>
                    )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {posts.map((post) => (
                        <div key={post.id} className={`bg-white rounded-xl shadow-sm border-2 overflow-hidden transition-all duration-300 ${post.selected ? 'border-primary-500 ring-4 ring-primary-50' : 'border-gray-100 opacity-60'}`}>
                            
                            {/* Card Header (Selection) */}
                            <div className="p-3 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                                <label className="flex items-center gap-2 cursor-pointer select-none">
                                    <input 
                                        type="checkbox" 
                                        checked={post.selected}
                                        onChange={() => {
                                            const newPosts = posts.map(p => p.id === post.id ? { ...p, selected: !p.selected } : p);
                                            setPosts(newPosts);
                                        }}
                                        className="w-5 h-5 text-primary-600 rounded focus:ring-primary-500"
                                    />
                                    <span className="font-bold text-sm text-gray-600">اعتماد هذا البوست</span>
                                </label>
                            </div>

                            {/* Image Section */}
                            <div className="relative aspect-square bg-gray-100 flex items-center justify-center group">
                                {post.imageStatus === 'loading' && (
                                    <div className="flex flex-col items-center gap-2 text-gray-400">
                                        <ArrowPathIcon className="w-8 h-8 animate-spin" />
                                        <span className="text-xs">جاري التوليد...</span>
                                    </div>
                                )}
                                {post.imageStatus === 'error' && (
                                    <div className="flex flex-col items-center gap-2 text-red-400 text-center p-4">
                                        <ExclamationTriangleIcon className="w-8 h-8" />
                                        <span className="text-xs">فشل توليد الصورة</span>
                                        <button 
                                            onClick={() => handleRegenerateImage(post.id, post.imagePrompt)}
                                            className="text-xs underline text-primary-600"
                                        >
                                            إعادة المحاولة
                                        </button>
                                    </div>
                                )}
                                {post.imageStatus === 'completed' && post.imageUrl && (
                                    <>
                                        <img src={post.imageUrl} alt="AI Generated" className="w-full h-full object-cover" />
                                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button 
                                                onClick={() => handleRegenerateImage(post.id, post.imagePrompt)}
                                                className="bg-white text-gray-900 px-4 py-2 rounded-lg font-bold text-sm flex items-center gap-2 hover:bg-gray-100"
                                            >
                                                <ArrowPathIcon className="w-4 h-4" />
                                                توليد صورة أخرى
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Content Section */}
                            <div className="p-4 space-y-3">
                                <textarea 
                                    value={post.content}
                                    onChange={(e) => {
                                        const newPosts = posts.map(p => p.id === post.id ? { ...p, content: e.target.value } : p);
                                        setPosts(newPosts);
                                    }}
                                    className="w-full text-sm leading-relaxed text-gray-700 bg-transparent border-none p-0 focus:ring-0 resize-none h-32"
                                />
                                <div className="text-accent-600 text-xs font-semibold">
                                    {post.hashtags.map(tag => `${tag} `)}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Action Bar */}
                <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 shadow-2xl z-10">
                    <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
                        
                        {/* Facebook Connect/Select */}
                        <div className="flex items-center gap-4 w-full sm:w-auto">
                            {!fbUser ? (
                                <button 
                                    onClick={handleFBLogin}
                                    className="flex items-center gap-2 bg-[#1877F2] text-white px-4 py-2 rounded-lg font-bold hover:bg-[#166fe5] transition-colors w-full sm:w-auto justify-center"
                                >
                                    <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036c-2.148 0-2.797 1.66-2.797 3.16v1.812h3.743l-.543 3.667h-3.2v7.98H9.102z" /></svg>
                                    ربط فيسبوك
                                </button>
                            ) : (
                                <div className="flex items-center gap-2 bg-blue-50 px-4 py-2 rounded-lg border border-blue-100 w-full sm:w-auto">
                                    <img src={`https://graph.facebook.com/${fbUser.id}/picture`} className="w-8 h-8 rounded-full" alt="" />
                                    <div className="flex flex-col">
                                        <span className="text-xs text-gray-500">النشر باسم:</span>
                                        <select 
                                            value={selectedPage?.id}
                                            onChange={(e) => setSelectedPage(fbUser.pages.find(p => p.id === e.target.value) || null)}
                                            className="bg-transparent font-bold text-sm text-gray-900 border-none p-0 focus:ring-0 cursor-pointer"
                                        >
                                            {fbUser.pages.map(page => (
                                                <option key={page.id} value={page.id}>{page.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Scheduling Options */}
                        <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
                            <button 
                                onClick={() => setScheduleMode(false)}
                                className={`px-4 py-2 rounded-md text-sm font-bold transition-all ${!scheduleMode ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                            >
                                نشر فوري
                            </button>
                            <button 
                                onClick={() => setScheduleMode(true)}
                                className={`px-4 py-2 rounded-md text-sm font-bold transition-all flex items-center gap-1 ${scheduleMode ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
                            >
                                <CalendarDaysIcon className="w-4 h-4" />
                                جدولة
                            </button>
                        </div>

                        {/* Submit Button */}
                        <button 
                            onClick={handlePublishAll}
                            disabled={loadingState === LoadingState.PUBLISHING || !selectedPage}
                            className={`px-8 py-3 rounded-xl font-bold text-white shadow-lg shadow-primary-200 flex items-center gap-2 w-full sm:w-auto justify-center transition-all
                                ${loadingState === LoadingState.PUBLISHING || !selectedPage 
                                    ? 'bg-gray-400 cursor-not-allowed' 
                                    : 'bg-primary-600 hover:bg-primary-700 hover:-translate-y-1'}`}
                        >
                            {loadingState === LoadingState.PUBLISHING ? (
                                <>
                                    <ArrowPathIcon className="w-5 h-5 animate-spin" />
                                    جاري النشر...
                                </>
                            ) : (
                                <>
                                    <PaperAirplaneIcon className="w-5 h-5 -rotate-90" />
                                    {scheduleMode ? 'جدولة التوزيع اليومي' : 'نشر الآن'}
                                </>
                            )}
                        </button>

                    </div>
                </div>

            </div>
        )}

      </main>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-scale-in">
                <div className="bg-primary-600 p-6 text-white text-center">
                    <h2 className="text-xl font-bold font-heading">إعدادات النظام</h2>
                    <p className="text-primary-100 text-sm mt-1">المُحفِّظ AI Agent</p>
                </div>
                
                <form onSubmit={handleSaveSettings} className="p-6 space-y-6">
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">Google Gemini API Key</label>
                        <input 
                            type="password" 
                            required
                            value={settings.geminiApiKey}
                            onChange={(e) => setSettings({...settings, geminiApiKey: e.target.value})}
                            placeholder="AIzaSy..."
                            className="w-full border-2 border-gray-200 rounded-lg p-3 text-sm focus:border-primary-500 focus:ring-0 outline-none dir-ltr"
                            style={{direction: 'ltr'}}
                        />
                        <p className="text-xs text-gray-500 mt-2">
                             احصل عليه من <a href="https://aistudio.google.com/" target="_blank" className="text-primary-600 hover:underline">Google AI Studio</a>. لن يتم مشاركة المفتاح مع أحد.
                        </p>
                    </div>

                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-2">Facebook App ID</label>
                        <input 
                            type="text" 
                            value={settings.fbAppId || ''}
                            onChange={(e) => setSettings({...settings, fbAppId: e.target.value})}
                            placeholder="Example: 123456789"
                            className="w-full border-2 border-gray-200 rounded-lg p-3 text-sm focus:border-primary-500 focus:ring-0 outline-none dir-ltr"
                            style={{direction: 'ltr'}}
                        />
                        <p className="text-xs text-gray-500 mt-2">
                            معرف التطبيق الخاص بك من <a href="https://developers.facebook.com/" target="_blank" className="text-primary-600 hover:underline">Meta Developers</a>. مطلوب لتسجيل الدخول والنشر.
                        </p>
                    </div>

                    {errorMsg && (
                        <div className="bg-red-50 text-red-600 text-sm p-3 rounded-lg flex items-center gap-2">
                            <ExclamationTriangleIcon className="w-5 h-5 flex-shrink-0" />
                            {errorMsg}
                        </div>
                    )}

                    <div className="flex items-center justify-between gap-4 pt-2">
                         {apiKeyValid && (
                             <span className="text-green-600 text-sm font-bold flex items-center gap-1">
                                <CheckCircleIcon className="w-5 h-5" />
                                متصل بنجاح
                             </span>
                         )}
                         <div className="flex-1"></div>
                         <button 
                            type="submit"
                            disabled={!settings.geminiApiKey}
                            className="bg-primary-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-primary-700 transition-colors disabled:opacity-50"
                         >
                            حفظ ومتابعة
                         </button>
                    </div>
                </form>
            </div>
        </div>
      )}

    </div>
  );
};

export default App;

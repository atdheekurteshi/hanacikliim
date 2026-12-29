import {createPrivateAiRequester} from '../utils/aiPrivacy';
import {fetchWithAiSession} from '../utils/aiSession';
import React, { useState, useEffect, useRef } from 'react';
import { Bot, FileSearch, Lightbulb, Loader2, Send, User, Utensils } from 'lucide-react';
import { Emoji, PICTURES } from './Emoji';
import {
  AppSettings,
  ChatMessage,
  DailyInsightData,
  AiRecommendationData,
  AiSymptomAnalysisData,
  PeriodDay
} from '../types';
import { getCycleState } from '../utils/cycle';

type AiTab = 'CHAT' | 'INSIGHTS' | 'RECIPES' | 'ANALYSIS';

const TABS: { id: AiTab; label: string; Icon: typeof Bot }[] = [
  { id: 'CHAT', label: 'Biseda', Icon: Bot },
  { id: 'INSIGHTS', label: 'Për sot', Icon: Lightbulb },
  { id: 'RECIPES', label: 'Ushqimi dhe lëvizja', Icon: Utensils },
  { id: 'ANALYSIS', label: 'Ditari im', Icon: FileSearch }
];

const SUGGESTIONS = [
  'Çfarë të ha sot?',
  'Cilat ushtrime më përshtaten sot?',
  'Si t’i përballoj ndryshimet e humorit?'
];

interface HenaAiViewProps {
  settings: AppSettings;
  selectedDateStr: string;
  periodDays: PeriodDay[];
}

const HenaAiSession: React.FC<HenaAiViewProps> = ({
  settings,
  selectedDateStr,
  periodDays
}) => {
  const [activeTab, setActiveTab] = useState<AiTab>('CHAT');

  const [consent,setConsent]=useState(false),[aiError,setAiError]=useState('');
  const busy=useRef(false),requestEpoch=useRef(0);
  const requestAi=useRef(createPrivateAiRequester(fetchWithAiSession)).current;
  useEffect(()=>()=>{requestEpoch.current++;requestAi.cancelPending();},[requestAi]);
  // Context calculations
  const cycleState = getCycleState(selectedDateStr, settings);
  const todayLog = periodDays.find(d => d.dateString === selectedDateStr);

  const userContext = {
    cycleDay: cycleState.cycleDay,
    phaseName: cycleState.phaseName,
    phaseDescription: cycleState.phaseDescription,
    recentSymptoms: todayLog?.symptoms || '',
    mood: todayLog?.mood || ''
  };

  // --- 1. CHAT STATE ---
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: cycleState.cycleDay > 0
        ? `Sot është dita ${cycleState.cycleDay} e ciklit (${cycleState.phaseName}). Çfarë doni të dini?`
        : 'Çfarë doni të dini për ciklin?',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);

  // Scroll only the conversation. The page itself must stay on the consent box.
  useEffect(() => {
    messagesRef.current?.scrollTo({ top: messagesRef.current.scrollHeight });
  }, [messages, chatLoading]);

  // Send Chat Message
  const handleSendMessage = async (customPrompt?: string) => {
    const epoch=requestEpoch.current;
    const textToSend = customPrompt || inputText;
    if (!textToSend.trim() || chatLoading) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      text: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    if(busy.current)return;busy.current=true;setAiError('');
    setInputText(textToSend);
    setChatLoading(true);

    try {
      const data=await requestAi('chat',{
        messages:[...messages.filter(m=>m.id!=='welcome').slice(-19),userMsg].map(m=>({role:m.role,text:m.text})),userContext
      },consent);

      if(epoch!==requestEpoch.current)return;
      const aiMsg: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        text: data.text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setMessages(prev => [...prev, userMsg, aiMsg]);setInputText('');
    } catch (err: any) {
      if(epoch!==requestEpoch.current)return;
      setAiError(err.message);
    } finally {
      if(epoch!==requestEpoch.current)return;
      busy.current=false;setChatLoading(false);
    }
  };

  // --- 2. DAILY INSIGHT STATE ---
  const [insight, setInsight] = useState<DailyInsightData | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);

  const fetchDailyInsight = async () => {
    const epoch=requestEpoch.current;setAiError('');
    setInsightLoading(true);
    try {
      const data = await requestAi('daily-insight', { userContext }, consent);
      if(epoch!==requestEpoch.current)return;
      setInsight(data);
    } catch (err: any) {
      if(epoch!==requestEpoch.current)return;
      setAiError(err.message);
    } finally {
      if(epoch!==requestEpoch.current)return;
      setInsightLoading(false);
    }
  };



  // --- 3. RECOMMENDATIONS STATE ---
  const [recommendations, setRecommendations] = useState<AiRecommendationData | null>(null);
  const [recLoading, setRecLoading] = useState(false);

  const fetchRecommendations = async () => {
    const epoch=requestEpoch.current;setAiError('');
    setRecLoading(true);
    try {
      const data = await requestAi('recommendations', {
          phaseName: cycleState.phaseName,
          cycleDay: cycleState.cycleDay
        }, consent);
      if(epoch!==requestEpoch.current)return;
      setRecommendations(data);
    } catch (err: any) {
      if(epoch!==requestEpoch.current)return;
      setAiError(err.message);
    } finally {
      if(epoch!==requestEpoch.current)return;
      setRecLoading(false);
    }
  };



  // --- 4. SYMPTOM ANALYSIS STATE ---
  const [analysis, setAnalysis] = useState<AiSymptomAnalysisData | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  const handleAnalyzeSymptoms = async () => {
    const epoch=requestEpoch.current;setAiError('');
    setAnalysisLoading(true);
    try {
      const data = await requestAi('analyze-symptoms', { periodDaysLogs: periodDays.slice(0,31).map(d=>({dateString:d.dateString,flow:d.flow,pain:d.pain,mood:d.mood,symptoms:d.symptoms})) }, consent);
      if(epoch!==requestEpoch.current)return;
      setAnalysis(data);
    } catch (err: any) {
      if(epoch!==requestEpoch.current)return;
      setAiError(err.message);
    } finally {
      if(epoch!==requestEpoch.current)return;
      setAnalysisLoading(false);
    }
  };



  function changeConsent(allowed:boolean){
    requestEpoch.current++;requestAi.cancelPending();busy.current=false;
    setChatLoading(false);setInsightLoading(false);setRecLoading(false);setAnalysisLoading(false);
    setConsent(allowed);setAiError('');
    if(!allowed){setInsight(null);setRecommendations(null);setAnalysis(null);}
  }
  const error = aiError && <p role="alert" className="text-sm text-rose-300">{aiError}</p>;
  const generated = {
    INSIGHTS: { title: 'Për sot', about: 'Një këshillë sipas ditës së ciklit, simptomave dhe humorit që keni shënuar.', button: 'Merr këshillën', run: fetchDailyInsight, loading: insightLoading, done: !!insight },
    RECIPES: { title: 'Ushqimi dhe lëvizja', about: 'Receta dhe ushtrime sipas fazës së ciklit.', button: 'Merr idetë', run: fetchRecommendations, loading: recLoading, done: !!recommendations },
    ANALYSIS: { title: 'Ditari im', about: 'Çfarë përsëritet në deri 31 regjistrimet e fundit.', button: 'Analizo ditarin', run: handleAnalyzeSymptoms, loading: analysisLoading, done: !!analysis }
  };
  const page = activeTab === 'CHAT' ? null : generated[activeTab];

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-5 pb-28">
      <header className="surface rounded-3xl p-5 border-lilac/30 shadow-xl relative overflow-hidden flex items-center gap-3">
        <div aria-hidden="true" className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-lilac/20 blur-2xl pointer-events-none" />
        <div className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-tr from-rose-brand via-lilac to-gold p-[2px] shadow-lg">
          <div className="w-full h-full bg-ink rounded-2xl flex items-center justify-center text-xl">
            <Emoji symbol={PICTURES.sparkles} />
          </div>
        </div>
        <div className="relative">
          <h1 className="font-bold text-xl text-white">Hëna AI</h1>
          <p className="mt-1 text-xs text-muted">Përgjigjet vijnë nga një program dhe mund të jenë të gabuara. Nuk janë diagnozë.</p>
        </div>
      </header>

      <section aria-label="Pëlqimi" className="my-4 p-4 rounded-3xl surface text-sm text-white">
        <label className="flex min-h-11 items-center gap-3 font-semibold cursor-pointer">
          <input type="checkbox" className="w-6 h-6 shrink-0 accent-rose-brand" checked={consent} onChange={e=>changeConsent(e.target.checked)}/>
          Lejoj dërgimin e të dhënave për pyetjet e mia
        </label>
        <p className="mt-2 text-xs text-muted">
          Pyetja, dita e ciklit, simptomat dhe humori, ose deri në 31 regjistrime, i dërgohen një shërbimi të jashtëm. Emri, PIN-i dhe shënimet e lira nuk dërgohen vetvetiu.
        </p>
        <details className="mt-2 text-xs text-muted">
          <summary className="min-h-11 flex items-center underline cursor-pointer text-paper">Më shumë për të dhënat</summary>
          <p>Teksti që shkruani vetë mund të përmbajë të dhëna personale. Leja vlen vetëm për këtë bisedë: ndryshimi i datës ose i të dhënave fillon një bisedë të re dhe e kërkon përsëri. Kur e hiqni lejen, kërkesat në pritje ndalen dhe përgjigjet e vonuara fshihen, por të dhënat e dërguara më parë nuk mund të tërhiqen. Shënimet në këtë shfletues nuk varen nga AI. Përmbajtja shëndetësore ende kërkon verifikim.</p>
        </details>
      </section>

      <div className="-mx-4 px-4 mb-4 flex gap-2 overflow-x-auto no-scrollbar">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => { setActiveTab(tab.id); setAiError(''); }}
            aria-pressed={activeTab === tab.id}
            className={`px-3 rounded-xl text-sm font-bold flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
              activeTab === tab.id ? 'bg-lilac-strong text-white shadow-md' : 'bg-white/5 text-muted hover:text-white hover:bg-white/10'
            }`}
          >
            <tab.Icon aria-hidden="true" className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'CHAT' && (
        <div className="flex flex-col h-[480px] surface rounded-3xl shadow-2xl overflow-hidden">
          <div ref={messagesRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map(msg => (
              <div key={msg.id} className={`flex gap-2.5 w-fit max-w-[92%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}>
                <span
                  aria-hidden="true"
                  className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-white shadow-md ${
                    msg.role === 'user' ? 'bg-rose-strong' : 'bg-gradient-to-tr from-lilac-strong to-rose-strong'
                  }`}
                >
                  {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                </span>
                <p
                  className={`min-w-0 rounded-2xl border px-3.5 py-2.5 whitespace-pre-wrap break-words text-sm text-paper shadow-md ${
                    msg.role === 'user' ? 'bg-rose-brand/20 border-rose-brand/40 rounded-tr-none' : 'bg-panel border-white/15 rounded-tl-none'
                  }`}
                >
                  {msg.text}
                </p>
              </div>
            ))}

            {messages.length === 1 && !chatLoading && (
              <div className="ml-10 flex flex-col items-start gap-2">
                {SUGGESTIONS.map(question => (
                  <button
                    key={question}
                    onClick={() => handleSendMessage(question)}
                    className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-lilac/20 hover:border-lilac/40 text-left text-sm text-paper transition cursor-pointer"
                  >
                    {question}
                  </button>
                ))}
              </div>
            )}

            {chatLoading && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted">
                <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" /> Duke pritur përgjigjen…
              </p>
            )}
          </div>

          {error && <div className="px-4 pb-2">{error}</div>}

          <div className="p-3 bg-black/40 border-t border-white/10 flex items-center gap-2">
            <input
              type="text"
              aria-label="Pyetja"
              disabled={chatLoading}
              maxLength={8000}
              value={inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSendMessage()}
              placeholder="Shkruani pyetjen"
              className="min-w-0 flex-1 bg-white/5 border border-white/15 rounded-2xl px-4 text-sm text-white placeholder-muted"
            />
            <button
              onClick={() => handleSendMessage()}
              aria-label="Dërgo"
              disabled={chatLoading || !inputText.trim()}
              className="w-11 h-11 rounded-2xl bg-lilac-strong disabled:bg-white/10 disabled:text-muted text-white flex items-center justify-center transition shrink-0 cursor-pointer"
            >
              <Send aria-hidden="true" className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {page && (
        <section className="surface rounded-3xl p-5 space-y-4">
          <div>
            <h2 className="font-bold text-lg text-white">{page.title}</h2>
            <p className="text-sm text-muted">{page.about}</p>
          </div>
          {error}
          <button
            onClick={page.run}
            disabled={page.loading}
            className="px-5 rounded-xl bg-lilac-strong text-white font-bold text-sm shadow-md disabled:opacity-60 flex items-center gap-2 transition cursor-pointer"
          >
            {page.loading && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
            {page.loading ? 'Duke pritur…' : page.done ? 'Merr një tjetër' : page.button}
          </button>
        </section>
      )}

      {activeTab === 'INSIGHTS' && insight && !insightLoading && (
        <article className="mt-4 surface rounded-3xl p-5 border-lilac/40 shadow-xl space-y-3 text-sm">
          <h3 className="font-bold text-lg text-white">{insight.title}</h3>
          <p>{insight.dailyTip}</p>
          <p className="p-3 rounded-2xl bg-white/5 text-muted">{insight.hormoneStatus}</p>
        </article>
      )}

      {activeTab === 'RECIPES' && recommendations && !recLoading && (
        <div className="mt-4 space-y-4 text-sm">
          {recommendations.recipes.map((rec, idx) => (
            <article key={idx} className="surface rounded-3xl p-5 space-y-2">
              <h3 className="font-bold text-lg text-white">{rec.name}</h3>
              <p className="text-gold">{rec.prepTime}. {rec.benefits}</p>
              <ul className="list-disc pl-5">
                {rec.ingredients.map((ing, i) => <li key={i}>{ing}</li>)}
              </ul>
              <p>{rec.instructions}</p>
            </article>
          ))}
          {recommendations.exercises.map((ex, idx) => (
            <article key={idx} className="surface rounded-3xl p-5 space-y-2">
              <h3 className="font-bold text-lg text-white">{ex.title}</h3>
              <p className="text-lilac">{ex.duration}, intensiteti: {ex.intensity}</p>
              <p>{ex.description}</p>
            </article>
          ))}
        </div>
      )}

      {activeTab === 'ANALYSIS' && analysis && !analysisLoading && (
        <article className="mt-4 surface rounded-3xl p-5 shadow-xl space-y-4 text-sm">
          {analysis.medicalAlert && (
            <p className="p-3 rounded-xl bg-amber-950 text-amber-100">{analysis.medicalAlert}</p>
          )}
          <p>{analysis.summary}</p>
          <div>
            <h3 className="font-bold text-white">Çfarë përsëritet</h3>
            <p className="text-muted">{analysis.patternObserved}</p>
          </div>
          <div>
            <h3 className="font-bold text-white">Këshilla</h3>
            <ul className="list-disc pl-5 space-y-1">
              {analysis.recommendations.map((rec, idx) => <li key={idx}>{rec}</li>)}
            </ul>
          </div>
        </article>
      )}
    </div>
  );
};

// Source changes never inherit consent, conversation or derived output.
export const HenaAiView: React.FC<HenaAiViewProps> = props =>
  <HenaAiSession key={JSON.stringify([props.settings,props.selectedDateStr,props.periodDays])} {...props}/>;

import {loadPeriodDays} from '../utils/storage';
import {createDailySave,DailyEntryConflict} from '../utils/dailyEntry';
import React, { useState, useRef, useEffect } from 'react';
import { X, Thermometer, Activity, Heart, Check, Sparkles } from 'lucide-react';
import { PeriodDay } from '../types';
import { formatToAlbanianDate } from '../utils/cycle';
import { currentLabel, symptomLabels } from '../utils/labels';

interface SymptomLogModalProps {
  selectedDateStr: string;
  existingLog?: PeriodDay;
  onSaveLog: (log: PeriodDay, expected:PeriodDay|null) => unknown;
  onClose: () => void;
}

const MOOD_OPTIONS = [
  '🌸 E qetë',
  '😊 E lumtur',
  '😴 E lodhur',
  '⚡ Nën tension',
  '🩹 Me dhimbje',
  '🥺 E ndjeshme',
  '🔥 Energjike',
  '🌧️ E pikëlluar'
];

const PHYSICAL_SYMPTOMS = [
  'Dhimbje koke',
  'Fryrje barku',
  'Dhimbje menstruale',
  'Puçrra (akne)',
  'Dhimbje shpine',
  'Përzierje',
  'Lodhje fizike',
  'Dëshirë për ëmbëlsira',
  'Dhimbje gjoksi',
  'Pagjumësi'
];

const CERVICAL_MUCUS_OPTIONS = [
  'Nuk ka',
  'I lëngshëm',
  'Kremoz',
  'Si e bardha e vezës (pjellor)',
  'Ngjitës'
];

export const SymptomLogModal: React.FC<SymptomLogModalProps> = ({
  selectedDateStr,
  existingLog,
  onSaveLog,
  onClose
}) => {
  const [flow, setFlow] = useState(existingLog?.flow ?? 0);
  const [pain, setPain] = useState(existingLog?.pain ?? 0);
  const [mood, setMood] = useState(existingLog?.mood ?? '');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>(() => symptomLabels(existingLog?.symptoms ?? ''));
  const [notes, setNotes] = useState(existingLog?.notes ?? '');

  // Biomarkers
  const [bbtTemp, setBbtTemp] = useState<string>(existingLog?.bbtTemp ?? '');
  const [cervicalMucus, setCervicalMucus] = useState<string>(currentLabel(existingLog?.cervicalMucus ?? ''));
  const [sexualActivity, setSexualActivity] = useState<string>(existingLog?.sexualActivity ?? '');
  const [ovulationTest, setOvulationTest] = useState<string>(existingLog?.ovulationTest ?? '');

  const [activeTab, setActiveTab] = useState<'BASIC' | 'BIOMARKERS'>('BASIC');

  const toggleSymptom = (sym: string) => {
    setSelectedSymptoms(prev =>
      prev.includes(sym) ? prev.filter(s => s !== sym) : [...prev, sym]
    );
  };

  const save=useRef(createDailySave());
  const submitBusy=useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus();
      }
    };
  }, []);
  const requestClose = () => {
    const dialog = dialogRef.current;
    if (submitBusy.current || !dialog?.open) return;
    dialog.close();
    onClose();
  };
  const baseline=useRef<PeriodDay|null>(existingLog ? {...existingLog} : null);
  const [latest,setLatest]=useState<{log:PeriodDay|null}|null>(null);
  const loadLatest=()=>{try{setLatest({log:loadPeriodDays().find(d=>d.dateString===selectedDateStr)??null});}catch{setLatest(null);setSaveError('Të dhënat e ruajtura nuk u lexuan. Shënimet tuaja mbeten këtu.');}};
  const adoptLatest=()=>{if(!latest)return;const log=latest.log;baseline.current=log?{...log}:null;setFlow(log?.flow??0);setPain(log?.pain??0);setMood(log?.mood??'');setSelectedSymptoms(symptomLabels(log?.symptoms??''));setNotes(log?.notes??'');setBbtTemp(log?.bbtTemp??'');setCervicalMucus(currentLabel(log?.cervicalMucus??''));setSexualActivity(log?.sexualActivity??'');setOvulationTest(log?.ovulationTest??'');setLatest(null);setSaveError('');};
  const [saveError,setSaveError]=useState('');
  const [saving,setSaving]=useState(false);
  const handleSave = async () => {
    if(submitBusy.current||!dialogRef.current?.open)return;submitBusy.current=true;setSaving(true);setSaveError('');
    try{await save.current({
      dateString: selectedDateStr,
      flow,
      pain,
      mood,
      symptoms: selectedSymptoms.join(','),
      notes,
      bbtTemp,
      cervicalMucus,
      sexualActivity,
      ovulationTest
    },log=>onSaveLog(log,baseline.current));}catch(error){setSaveError(error instanceof DailyEntryConflict ? error.message : 'Ruajtja nuk u konfirmua. Shënimet mbeten këtu. Provoni përsëri; nëse ruajtja është e pasigurt, kontrolloni të dhënat e ringarkuara përpara ndryshimeve të tjera.');}finally{submitBusy.current=false;setSaving(false);}
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="daily-entry-title"
      onCancel={event => { event.preventDefault(); requestClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-3xl border border-white/20 bg-[#18122B] p-6 text-white shadow-2xl max-h-[92vh] overflow-y-auto no-scrollbar backdrop:bg-black/80 backdrop:backdrop-blur-md"
    >
      <fieldset disabled={saving} className="contents">
        <div>
          {/* Header */}
          <div className="flex items-center justify-between mb-3 pb-3 border-b border-white/10">
            <div>
              <h2 id="daily-entry-title" className="font-extrabold text-base text-white flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>Regjistrimi i Ditës</span>
                <span className="px-2 py-0.5 rounded-full text-2xs font-bold bg-[#FF3366]/20 text-[#FF7096]">
                  Ruhet me butonin poshtë
                </span>
              </h2>
              <p className="text-xs text-[#AFA7CD]">
                {formatToAlbanianDate(selectedDateStr)}
              </p>
            </div>
            <button
              disabled={saving} aria-label="Mbyll regjistrimin ditor" onClick={requestClose}
              className="w-11 h-11 shrink-0 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-[#AFA7CD] hover:text-white transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Tab Switcher */}
          <div className="flex bg-white/5 p-1 rounded-2xl mb-4 border border-white/10">
            <button
              onClick={() => setActiveTab('BASIC')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'BASIC'
                  ? 'bg-rose-strong text-white shadow-md'
                  : 'text-[#AFA7CD] hover:text-white'
              }`}
            >
              Simptomat & Fluksi
            </button>
            <button
              onClick={() => setActiveTab('BIOMARKERS')}
              className={`flex-1 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === 'BIOMARKERS'
                  ? 'bg-lilac-strong text-white shadow-md'
                  : 'text-[#AFA7CD] hover:text-white'
              }`}
            >
              Biomarkuesit & Temperatura
            </button>
          </div>

          {activeTab === 'BASIC' ? (
            <div className="space-y-4 animate-fade-in">
              {/* Flow Intensity Slider / Selector */}
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <label className="block text-xs font-bold text-white">
                  Fluksi Menstrual
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: "S'ka", val: 0 },
                    { label: 'Lehtë 🩸', val: 1 },
                    { label: 'Mesatar 🩸🩸', val: 2 },
                    { label: 'Shumë 🩸🩸🩸', val: 3 }
                  ].map(item => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => setFlow(item.val)} aria-pressed={flow === item.val}
                      className={`py-2 px-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        flow === item.val
                          ? 'bg-rose-strong text-white border-transparent shadow-md'
                          : 'bg-white/5 border-white/10 text-[#AFA7CD] hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pain Selector */}
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <label className="block text-xs font-bold text-white">
                  Niveli i Dhimbjes
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: "S'kam", val: 0 },
                    { label: 'Lehtë ⚡', val: 1 },
                    { label: 'Mesatar ⚡⚡', val: 2 },
                    { label: 'Shumë ⚡⚡⚡', val: 3 }
                  ].map(item => (
                    <button
                      key={item.val}
                      type="button"
                      onClick={() => setPain(item.val)} aria-pressed={pain === item.val}
                      className={`py-2 px-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        pain === item.val
                          ? 'bg-lilac-strong text-white border-transparent shadow-md'
                          : 'bg-white/5 border-white/10 text-[#AFA7CD] hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mood Grid */}
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <label className="block text-xs font-bold text-white">
                  Humori & Gjendja Emocionale
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {MOOD_OPTIONS.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMood(m === mood ? '' : m)} aria-pressed={mood === m}
                      className={`py-1.5 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        mood === m
                          ? 'bg-[#FFB800] text-black border-transparent font-bold shadow-md'
                          : 'bg-white/5 border-white/10 text-[#AFA7CD] hover:bg-white/10'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Physical Symptoms */}
              <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <label className="block text-xs font-bold text-white">
                  Simptomat Fizike
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {PHYSICAL_SYMPTOMS.map(sym => {
                    const isSel = selectedSymptoms.includes(sym);
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => toggleSymptom(sym)}
                        className={`py-1.5 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                          isSel
                            ? 'bg-[#FF3366]/20 border-[#FF3366] text-[#FF7096] font-bold'
                            : 'bg-white/5 border-white/10 text-[#AFA7CD] hover:bg-white/10'
                        }`}
                      >
                        {sym}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label htmlFor="daily-notes" className="block text-xs font-bold text-[#AFA7CD] mb-1">
                  Shënime Personale
                </label>
                <textarea id="daily-notes" maxLength={20000}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Shkruani çdo detaj ose ndjesi tjetër..."
                  rows={2}
                  className="w-full p-3 rounded-xl bg-white/5 border border-white/10 text-white text-sm focus:outline-none focus:border-[#FF3366]"
                />
              </div>
            </div>
          ) : (
            /* BIOMARKERS TAB */
            <div className="space-y-4 animate-fade-in">
              {/* Basal Body Temperature */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="daily-temperature" className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Thermometer className="w-4 h-4 text-[#00D2FF]" />
                    Temperatura Bazale e Trupit (°C)
                  </label>
                  <span className="shrink-0 font-extrabold text-sm text-[#00D2FF]">{bbtTemp ? `${bbtTemp} °C` : 'Pa shënuar'}</span>
                </div>
                <input
                  id="daily-temperature" type="number"
                  step="0.1"
                  min="35.0"
                  max="40.0"
                  value={bbtTemp}
                  onChange={e => setBbtTemp(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white/10 border border-white/10 text-white text-sm font-bold focus:outline-none focus:border-[#00D2FF]"
                />
              </div>

              {/* Cervical Mucus Texture */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <label className="block text-xs font-bold text-white">
                  Tekstura e Mukusit Cervikal
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CERVICAL_MUCUS_OPTIONS.map(cm => (
                    <button
                      key={cm}
                      type="button"
                      onClick={() => setCervicalMucus(cm === cervicalMucus ? '' : cm)} aria-pressed={cervicalMucus === cm}
                      className={`py-1.5 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        cervicalMucus === cm
                          ? 'bg-[#00D2FF] text-black border-transparent font-bold shadow-md'
                          : 'bg-white/5 border-white/10 text-[#AFA7CD] hover:bg-white/10'
                      }`}
                    >
                      {cm}
                    </button>
                  ))}
                </div>
              </div>

              {/* Sexual Activity */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <label className="block text-xs font-bold text-white">
                  Aktiviteti Seksual
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'ASNJË', label: 'Asnjë' },
                    { id: 'I_MBROJTUR', label: 'I mbrojtur 🛡️' },
                    { id: 'I_PAMBROJTUR', label: 'I pambrojtur ❤️' }
                  ].map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSexualActivity(item.id)} aria-pressed={sexualActivity === item.id}
                      className={`py-2 px-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        sexualActivity === item.id
                          ? 'bg-rose-strong text-white border-transparent shadow-md'
                          : 'bg-white/5 border-white/10 text-[#AFA7CD] hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ovulation Test Kit Result */}
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2">
                <label className="block text-xs font-bold text-white">
                  Testi i Ovulimit (LH)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'NETESTUAR', label: 'S’kam testuar' },
                    { id: 'POZITIV', label: 'Pozitiv ➕ (Ovulim)' },
                    { id: 'NEGATIV', label: 'Negativ ➖' }
                  ].map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setOvulationTest(item.id)} aria-pressed={ovulationTest === item.id}
                      className={`py-2 px-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        ovulationTest === item.id
                          ? 'bg-[#FFB800] text-black border-transparent shadow-md'
                          : 'bg-white/5 border-white/10 text-[#AFA7CD] hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {saveError && <section className="space-y-2"><p role="alert" className="text-rose-200 text-sm">{saveError}</p><button type="button" onClick={loadLatest} className="min-h-[44px] p-3 rounded-xl bg-white/10">Shfaq versionin e ruajtur pa ndryshuar shënimet</button></section>}
        {latest && <section role="region" aria-label="Versioni i ruajtur" className="space-y-2 p-3 border border-white/20 rounded-xl"><p role="status">Shënimet në formular nuk kanë ndryshuar.</p>{latest.log ? <dl>{Object.entries({Fluksi:latest.log.flow,Dhimbja:latest.log.pain,Humori:latest.log.mood,Simptomat:symptomLabels(latest.log.symptoms).join(', '),Shënimet:latest.log.notes,Temperatura:latest.log.bbtTemp,Mukusi:latest.log.cervicalMucus&&currentLabel(latest.log.cervicalMucus),Aktiviteti:latest.log.sexualActivity,Testi:latest.log.ovulationTest}).map(([label,value])=><div key={label}><dt>{label}</dt><dd className="whitespace-pre-wrap break-words">{value??'Pa shënuar'}</dd></div>)}</dl>:<p>Nuk ka regjistrim të ruajtur për këtë ditë.</p>}<button type="button" onClick={adoptLatest} className="min-h-[44px] p-3 rounded-xl bg-white/10">Zëvendëso shënimet e formularit me versionin e ruajtur</button></section>}
        {/* Buttons */}
        <div className="flex gap-3 pt-4 border-t border-white/10 mt-2">
          <button
            type="button"
            disabled={saving} onClick={requestClose}
            className="flex-1 py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition cursor-pointer"
          >
            Anulo
          </button>
          <button
            type="button"
            disabled={saving} onClick={handleSave}
            className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-rose-strong to-lilac-strong text-white font-extrabold text-xs shadow-lg transition cursor-pointer"
          >
            {saving ? 'Duke ruajtur…' : 'Ruaj Ditën ✨'}
          </button>
        </div>
      </fieldset>
    </dialog>
  );
};

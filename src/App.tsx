import {PrivacyControls} from './components/PrivacyControls';
import {DailyDeleteDialog} from './components/DailyDeleteDialog';
import {DailyEntryConflict} from './utils/dailyEntry';
import React, { useState, useEffect, useRef } from 'react';
import { AppSettings, CyclePeriod, HenaTab, PeriodDay } from './types';
import {
  CyclePeriodConflict,
  DEFAULT_SETTINGS,
  adjustWater,
  deleteCyclePeriod,
  deletePeriodDay,
  loadCyclePeriods,
  loadPeriodDays,
  loadSettings,
  saveCyclePeriod,
  savePeriodDay,
  saveSettings,
  SettingsConflict,
  startPeriodToday
} from './utils/storage';
import { getTodayISO } from './utils/cycle';
import { hashPin, isPlainTextPin } from './utils/pin';
import { SotDashboard } from './components/SotDashboard';
import { KalendariView } from './components/KalendariView';
import { DitariView } from './components/DitariView';
import { KeshillaView } from './components/KeshillaView';
import { HenaAiView } from './components/HenaAiView';
import { HenaBottomNav } from './components/HenaBottomNav';
import { SettingsModal } from './components/SettingsModal';
import { PinLockScreen } from './components/PinLockScreen';
import { OnboardingModal } from './components/OnboardingModal';
import { DoctorReportModal } from './components/DoctorReportModal';

export function App() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [periodDays, setPeriodDays] = useState<PeriodDay[]>([]);
  const [cyclePeriods, setCyclePeriods] = useState<CyclePeriod[]>([]);

  const [currentTab, setCurrentTab] = useState<HenaTab>('SOT');
  const [selectedDateStr, setSelectedDateStr] = useState<string>(getTodayISO());

  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [settingsConflict, setSettingsConflict] = useState<string | null>(null);
  const [settingsRevision, setSettingsRevision] = useState(0);
  const [showOnboardingModal, setShowOnboardingModal] = useState<boolean>(false);
  const [onboardingConflict, setOnboardingConflict] = useState<string | null>(null);
  const [onboardingRevision, setOnboardingRevision] = useState(0);
  const [doctorReportOpener, setDoctorReportOpener] = useState<HTMLButtonElement | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PeriodDay | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [storageError, setStorageError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const waterSaveUncertain = useRef(false);
  // Load everything before exposing a writable screen. Errors preserve stored bytes.
  const reloadSavedData = () => {
   try {
    const days = loadPeriodDays(), cycles = loadCyclePeriods();
    const loadedSettings = loadSettings();
    setSettings(loadedSettings);

    setIsLocked(Boolean(loadedSettings.isPinEnabled && loadedSettings.pinCode));

    setOnboardingConflict(null);
    setShowOnboardingModal(!loadedSettings.isOnboardingCompleted);

    setPeriodDays(days);
    setCyclePeriods(cycles);
    waterSaveUncertain.current = false;
    setStorageError(null);setToastMessage(null);setLoaded(true);
   } catch { setStorageError('Të dhënat nuk u ngarkuan ose ruajtja nuk u konfirmua. Ringarkoni të dhënat e ruajtura përpara se të vazhdoni.');setToastMessage(null); }
  };
  useEffect(reloadSavedData, []);

  // Earlier versions saved the PIN as plain digits. Replace them with a hash of the same PIN.
  useEffect(() => {
    if (!loaded || !isPlainTextPin(settings.pinCode)) return;
    const secure = async () => {
      const pinCode = settings.isPinEnabled ? await hashPin(settings.pinCode) : '';
      saveSettings({ pinCode }, settings);
      setSettings(loadSettings());
    };
    // If it fails, the PIN still works and the next start tries again
    secure().catch(() => console.error('The saved PIN could not be converted.'));
  }, [loaded, settings.pinCode]);

  const guarded = <A extends unknown[]>(action: (...args: A) => boolean | void) => (...args: A) => {
    try { return action(...args) !== false; } catch { setToastMessage(null);setStorageError('Ruajtja nuk u konfirmua. Të dhënat mund të jenë ruajtur pjesërisht. Ringarkoni për të kontrolluar para se të vazhdoni.'); return false; }
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(prev => (prev === msg ? null : prev));
    }, 3500);
  };

  const handleSaveSettings = (newSettings: AppSettings, reviewed: AppSettings) => {
    try {
      saveSettings(newSettings, reviewed);
    } catch (error) {
      if (!(error instanceof SettingsConflict)) throw error;
      setSettingsConflict(error.message);
      return false;
    }
    setSettings(loadSettings());
    setSettingsConflict(null);
    return true;
  };

  const reloadSettingsForm = guarded(() => {
    setSettings(loadSettings());
    setSettingsConflict(null);
    setSettingsRevision(revision => revision + 1);
  });

  const reopenOnboarding = guarded(() => {
    setSettings(loadSettings());
    setOnboardingConflict(null);
    setOnboardingRevision(revision => revision + 1);
    setShowOnboardingModal(true);
  });

  const handleCompleteOnboarding = (updated: Partial<AppSettings>, reviewed: AppSettings) => {
    try {
      saveSettings({...updated, isOnboardingCompleted: true}, reviewed);
    } catch (error) {
      if (!(error instanceof SettingsConflict)) throw error;
      setOnboardingConflict('Profili ka ndryshuar. Drafti juaj nuk u ruajt. Ringarkoni profilin para se të provoni përsëri.');
      return false;
    }
    setSettings(loadSettings());
    setOnboardingConflict(null);
    setShowOnboardingModal(false);
    showToast('Profil u ruajt me sukses! Mirë se vini në Hëna ✨');
    return true;
  };

  const handleSavePeriodDay = (log: PeriodDay, expected:PeriodDay|null) => {
    const updated = savePeriodDay(log,expected);
    setPeriodDays(updated);
    showToast('Ndryshimet te dita u ruajtën me sukses! ✨');
  };

  const handleDeletePeriodDay = (reviewed: PeriodDay) => {
    try {
      setPeriodDays(deletePeriodDay(reviewed.dateString, reviewed));
      showToast('Regjistrimi u fshi me sukses.');
    } catch (error) {
      if (!(error instanceof DailyEntryConflict)) throw error;
      setPeriodDays(loadPeriodDays());
      showToast('Ky regjistrim ka ndryshuar. Kontrolloni të dhënat e ringarkuara përpara se të provoni përsëri.');
    }
  };

  const updateCycleHistory = (mutate: () => CyclePeriod[]) => {
    try {
      setCyclePeriods(mutate());
      setSettings(loadSettings());
      return true;
    } catch (error) {
      if (!(error instanceof CyclePeriodConflict)) throw error;
      setCyclePeriods(loadCyclePeriods());
      setSettings(loadSettings());
      showToast(error.message);
      return false;
    }
  };

  const handleSaveCyclePeriod = (startDate: string, endDate: string | null, reviewed?: CyclePeriod) =>
    updateCycleHistory(() => saveCyclePeriod(startDate, endDate, reviewed));

  const handleDeleteCyclePeriod = (reviewed: CyclePeriod) => {
    if (!updateCycleHistory(() => deleteCyclePeriod(reviewed))) return;
    showToast('Cikli u fshi me sukses.');
  };

  const handleUpdateWater = (waterKey: string, deltaMl: number) => {
    if (waterSaveUncertain.current) return false;
    const saved = guarded(() => setSettings(adjustWater(waterKey, deltaMl)))();
    waterSaveUncertain.current = !saved;
    return saved;
  };

  const handleTogglePeriodStartToday = () => {
    const saved = startPeriodToday(getTodayISO());
    setCyclePeriods(saved.cycles);
    setPeriodDays(saved.days);
    setSettings(loadSettings());
    showToast('Fillimi i periodave u ruajt për sot. Simptomat nuk ndryshuan.');
  };

  const privacyDeleted=()=>{setShowSettingsModal(false);setDoctorReportOpener(null);setCurrentTab('SOT');reloadSavedData();};
  const privacyDeletionError=()=>setStorageError('Fshirja lokale nuk u konfirmua. Shkruani FSHI përsëri për ta përfunduar; mos vazhdoni regjistrimin.');
  if (storageError) return <main className="min-h-screen bg-[#0D0A1A] text-white p-8"><h1>Hëna · Ruajtja lokale</h1><p role="alert">{storageError}</p><p>Asnjë rivendosje automatike. Shënimet ruhen lokalisht pa enkriptim nga aplikacioni.</p><button onClick={reloadSavedData}>Ringarko të dhënat e ruajtura</button><PrivacyControls canExport={!isLocked} onDeleted={privacyDeleted} onDeletionError={privacyDeletionError}/></main>;
  if (!loaded) return <p role="status">Duke ngarkuar të dhënat …</p>;

  if (isLocked) {
    return (
      <PinLockScreen
        savedPin={settings.pinCode}
        onUnlockSuccess={() => setIsLocked(false)}
        onDataDeleted={privacyDeleted}
        onDeletionError={privacyDeletionError}
      />
    );
  }

  return (
    <div className={`min-h-screen bg-[#0D0A1A] text-[#F3F0FF] relative font-sans selection:bg-[#FF3366] selection:text-white ${doctorReportOpener ? 'hena-with-doctor-report' : ''}`}>
      {/* Toast notification overlay */}
      {toastMessage && (
        <div role="status" className="fixed top-5 left-1/2 -translate-x-1/2 z-50 w-max max-w-[calc(100%-2rem)] px-5 py-3 rounded-2xl glass-card border border-[#FF3366]/40 text-white font-bold text-xs shadow-2xl animate-fade-in flex items-center gap-2">
          <span>🌙</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Main Tab Content */}
      <main className="w-full">
        {currentTab === 'SOT' && (
          <SotDashboard
            settings={settings}
            cyclePeriods={cyclePeriods}
            selectedDateStr={selectedDateStr}
            onSelectDate={setSelectedDateStr}
            onOpenSettings={() => { setSettingsConflict(null); setShowSettingsModal(true); }}
            onSaveCyclePeriod={guarded(handleSaveCyclePeriod)}
            onDeleteCyclePeriod={guarded(handleDeleteCyclePeriod)}
            onUpdateWater={handleUpdateWater}
            onTogglePeriodStartToday={guarded(handleTogglePeriodStartToday)}
            onOpenAiTab={() => setCurrentTab('HENA_AI')}
          />
        )}

        {currentTab === 'HENA_AI' && (
          <HenaAiView
            settings={settings}
            selectedDateStr={selectedDateStr}
            periodDays={periodDays}
          />
        )}

        {currentTab === 'KALENDARI' && (
          <KalendariView
            settings={settings}
            cyclePeriods={cyclePeriods}
            periodDays={periodDays}
            selectedDateStr={selectedDateStr}
            onSelectDate={setSelectedDateStr}
            onSaveLog={handleSavePeriodDay}
            onDeleteLog={setPendingDelete}
          />
        )}

        {currentTab === 'DITARI' && (
          <DitariView
            periodDays={periodDays}
            onDeleteLog={setPendingDelete}
            onOpenDoctorReport={setDoctorReportOpener}
          />
        )}

        {currentTab === 'KESHILLA' && <KeshillaView settings={settings} />}
      </main>

      {pendingDelete && (
        <DailyDeleteDialog
          date={pendingDelete.dateString}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            setPendingDelete(null);
            guarded(handleDeletePeriodDay)(pendingDelete);
          }}
        />
      )}

      {/* Bottom Navigation */}
      <HenaBottomNav
        currentTab={currentTab}
        onTabChange={setCurrentTab}
      />

      {/* Onboarding Flow Modal */}
      {showOnboardingModal && (
        <OnboardingModal
          key={onboardingRevision}
          settings={settings}
          conflict={onboardingConflict}
          onReloadProfile={reopenOnboarding}
          onCompleteOnboarding={guarded(handleCompleteOnboarding)}
          onClose={() => {
            setOnboardingConflict(null);
            setShowOnboardingModal(false);
          }}
        />
      )}

      {/* Doctor / Medical PDF Report Modal */}
      {doctorReportOpener && (
        <DoctorReportModal
          settings={settings}
          periodDays={periodDays}
          opener={doctorReportOpener}
          onClose={() => setDoctorReportOpener(null)}
        />
      )}

      {/* Settings Modal */}
      {showSettingsModal && (
        <SettingsModal
          key={settingsRevision}
          settings={settings}
          conflict={settingsConflict}
          onReloadSettings={reloadSettingsForm}
          onPrivacyDeleted={privacyDeleted}
          onPrivacyDeletionError={privacyDeletionError}
          onSaveSettings={guarded(handleSaveSettings)}
          onClose={() => setShowSettingsModal(false)}
          onShowToast={showToast}
          onReopenOnboarding={reopenOnboarding}
        />
      )}
    </div>
  );
}

export default App;

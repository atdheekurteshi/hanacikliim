import {PrivacyControls} from './PrivacyControls';
import React, { useState } from 'react';
import { X } from 'lucide-react';
import { AppSettings } from '../types';
import { hashPin } from '../utils/pin';

interface SettingsModalProps {
  settings: AppSettings;
  onSaveSettings: (newSettings: Partial<AppSettings>, reviewed: AppSettings) => boolean | void;
  conflict: string | null;
  onReloadSettings: () => void;
  onClose: () => void;
  onShowToast: (msg: string) => void;
  onPrivacyDeleted:()=>void;
  onPrivacyDeletionError:()=>void;
  onReopenOnboarding?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onSaveSettings,
  conflict,
  onReloadSettings,
  onClose,
  onShowToast,
  onPrivacyDeleted,
  onPrivacyDeletionError,
  onReopenOnboarding
}) => {
  const [reviewedSettings] = useState(settings);
  const [username, setUsername] = useState(settings.username || 'Vajzë');
  const [cycleLength, setCycleLength] = useState(settings.cycleLength || 28);
  const [periodLength, setPeriodLength] = useState(settings.periodLength || 5);
  const [lastPeriodStart, setLastPeriodStart] = useState(settings.lastPeriodStart);

  // Security Lock state
  const [isPinEnabled, setIsPinEnabled] = useState(settings.isPinEnabled || false);
  const [pinCode, setPinCode] = useState(settings.pinCode || '');
  const [pinInputTemp, setPinInputTemp] = useState('');
  const [isSettingPinStep, setIsSettingPinStep] = useState(false);

  const handleTogglePin = (enabled: boolean) => {
    if (enabled) {
      setIsSettingPinStep(true);
      setPinInputTemp('');
    } else {
      setIsPinEnabled(false);
      setPinCode('');
      setIsSettingPinStep(false);
    }
  };

  const handleConfirmPinCode = async () => {
    if (pinInputTemp.length !== 4) {
      onShowToast('Kodi PIN duhet të ketë 4 shifra.');
      return;
    }
    try {
      setPinCode(await hashPin(pinInputTemp));
    } catch {
      onShowToast('PIN-i nuk u vendos. Provoni përsëri.');
      return;
    }
    setPinInputTemp('');
    setIsPinEnabled(true);
    setIsSettingPinStep(false);
    onShowToast('PIN-i u vendos. Shtypni Ruaj për ta aktivizuar.');
  };

  const handleSave = () => {
    const saved = onSaveSettings({
      username: username.trim() || 'Vajzë',
      cycleLength,
      periodLength,
      lastPeriodStart,
      isPinEnabled,
      pinCode
    }, reviewedSettings);
    if (saved === false) return;
    onShowToast('Cilësimet u ruajtën.');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-md surface rounded-2xl p-6 border border-white/15 max-h-[90vh] overflow-y-auto no-scrollbar">
        {/* Modal Header */}
        <div className="flex items-center justify-between mb-5 pb-3 border-b border-white/10">
          <h2 className="font-bold text-2xl text-white">Cilësimet</h2>
          <button
            onClick={onClose}
            aria-label="Mbyll cilësimet"
            className="w-11 h-11 shrink-0 flex items-center justify-center rounded-full bg-white/5 hover:bg-white/10 text-muted hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {conflict && (
          <div className="mb-4 rounded-xl bg-amber-950 p-3 text-sm text-amber-100">
            <p role="alert">{conflict}</p>
            <button type="button" className="min-h-[44px] py-2 underline" onClick={onReloadSettings}>
              Ringarko cilësimet dhe hiq draftin
            </button>
          </div>
        )}

        <div className="space-y-6">
          {/* User Profile */}
          <div className="space-y-2">
            <label className="block text-sm font-bold text-white">
              Emri juaj
            </label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="Shkruani emrin tuaj"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/20 text-white text-sm"
            />
          </div>

          {/* Cycle Parameters */}
          <div className="space-y-4 pt-2 border-t border-white/10">
            <h3 className="text-base font-bold text-white">
              Cikli
            </h3>

            {/* Cycle Length */}
            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="text-muted">Gjatësia e ciklit</span>
                <span className="font-bold text-white">{cycleLength} ditë</span>
              </div>
              <input
                type="range"
                aria-label="Gjatësia e ciklit"
                min={18}
                max={45}
                value={cycleLength}
                onChange={e => setCycleLength(Number(e.target.value))}
                className="w-full accent-rose-brand cursor-pointer"
              />
              <div className="flex justify-between text-xs text-muted mt-0.5">
                <span>18 ditë</span>
                <span>45 ditë</span>
              </div>
            </div>

            {/* Period Length */}
            <div>
              <div className="flex justify-between items-center text-xs mb-1">
                <span className="text-muted">Sa ditë zgjasin menstruacionet</span>
                <span className="font-bold text-white">{periodLength} ditë</span>
              </div>
              <input
                type="range"
                aria-label="Kohëzgjatja e menstruacioneve"
                min={2}
                max={10}
                value={periodLength}
                onChange={e => setPeriodLength(Number(e.target.value))}
                className="w-full accent-rose-brand cursor-pointer"
              />
              <div className="flex justify-between text-xs text-muted mt-0.5">
                <span>2 ditë</span>
                <span>10 ditë</span>
              </div>
            </div>

            {/* Last Period Start */}
            <div>
              <label className="block text-xs font-bold text-muted mb-1">
                Dita e parë e menstruacioneve të fundit
              </label>
              <input
                type="date"
                aria-label="Dita e parë e menstruacioneve të fundit"
                value={lastPeriodStart}
                onChange={e => setLastPeriodStart(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/20 text-white text-sm"
              />
            </div>
          </div>

          {/* PIN Security */}
          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-white">
                  Kodi PIN
                </h3>
                <p className="text-xs text-muted">
                  Kërko 4 shifra sa herë hapet Hëna.
                </p>
              </div>

              <label className="shrink-0 p-2.5 -my-2.5 -mr-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label="Kodi PIN"
                  checked={isPinEnabled}
                  onChange={e => handleTogglePin(e.target.checked)}
                  className="w-6 h-6 shrink-0 accent-rose-brand cursor-pointer"
                />
              </label>
            </div>

            {isSettingPinStep && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-white">
                  PIN-i i ri, 4 shifra
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    maxLength={4}
                    value={pinInputTemp}
                    onChange={e => setPinInputTemp(e.target.value.replace(/\D/g, ''))}
                    aria-label="PIN-i i ri, 4 shifra"
                    inputMode="numeric"
                    className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/20 text-base text-white"
                  />
                  <button
                    type="button"
                    onClick={handleConfirmPinCode}
                    className="px-4 py-2 rounded-xl bg-rose-strong text-white font-bold text-xs cursor-pointer"
                  >
                    Konfirmo
                  </button>
                </div>
              </div>
            )}
          </div>

          {onReopenOnboarding && (
            <div className="pt-4 border-t border-white/10 flex items-center justify-between gap-3">
              <p className="text-sm text-white">Kaloni përsëri hapat e fillimit</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReopenOnboarding();
                }}
                className="shrink-0 px-4 rounded-xl border border-white/20 hover:bg-white/5 text-white font-semibold text-sm cursor-pointer"
              >
                Hap konfigurimin
              </button>
            </div>
          )}

          <PrivacyControls onDeleted={onPrivacyDeleted} onDeletionError={onPrivacyDeletionError}/>
          {/* Action buttons */}
          <div className="flex gap-3 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition cursor-pointer"
            >
              Anulo
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="flex-1 py-3 rounded-xl bg-rose-strong hover:bg-rose-strong/90 text-white font-bold text-xs transition cursor-pointer"
            >
              Ruaj cilësimet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

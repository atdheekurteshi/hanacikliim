import React, { useRef, useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Emoji, PICTURES } from './Emoji';
import { AppSettings } from '../types';
import { getTodayISO } from '../utils/cycle';
import { DEFAULT_SETTINGS } from '../utils/storage';
import { hashPin } from '../utils/pin';

interface OnboardingModalProps {
  settings: AppSettings;
  conflict: string | null;
  onReloadProfile: () => void;
  onCompleteOnboarding: (updatedSettings: Partial<AppSettings>, reviewed: AppSettings) => void;
  onClose?: () => void;
}

const STEPS = 3;
const FIELD = 'w-full px-3 py-2.5 rounded-xl bg-white/5 border border-white/20 text-white text-base';

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  settings,
  onCompleteOnboarding,
  conflict,
  onReloadProfile,
  onClose
}) => {
  const [step, setStep] = useState<number>(1);

  const reviewed = useRef(settings).current;

  const [username, setUsername] = useState(settings.username === DEFAULT_SETTINGS.username ? '' : settings.username);
  const [cycleLength, setCycleLength] = useState<number>(settings.cycleLength || 28);
  const [periodLength, setPeriodLength] = useState<number>(settings.periodLength || 5);
  const [lastPeriodStart, setLastPeriodStart] = useState<string>(settings.lastPeriodStart);
  const [knowsLastPeriod, setKnowsLastPeriod] = useState<boolean>(true);

  const [enablePin, setEnablePin] = useState<boolean>(settings.isPinEnabled);
  const [pinCode, setPinCode] = useState<string>('');
  const [pinError, setPinError] = useState<string>('');
  const finishing = useRef(false);

  const keepsSavedPin = reviewed.isPinEnabled && !pinCode;
  const validPin = !enablePin || keepsSavedPin || pinCode.length === 4;

  const handleFinish = async () => {
    if (!validPin || conflict || finishing.current) return;
    let savedPin = '';
    if (enablePin) {
      finishing.current = true;
      try {
        savedPin = keepsSavedPin ? reviewed.pinCode : await hashPin(pinCode);
      } catch {
        setPinError('PIN-i nuk u ruajt. Provoni përsëri ose vazhdoni pa PIN.');
        return;
      } finally {
        finishing.current = false;
      }
    }
    onCompleteOnboarding({
      username: username.trim() || DEFAULT_SETTINGS.username,
      cycleLength,
      periodLength,
      // Without a date nothing is predicted, so an unknown one is saved as unknown.
      lastPeriodStart: knowsLastPeriod ? lastPeriodStart : '',
      isPinEnabled: enablePin,
      pinCode: savedPin
    }, reviewed);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-4">
      <div role="dialog" aria-label="Konfigurimi" className="w-full max-w-md surface rounded-3xl p-6 shadow-2xl relative overflow-hidden max-h-[92vh] flex flex-col justify-between">
        <div aria-hidden="true" className="absolute -left-10 -top-10 w-36 h-36 rounded-full bg-rose-brand/20 blur-3xl pointer-events-none" />
        <div aria-hidden="true" className="absolute -right-10 -bottom-10 w-36 h-36 rounded-full bg-lilac/20 blur-3xl pointer-events-none" />
        <div className="min-h-0 overflow-y-auto no-scrollbar relative -mx-1 px-1">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-lilac">Hapi {step} nga {STEPS}</span>
            {onClose && (
              <button
                onClick={onClose}
                className="shrink-0 pl-3 text-xs text-muted hover:text-white transition cursor-pointer"
              >
                Mbyll
              </button>
            )}
          </div>

          <div aria-hidden="true" className="h-1.5 mb-6 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-brand via-lilac to-gold transition-all duration-300"
              style={{ width: `${(step / STEPS) * 100}%` }}
            />
          </div>

          {step === 1 && (
            <div>
              <div className="w-16 h-16 mx-auto mb-4 rounded-3xl bg-gradient-to-tr from-rose-brand to-lilac flex items-center justify-center text-3xl shadow-xl">
                <Emoji symbol={PICTURES.moon} />
              </div>
              <h2 className="text-2xl font-bold text-white text-center">Mirë se vini në Hëna</h2>
              <p className="mt-2 text-sm text-muted text-center">
                Shënoni menstruacionet dhe simptomat, dhe shihni kur priten të ardhshmet.
              </p>

              <label htmlFor="setup-name" className="block mt-6 mb-1.5 text-sm font-semibold text-white">
                Si t'ju quajmë?
              </label>
              <input
                id="setup-name"
                type="text"
                aria-label="Emri juaj"
                maxLength={80}
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="Emri juaj"
                className={FIELD}
              />

              <div className="mt-6 p-4 rounded-2xl bg-white/5 border border-emerald-500/30">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                  <ShieldCheck aria-hidden="true" className="w-4 h-4 shrink-0" />
                  Ku ruhen të dhënat
                </h3>
              <p className="mt-1 text-xs text-muted">
                Shënimet ruhen në këtë shfletues pa enkriptim nga aplikacioni. PIN-i kufizon pamjen, por nuk enkripton të dhënat. Funksionet AI mund të dërgojnë të dhëna te shërbime të jashtme kur përdoren. Përdorni vetëm të dhëna prove deri në përfundimin e kontrollit të privatësisë.
              </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h2 className="text-2xl font-bold text-white text-center">Cikli juaj</h2>
              <p className="mt-2 text-sm text-muted text-center">
                Parashikimi llogaritet nga këto të dhëna. Mund t'i ndryshoni më vonë te cilësimet.
              </p>

              <div className="mt-6">
                <label htmlFor="setup-last-period" className="block text-sm font-semibold text-white mb-1.5">
                  Dita e parë e menstruacioneve të fundit
                </label>
                {knowsLastPeriod ? (
                  <input
                    id="setup-last-period"
                    type="date"
                    aria-label="Menstruacionet e fundit"
                    max={getTodayISO()}
                    value={lastPeriodStart}
                    onChange={e => setLastPeriodStart(e.target.value)}
                    className={FIELD}
                  />
                ) : (
                  <p className="text-sm text-muted">
                    S'ka problem. Parashikimi fillon kur të shënoni menstruacionet e ardhshme.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setKnowsLastPeriod(!knowsLastPeriod)}
                  className="text-sm text-rose-soft underline cursor-pointer"
                >
                  {knowsLastPeriod ? 'Nuk e mbaj mend' : 'Vendos datën'}
                </button>
              </div>

              <div className="mt-4">
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-semibold text-white">Gjatësia e ciklit</span>
                  <span className="font-bold text-rose-soft">{cycleLength} ditë</span>
                </div>
                <input
                  type="range"
                  aria-label="Gjatësia e ciklit"
                  aria-valuetext={`${cycleLength} ditë`}
                  min={18}
                  max={45}
                  value={cycleLength}
                  onChange={e => setCycleLength(Number(e.target.value))}
                  className="w-full accent-rose-brand cursor-pointer"
                />
                <p className="text-xs text-muted">Nga dita e parë e menstruacioneve te dita e parë e të ardhshmeve.</p>
              </div>

              <div className="mt-5">
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-semibold text-white">Sa ditë zgjasin menstruacionet</span>
                  <span className="shrink-0 font-bold text-rose-soft">{periodLength} ditë</span>
                </div>
                <input
                  type="range"
                  aria-label="Kohëzgjatja e menstruacioneve"
                  aria-valuetext={`${periodLength} ditë`}
                  min={2}
                  max={10}
                  value={periodLength}
                  onChange={e => setPeriodLength(Number(e.target.value))}
                  className="w-full accent-rose-brand cursor-pointer"
                />
              </div>
            </div>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-2xl font-bold text-white text-center">Kodi PIN</h2>
              <p className="mt-2 text-sm text-muted text-center">
                Nëse e përdorni telefonin edhe me të tjerë, Hëna mund të kërkojë një kod sa herë hapet. Ky hap nuk është i detyrueshëm.
              </p>

              <label className="mt-6 min-h-11 flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-sm font-semibold text-white">Kërko PIN me 4 shifra</span>
                <input
                  type="checkbox"
                  aria-label="Kërko PIN me 4 shifra"
                  checked={enablePin}
                  onChange={e => setEnablePin(e.target.checked)}
                  className="w-6 h-6 shrink-0 accent-rose-brand cursor-pointer"
                />
              </label>

              {enablePin && (
                <>
                  <input
                    type="password"
                    inputMode="numeric"
                    aria-label="Kodi PIN"
                    maxLength={4}
                    value={pinCode}
                    onChange={e => setPinCode(e.target.value.replace(/\D/g, ''))}
                    placeholder={reviewed.isPinEnabled ? 'PIN-i i ruajtur' : '4 shifra'}
                    className={`${FIELD} mt-2`}
                  />
                  <p className="mt-2 text-xs text-muted">Mbajeni mend: PIN-i i harruar nuk mund të rikthehet.</p>
                </>
              )}
            </div>
          )}
        </div>

        {pinError && <p role="alert" className="mt-3 text-sm">{pinError}</p>}

        {conflict && (
          <div className="mt-3 space-y-2 text-sm">
            <p role="alert">{conflict}</p>
            <button type="button" onClick={onReloadProfile} className="min-h-11 rounded-xl border border-white/30 px-3">
              Ringarko profilin dhe hiq draftin
            </button>
          </div>
        )}

        <div className="shrink-0 relative flex gap-3 pt-5">
          {step > 1 && (
            <button
              onClick={() => setStep(step - 1)}
              className="px-5 rounded-2xl bg-white/10 hover:bg-white/15 text-white font-semibold text-sm transition cursor-pointer"
            >
              Mbrapa
            </button>
          )}
          <button
            onClick={step < STEPS ? () => setStep(step + 1) : handleFinish}
            disabled={step === STEPS && (!validPin || !!conflict)}
            className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-rose-strong to-lilac-strong text-white font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
          >
            {step < STEPS ? 'Vazhdo' : 'Përfundo'}
            {step < STEPS && <ArrowRight aria-hidden="true" className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { Delete, RotateCcw } from 'lucide-react';
import { loadPinAttempts, recordWrongPin, savePinAttempts, verifyPin } from '../utils/pin';
import { PrivacyControls } from './PrivacyControls';

interface PinLockScreenProps {
  savedPin: string;
  onUnlockSuccess: () => void;
  onDataDeleted: () => void;
  onDeletionError: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  savedPin,
  onUnlockSuccess,
  onDataDeleted,
  onDeletionError
}) => {
  const [pinDigits, setPinDigits] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [showHelp, setShowHelp] = useState(false);

  const [attempts, setAttempts] = useState(loadPinAttempts());
  const [now, setNow] = useState(Date.now());

  const secondsLeft = Math.max(0, Math.ceil((attempts.waitUntil - now) / 1000));
  const isWaiting = secondsLeft > 0;

  useEffect(() => {
    if (!isWaiting) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [isWaiting]);

  const checkPin = async (pin: string) => {
    let isCorrect;
    try {
      isCorrect = await verifyPin(pin, savedPin);
    } catch {
      setPinDigits([]);
      setErrorMsg('Kodi PIN nuk u kontrollua. Provoni përsëri.');
      return;
    }

    const updated = isCorrect ? { failed: 0, waitUntil: 0 } : recordWrongPin(attempts);
    savePinAttempts(updated);
    if (isCorrect) {
      onUnlockSuccess();
      return;
    }
    setAttempts(updated);
    setNow(Date.now());
    setPinDigits([]);
    setErrorMsg('Kodi PIN është i pasaktë. Provoni përsëri.');
  };

  // Four digits stay on screen while they are checked, and block further input until then
  const isChecking = pinDigits.length === 4;

  const handleKeyPress = async (digit: string) => {
    if (isChecking || isWaiting) return;
    const updated = [...pinDigits, digit];
    setPinDigits(updated);
    setErrorMsg('');
    if (updated.length === 4) await checkPin(updated.join(''));
  };

  const handleDelete = () => {
    if (isChecking) return;
    setPinDigits(prev => prev.slice(0, -1));
    setErrorMsg('');
  };

  const handleClear = () => {
    if (isChecking) return;
    setPinDigits([]);
    setErrorMsg('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0D0A1A] overflow-y-auto p-6 text-white">
      <div className="min-h-full mx-auto justify-center flex flex-col items-center max-w-sm w-full">
        {/* Logo Icon */}
        <div className="w-16 h-16 rounded-3xl bg-[#FF3366]/20 border border-[#FF3366]/40 flex items-center justify-center text-3xl mb-4 luminous-glow-rose">
          🌙
        </div>

        <h1 className="font-bold text-2xl mb-1 text-white">Hëna · Kodi PIN</h1>
        <p className="text-xs text-[#AFA7CD] text-center mb-8">
          Vendosni PIN-in 4-shifror për të hapur Hënën në këtë shfletues.
        </p>

        {/* 4 PIN Dots */}
        <div aria-hidden="true" className="flex items-center gap-4 mb-8">
          {[0, 1, 2, 3].map(idx => {
            const isFilled = idx < pinDigits.length;
            return (
              <div
                key={idx}
                className={`w-4 h-4 rounded-full transition-all duration-200 ${
                  isFilled
                    ? 'bg-[#FF3366] scale-125 shadow-lg luminous-glow-rose'
                    : 'bg-white/10 border border-white/20'
                }`}
              />
            );
          })}
        </div>

        <p role="status" className="sr-only">Shifra të futura: {pinDigits.length} nga 4.</p>
        {isWaiting && (
          <p className="text-xs text-rose-400 font-bold mb-2">Provoni përsëri pas {secondsLeft} sekondash.</p>
        )}
        {errorMsg && (
          <p role="alert" className="text-xs text-rose-400 font-bold mb-6">
            {errorMsg}
          </p>
        )}

        {/* Keypad Grid */}
        <div className="grid grid-cols-3 gap-4 w-full max-w-xs">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(num => (
            <button
              type="button"
              key={num}
              onClick={() => handleKeyPress(num)}
              className="w-16 h-16 rounded-2xl glass-card font-bold text-xl text-white flex items-center justify-center hover:bg-white/15 active:scale-95 transition mx-auto cursor-pointer"
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClear}
            className="w-16 h-16 rounded-2xl glass-card font-bold text-xs text-[#AFA7CD] flex items-center justify-center hover:bg-white/15 active:scale-95 transition mx-auto cursor-pointer"
            aria-label="Pastro kodin PIN"
          >
            <RotateCcw aria-hidden="true" className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => handleKeyPress('0')}
            className="w-16 h-16 rounded-2xl glass-card font-bold text-xl text-white flex items-center justify-center hover:bg-white/15 active:scale-95 transition mx-auto cursor-pointer"
          >
            0
          </button>

          <button
            type="button"
            onClick={handleDelete}
            className="w-16 h-16 rounded-2xl glass-card font-bold text-xs text-rose-400 flex items-center justify-center hover:bg-white/15 active:scale-95 transition mx-auto cursor-pointer"
            aria-label="Fshij shifrën e fundit"
          >
            <Delete aria-hidden="true" className="w-5 h-5" />
          </button>
        </div>

        <button
          type="button"
          aria-expanded={showHelp}
          onClick={() => setShowHelp(shown => !shown)}
          className="mt-6 px-4 text-sm text-[#AFA7CD] underline cursor-pointer"
        >
          E harrova PIN-in
        </button>
        {showHelp && (
          <div className="mt-2 w-full space-y-3">
            <p className="text-sm leading-relaxed">
              PIN-i nuk mund të rikthehet dhe Hëna nuk ka një kopje të tij. Nëse nuk ju kujtohet, mënyra e vetme
              për ta hapur përsëri Hënën është të fshini të dhënat dhe të filloni nga e para.
            </p>
            <PrivacyControls canExport={false} onDeleted={onDataDeleted} onDeletionError={onDeletionError} />
          </div>
        )}
      </div>
    </div>
  );
};

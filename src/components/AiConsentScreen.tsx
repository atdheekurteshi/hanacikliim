import React, { useState } from 'react';
import { Sparkles, ShieldAlert, Check, Info } from 'lucide-react';

interface AiConsentScreenProps {
  onAccept: () => void;
}

/**
 * Shown before any Hëna AI feature can run. No request is sent to the AI
 * service until the user has explicitly agreed here. Consent can be withdrawn
 * at any time in Settings.
 */
export const AiConsentScreen: React.FC<AiConsentScreenProps> = ({ onAccept }) => {
  const [checked, setChecked] = useState(false);

  return (
    <div className="glass-card rounded-3xl p-5 border border-white/10 space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-[#A88BFF]" />
        <h2 className="text-base font-extrabold text-white">Para se të përdorni Hëna AI</h2>
      </div>

      <p className="text-xs text-[#AFA7CD] leading-relaxed">
        Veçoritë e Hëna AI funksionojnë duke dërguar disa nga të dhënat tuaja te Google Gemini,
        një shërbim i inteligjencës artificiale i ofruar nga Google. Pa pëlqimin tuaj, asgjë nuk dërgohet.
      </p>

      <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2">
        <div className="flex items-center gap-2 text-white font-bold text-xs">
          <Info className="w-4 h-4 shrink-0 text-[#00D2FF]" />
          <span>Çfarë dërgohet te Google</span>
        </div>
        <ul className="text-[11px] text-[#AFA7CD] leading-relaxed list-disc pl-5 space-y-1">
          <li>Emri që keni zgjedhur, dita dhe faza e ciklit.</li>
          <li>Simptomat, humori dhe sasia e ujit për ditën e zgjedhur.</li>
          <li>Mesazhet që shkruani dhe fotot që ngarkoni në bisedë.</li>
          <li>
            Te "Analiza", historiku i ditarit: prurja, dhimbja, simptomat, shënimet, temperatura (BBT),
            mukusi, testet e ovulacionit dhe aktiviteti seksual.
          </li>
        </ul>
      </div>

      <div className="p-3.5 rounded-2xl bg-white/5 border border-amber-400/30 space-y-1.5">
        <div className="flex items-center gap-2 text-amber-300 font-bold text-xs">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>Të rëndësishme</span>
        </div>
        <p className="text-[11px] text-[#AFA7CD] leading-relaxed">
          Të dhënat përpunohen nga Google sipas kushteve të tij. Përgjigjet e AI mund të jenë të pasakta
          dhe nuk janë këshillë mjekësore. Për çdo shqetësim shëndetësor, konsultohuni me mjekun.
          Mund ta tërhiqni pëlqimin në çdo kohë te Cilësimet.
        </p>
      </div>

      <label className="flex items-start gap-2 cursor-pointer text-xs text-white">
        <input
          type="checkbox"
          checked={checked}
          onChange={e => setChecked(e.target.checked)}
          className="mt-0.5 w-4 h-4 accent-[#A88BFF] cursor-pointer"
        />
        <span>
          E kuptoj dhe pranoj që të dhënat e mësipërme të dërgohen te Google Gemini kur përdor Hëna AI.
        </span>
      </label>

      <button
        type="button"
        disabled={!checked}
        onClick={onAccept}
        className="w-full py-3 rounded-2xl bg-[#A88BFF] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Check className="w-4 h-4" />
        Pranoj dhe vazhdo
      </button>

      <p className="text-[11px] text-[#AFA7CD] text-center">
        Nëse nuk pranoni, të gjitha veçoritë e tjera të Hënës funksionojnë njësoj.
      </p>
    </div>
  );
};

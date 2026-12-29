import React from 'react';
import { Minus } from 'lucide-react';
import { AppSettings } from '../types';

interface WaterTrackerCardProps {
  selectedDateStr: string;
  settings: AppSettings;
  onUpdateWater: (waterKey: string, deltaMl: number) => void;
}

export const WaterTrackerCard: React.FC<WaterTrackerCardProps> = ({
  selectedDateStr,
  settings,
  onUpdateWater
}) => {
  const waterKey = `water_ml_${selectedDateStr}`;
  const loggedWater = Number(settings[waterKey]) || 0;
  const targetWater = 2000;
  const progress = Math.min(1, Math.max(0, loggedWater / targetWater));

  return (
    <section className="w-full mt-8 mb-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-bold text-lg text-white">Uji</h3>
        <div role="status" className="shrink-0 whitespace-nowrap text-sm text-water font-semibold">
          {loggedWater} / {targetWater} ml
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden mt-2 mb-3">
        <div className="h-full bg-water transition-all duration-300" style={{ width: `${progress * 100}%` }} />
      </div>

      <div className="flex items-center gap-2">
        {[250, 500].map(ml => (
          <button
            key={ml}
            onClick={() => onUpdateWater(waterKey, ml)}
            className="flex-1 rounded-xl border border-white/15 hover:bg-white/5 text-paper font-semibold text-sm transition cursor-pointer"
          >
            +{ml} ml
          </button>
        ))}

        {loggedWater > 0 && (
          <button
            onClick={() => onUpdateWater(waterKey, -250)}
            className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl border border-white/15 hover:bg-white/5 text-muted transition cursor-pointer"
            aria-label="Hiq 250 ml"
          >
            <Minus aria-hidden="true" className="w-5 h-5" />
          </button>
        )}
      </div>
    </section>
  );
};

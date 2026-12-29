import React from 'react';
import { Minus } from 'lucide-react';
import { AppSettings } from '../types';
import { Emoji, PICTURES } from './Emoji';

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
    <div className="w-full surface rounded-3xl p-5 shadow-lg border border-water/20 my-3 transition-all">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 shrink-0 rounded-full bg-water/15 flex items-center justify-center text-lg">
            <Emoji symbol={PICTURES.water} />
          </div>
          <h3 className="font-bold text-base text-paper">Uji</h3>
        </div>

        <div role="status" className="shrink-0 whitespace-nowrap px-3 py-1 rounded-xl bg-water/15 border border-water/30 text-water font-bold text-xs">
          {loggedWater} / {targetWater} ml
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-3 rounded-full bg-white/10 overflow-hidden mb-4">
        <div
          className="h-full rounded-full bg-gradient-to-r from-water to-[#0088FF] transition-all duration-300"
          style={{ width: `${progress * 100}%` }}
        />
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => onUpdateWater(waterKey, 250)}
          className="flex-1 py-2 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#7FB2FF] font-bold text-xs transition flex items-center justify-center gap-1 cursor-pointer"
        >
          +250 ml
        </button>

        <button
          onClick={() => onUpdateWater(waterKey, 500)}
          className="flex-1 py-2 rounded-xl bg-[#3B82F6]/15 hover:bg-[#3B82F6]/25 text-[#7FB2FF] font-bold text-xs transition flex items-center justify-center gap-1 cursor-pointer"
        >
          +500 ml
        </button>

        {loggedWater > 0 && (
          <button
            onClick={() => onUpdateWater(waterKey, -250)}
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-muted hover:text-white transition cursor-pointer"
            aria-label="Hiq 250 ml"
          >
            <Minus aria-hidden="true" className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};

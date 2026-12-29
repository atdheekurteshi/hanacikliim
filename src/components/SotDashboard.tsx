import React from 'react';
import { ChevronRight, Settings } from 'lucide-react';
import { AppSettings, CyclePeriod, PeriodDay } from '../types';
import {
  formatISODate,
  formatToAlbanianDate,
  getCycleState,
  getTodayISO,
  parseISODate,
  ALBANIAN_DAYS_SHORT
} from '../utils/cycle';
import { IFMoonPhaseCanvas } from './IFMoonPhaseCanvas';
import { WaterTrackerCard } from './WaterTrackerCard';
import { CycleLoggingComponent } from './CycleLoggingComponent';

interface SotDashboardProps {
  settings: AppSettings;
  cyclePeriods: CyclePeriod[];
  selectedDateStr: string;
  onSelectDate: (dateStr: string) => void;
  onOpenSettings: () => void;
  onSaveCyclePeriod: (startDate: string, endDate: string | null, reviewed?: CyclePeriod) => boolean | void;
  onDeleteCyclePeriod: (reviewed: CyclePeriod) => boolean | void;
  onUpdateWater: (waterKey: string, deltaMl: number) => void;
  onTogglePeriodStartToday: () => void;
  onOpenAiTab?: () => void;
}

export const SotDashboard: React.FC<SotDashboardProps> = ({
  settings,
  cyclePeriods,
  selectedDateStr,
  onSelectDate,
  onOpenSettings,
  onSaveCyclePeriod,
  onDeleteCyclePeriod,
  onUpdateWater,
  onTogglePeriodStartToday,
  onOpenAiTab
}) => {
  const todayISO = getTodayISO();
  const selectedDate = parseISODate(selectedDateStr);
  const cycleState = getCycleState(selectedDateStr, settings);

  // Generate 11 dates strip (-4..+6 days around today)
  const dateStrip = React.useMemo(() => {
    const dates: string[] = [];
    const base = parseISODate(todayISO);
    for (let i = -4; i <= 6; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      dates.push(formatISODate(d));
    }
    return dates;
  }, [todayISO]);

  const hasCycle = cycleState.cycleDay > 0;
  const inDays = (days: number) => (days === 0 ? 'Sot' : days === 1 ? 'Pas 1 dite' : `Pas ${days} ditësh`);

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-5 pb-28">
      <header className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h1 className="font-bold text-2xl text-white">
            {selectedDateStr === todayISO ? 'Sot' : formatToAlbanianDate(selectedDateStr)}
          </h1>
          <p className="text-xs text-muted">
            {selectedDateStr === todayISO ? formatToAlbanianDate(selectedDateStr) : 'Dita e zgjedhur'}
          </p>
        </div>

        <button
          onClick={onOpenSettings}
          className="w-11 h-11 -mr-2 shrink-0 rounded-full flex items-center justify-center text-muted hover:text-white hover:bg-white/10 transition cursor-pointer"
          aria-label="Cilësimet"
        >
          <Settings className="w-6 h-6" />
        </button>
      </header>

      {/* Horizontal Date Strip */}
      <div className="-mx-4 px-4 flex gap-1 overflow-x-auto no-scrollbar py-1">
        {dateStrip.map(dStr => {
          const isSelected = dStr === selectedDateStr;
          const isToday = dStr === todayISO;
          const stateForDate = getCycleState(dStr, settings);
          const dObj = parseISODate(dStr);

          return (
            <button
              key={dStr}
              onClick={() => onSelectDate(dStr)}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              className={`min-w-[52px] py-2 px-1 rounded-xl flex flex-col items-center justify-center transition cursor-pointer ${
                isSelected
                  ? 'bg-paper text-ink'
                  : isToday
                  ? 'bg-white/10 text-white'
                  : 'text-muted hover:bg-white/5'
              }`}
            >
              <span className="text-xs">{ALBANIAN_DAYS_SHORT[dObj.getDay()]}</span>
              <span className="font-bold text-base my-0.5">{dObj.getDate()}</span>
              {hasCycle && (
                <span
                  className={`w-2 h-2 rounded-full ${isSelected ? 'ring-1 ring-ink/50' : ''}`}
                  style={{ backgroundColor: stateForDate.colorHex }}
                />
              )}
            </button>
          );
        })}
      </div>

      {selectedDateStr !== todayISO && (
        <button
          onClick={() => onSelectDate(todayISO)}
          className="text-xs font-bold text-rose-soft underline mt-1 cursor-pointer"
        >
          Kthehu te e sotmja
        </button>
      )}

      {/* Where the selected day falls in the cycle */}
      <section aria-label="Gjendja e ciklit" className="mt-6 mb-8">
        <div className="flex items-center gap-5">
          <IFMoonPhaseCanvas
            cycleDay={cycleState.cycleDay}
            cycleLength={settings.cycleLength}
            phaseColor={cycleState.colorHex}
          />
          <div>
            <h2 className={`font-bold text-white leading-tight ${hasCycle ? 'text-4xl' : 'text-2xl'}`}>
              {hasCycle ? `Dita ${cycleState.cycleDay}` : 'Ende pa të dhëna'}
            </h2>
            {hasCycle && (
              <p className="mt-1 font-semibold" style={{ color: cycleState.colorHex }}>
                {cycleState.phaseName}
              </p>
            )}
          </div>
        </div>

        <p className="mt-4 text-sm text-muted">{cycleState.phaseDescription}</p>

        {hasCycle && (
          <dl className="mt-4 divide-y divide-white/10 border-y border-white/10">
            <div className="py-3 flex items-baseline justify-between gap-4">
              <dt className="text-sm text-muted">Menstruacionet e ardhshme</dt>
              <dd className="text-right">
                <span className="block font-bold text-white">{inDays(cycleState.nextPeriodDaysLeft)}</span>
                <span className="block text-xs text-muted">
                  {cycleState.nextPeriodDateFormatted.split(', ')[1] || cycleState.nextPeriodDateFormatted}
                </span>
              </dd>
            </div>
            <div className="py-3 flex items-baseline justify-between gap-4">
              <dt className="text-sm text-muted">Ovulimi i parashikuar</dt>
              <dd className="text-right">
                <span className="block font-bold text-white">{inDays(cycleState.ovulationDayLeft)}</span>
                {cycleState.isFertile && <span className="block text-xs text-gold">Ditë pjellore</span>}
              </dd>
            </div>
          </dl>
        )}
      </section>

      <CycleLoggingComponent
        cyclePeriods={cyclePeriods}
        onStartToday={onTogglePeriodStartToday}
        onSaveCyclePeriod={onSaveCyclePeriod}
        onDeleteCyclePeriod={onDeleteCyclePeriod}
      />

      <WaterTrackerCard
        selectedDateStr={selectedDateStr}
        settings={settings}
        onUpdateWater={onUpdateWater}
      />

      {onOpenAiTab && (
        <button
          type="button"
          onClick={onOpenAiTab}
          className="w-full py-4 flex items-center justify-between gap-3 text-left border-t border-white/10 cursor-pointer"
        >
          <span>
            <span className="block font-bold text-white">Keni një pyetje për ciklin?</span>
            <span className="block text-xs text-muted">Pyesni Hëna AI. Asgjë nuk dërgohet pa lejen tuaj.</span>
          </span>
          <ChevronRight aria-hidden="true" className="w-5 h-5 shrink-0 text-muted" />
        </button>
      )}
    </div>
  );
};

import React from 'react';
import { Calendar as CalendarIcon, ChevronRight, Info, Settings } from 'lucide-react';
import { Emoji, PICTURES } from './Emoji';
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

  // "Vajzë" is the stored default, not a name anyone typed.
  const greeting = settings.username && settings.username !== 'Vajzë' ? `Përshëndetje, ${settings.username}` : 'Përshëndetje';

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-5 pb-28">
      <header className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3">
          <div
            className="w-12 h-12 shrink-0 rounded-full p-[2px] transition-all duration-300"
            style={{ background: `linear-gradient(135deg, ${cycleState.colorHex}, ${cycleState.colorHex}66)` }}
          >
            <div className="w-full h-full rounded-full bg-panel flex items-center justify-center text-xl">
              <Emoji symbol={PICTURES.moon} />
            </div>
          </div>
          <div>
            <h1 className="font-bold text-xl text-white">
              {selectedDateStr === todayISO ? greeting : formatToAlbanianDate(selectedDateStr)}
            </h1>
            <p className="text-xs text-muted">
              {selectedDateStr === todayISO ? `Sot, ${formatToAlbanianDate(selectedDateStr)}` : 'Dita e zgjedhur'}
            </p>
          </div>
        </div>

        <button
          onClick={onOpenSettings}
          className="w-11 h-11 shrink-0 rounded-full surface flex items-center justify-center text-rose-soft hover:text-white transition shadow-lg cursor-pointer"
          aria-label="Cilësimet"
        >
          <Settings className="w-5 h-5" />
        </button>
      </header>

      {/* Horizontal Date Strip */}
      <div className="-mx-4 px-4 flex gap-2 overflow-x-auto no-scrollbar py-2">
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
              className={`min-w-[56px] py-2.5 px-1 rounded-2xl border flex flex-col items-center justify-center transition cursor-pointer ${
                isSelected
                  ? 'border-transparent text-panel shadow-md'
                  : isToday
                  ? 'bg-rose-brand/10 border-rose-brand/40 text-white'
                  : 'surface text-muted'
              }`}
              style={isSelected ? { backgroundColor: hasCycle ? stateForDate.colorHex : '#F3F0FF' } : undefined}
            >
              <span className="text-xs">{ALBANIAN_DAYS_SHORT[dObj.getDay()]}</span>
              <span className="font-bold text-base my-0.5">{dObj.getDate()}</span>
              {hasCycle && (
                <span
                  className={`w-2 h-2 rounded-full ${isSelected ? 'bg-panel' : ''}`}
                  style={isSelected ? undefined : { backgroundColor: stateForDate.colorHex }}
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
      <section aria-label="Gjendja e ciklit" className="my-6">
        <div
          className="w-64 h-64 mx-auto rounded-full surface p-6 flex flex-col items-center justify-center text-center transition-all duration-500"
          style={{
            borderColor: `${cycleState.colorHex}66`,
            boxShadow: `0 0 40px ${cycleState.colorHex}25`
          }}
        >
          <IFMoonPhaseCanvas
            cycleDay={cycleState.cycleDay}
            cycleLength={settings.cycleLength}
            phaseColor={cycleState.colorHex}
          />
          <h2 className={`font-black text-white mt-2 ${hasCycle ? 'text-2xl' : 'text-base'}`}>
            {hasCycle ? `Dita ${cycleState.cycleDay}` : 'Ende pa të dhëna'}
          </h2>
          {hasCycle && (
            <p
              className="mt-1 px-3 py-1 rounded-xl text-xs font-bold border"
              style={{
                backgroundColor: `${cycleState.colorHex}20`,
                borderColor: `${cycleState.colorHex}50`,
                color: cycleState.colorHex
              }}
            >
              {cycleState.phaseName}
            </p>
          )}
        </div>

        <div className="mt-6 surface rounded-3xl p-5 shadow-lg">
        <p className="text-sm text-muted">{cycleState.phaseDescription}</p>

        {hasCycle && (
          <dl className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-3">
            <div className="p-3 rounded-2xl bg-white/5">
              <dt className="text-xs text-muted flex items-start gap-1">
                <CalendarIcon aria-hidden="true" className="w-3.5 h-3.5 mt-0.5 shrink-0 text-rose-soft" />
                Menstruacionet e ardhshme
              </dt>
              <dd className="mt-1">
                <span className="block font-bold text-white">{inDays(cycleState.nextPeriodDaysLeft)}</span>
                <span className="block text-xs text-muted">
                  {cycleState.nextPeriodDateFormatted.split(', ')[1] || cycleState.nextPeriodDateFormatted}
                </span>
              </dd>
            </div>
            <div className="p-3 rounded-2xl bg-white/5">
              <dt className="text-xs text-muted flex items-start gap-1">
                <Info aria-hidden="true" className="w-3.5 h-3.5 mt-0.5 shrink-0 text-gold" />
                Ovulimi i parashikuar
              </dt>
              <dd className="mt-1">
                <span className="block font-bold text-white">{inDays(cycleState.ovulationDayLeft)}</span>
                {cycleState.isFertile && <span className="block text-xs text-gold">Ditë pjellore</span>}
              </dd>
            </div>
          </dl>
        )}
        </div>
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
          className="w-full my-3 p-4 surface rounded-3xl border-lilac/40 bg-gradient-to-r from-lilac/15 via-rose-brand/10 to-transparent shadow-xl flex items-center gap-3 text-left cursor-pointer"
        >
          <span className="w-10 h-10 shrink-0 rounded-2xl bg-lilac-strong flex items-center justify-center text-lg shadow-md">
            <Emoji symbol={PICTURES.sparkles} />
          </span>
          <span className="flex-1">
            <span className="block font-bold text-white">Keni një pyetje për ciklin?</span>
            <span className="block text-xs text-muted">Pyesni Hëna AI. Asgjë nuk dërgohet pa lejen tuaj.</span>
          </span>
          <ChevronRight aria-hidden="true" className="w-5 h-5 shrink-0 text-lilac" />
        </button>
      )}
    </div>
  );
};

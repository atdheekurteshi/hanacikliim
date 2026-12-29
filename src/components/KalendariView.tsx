import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Edit3, Trash2 } from 'lucide-react';
import { AppSettings, CyclePeriod, PeriodDay } from '../types';
import {
  formatISODate,
  formatToAlbanianDate,
  getMonthYearAlbanian,
  getPhaseDays,
  getTodayISO,
  isRecordedPeriodDay,
  parseISODate,
  differenceInDays
} from '../utils/cycle';
import { currentLabel, symptomLabels } from '../utils/labels';
import { Emoji, MOOD_PICTURES, PICTURES } from './Emoji';
import { SymptomLogModal } from './SymptomLogModal';

// Date's numeric constructor remaps years 0–99 to 1900–1999.
function calendarDate(year:number,month:number,day:number){
  const date=new Date(0);date.setHours(0,0,0,0);date.setFullYear(year,month,day);return date;
}
function monthStart(dateStr:string){const d=parseISODate(dateStr);return calendarDate(d.getFullYear(),d.getMonth(),1);}

const DAY_STYLES = {
  recorded: { label: 'Menstruacione të regjistruara', className: 'bg-rose-strong text-white font-bold' },
  predicted: { label: 'Menstruacione të parashikuara', className: 'border-2 border-dashed border-rose-soft text-rose-soft' },
  fertile: { label: 'Ditët pjellore të parashikuara', className: 'bg-gold/20 text-gold font-semibold' }
};

interface KalendariViewProps {
  settings: AppSettings;
  cyclePeriods?: CyclePeriod[];
  periodDays: PeriodDay[];
  selectedDateStr: string;
  onSelectDate: (dateStr: string) => void;
  onSaveLog: (log: PeriodDay, expected:PeriodDay|null) => boolean | void;
  onDeleteLog: (log: PeriodDay) => void;
}

export const KalendariView: React.FC<KalendariViewProps> = ({
  settings,
  cyclePeriods = [],
  periodDays,
  selectedDateStr,
  onSelectDate,
  onSaveLog,
  onDeleteLog
}) => {
  const [viewDate, setViewDate] = useState(() => monthStart(selectedDateStr));
  const [showLogModal, setShowLogModal] = useState(false);
  const selectedMonth=selectedDateStr.slice(0,7);
  useEffect(()=>{setViewDate(monthStart(selectedDateStr));},[selectedMonth]);

  const selectedLog = periodDays.find(d => d.dateString === selectedDateStr);

  const navigateMonth = (delta: number) => {
    setViewDate(current=>{
      const updated=calendarDate(current.getFullYear(),current.getMonth()+delta,1);
      return updated.getFullYear()<0||updated.getFullYear()>9999?current:updated;
    });
  };

  // Calendar Grid Calculations
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth(); // 0-indexed

  const firstDayOfMonth = calendarDate(year, month, 1);
  const daysInMonth = calendarDate(year, month + 1, 0).getDate();

  // Day of week: 0 = Sunday, 1 = Monday. We want Monday = 0, Sunday = 6.
  const rawDay = firstDayOfMonth.getDay();
  const leadingEmptyCells = (rawDay + 6) % 7;

  const totalCells = leadingEmptyCells + daysInMonth;
  const rowsCount = Math.ceil(totalCells / 7);

  const todayISO = getTodayISO();
  const { OVULUESE: fertileDays } = getPhaseDays(settings.cycleLength, settings.periodLength);

  const getDayStyle = (dateStr: string, date: Date) => {
    const loggedDay = periodDays.find(d => d.dateString === dateStr);
    if ((loggedDay && loggedDay.flow > 0) || isRecordedPeriodDay(dateStr, cyclePeriods, settings.periodLength, todayISO)) {
      return DAY_STYLES.recorded;
    }
    if (!settings.lastPeriodStart) return null;
    const daysDiff = differenceInDays(date, parseISODate(settings.lastPeriodStart));
    if (daysDiff < 0) return null;
    const cycleDay = (daysDiff % settings.cycleLength) + 1;
    if (cycleDay <= settings.periodLength) return DAY_STYLES.predicted;
    if (fertileDays && cycleDay >= fertileDays.first && cycleDay <= fertileDays.last) return DAY_STYLES.fertile;
    return null;
  };

  const getFlowName = (flow: number) => ['Mungon', 'Lehtë', 'Mesatare', 'Shumë'][flow] || '';
  const getPainName = (pain: number) => ['S\'kam', 'Lehtë', 'Mesatare', 'Shumë'][pain] || '';

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-5 pb-28">
      <h1 className="text-2xl font-bold text-white mb-4">Kalendari</h1>

      {/* Month Card */}
      <div className="w-full surface rounded-3xl px-3 py-5 shadow-lg border border-white/10 mb-5">
        {/* Navigation */}
        <div className="flex items-center justify-between mb-4">
          <button
            onClick={() => navigateMonth(-1)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white transition cursor-pointer"
            aria-label="Muaji i kaluar"
            disabled={year===0&&month===0}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <h2 aria-live="polite" aria-atomic="true" className="font-bold text-base text-white">
            {getMonthYearAlbanian(formatISODate(viewDate))}
          </h2>

          <button
            onClick={() => navigateMonth(1)}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white transition cursor-pointer"
            aria-label="Muaji tjetër"
            disabled={year===9999&&month===11}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Days Header */}
        <div className="grid grid-cols-7 text-center font-bold text-xs text-muted mb-2">
          {['H', 'M', 'M', 'E', 'P', 'S', 'D'].map((day, idx) => (
            <div key={idx} className="py-1">
              {day}
            </div>
          ))}
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: rowsCount * 7 }).map((_, cellIdx) => {
            const dayNum = cellIdx - leadingEmptyCells + 1;

            if (cellIdx < leadingEmptyCells || dayNum > daysInMonth) {
              return <div key={cellIdx} className="aspect-square" />;
            }

            const cellDate = calendarDate(year, month, dayNum);
            const cellDateStr = formatISODate(cellDate);

            const isToday = cellDateStr === todayISO;
            const isSelected = cellDateStr === selectedDateStr;

            const loggedDay = periodDays.find(d => d.dateString === cellDateStr);
            const dayStyle = getDayStyle(cellDateStr, cellDate);

            return (
              <button
                key={cellIdx}
                aria-label={`${formatToAlbanianDate(cellDateStr)} ${year}`}
                aria-pressed={isSelected}
                aria-current={isToday?'date':undefined}
                onClick={() => onSelectDate(cellDateStr)}
                aria-description={dayStyle?.label}
                className={`aspect-square min-h-0 rounded-full flex flex-col items-center justify-center relative transition cursor-pointer ${
                  dayStyle?.className ?? (isToday ? 'bg-white/10 text-white font-bold' : 'hover:bg-white/5 text-paper')
                } ${isSelected ? 'ring-2 ring-white' : isToday ? 'ring-1 ring-white/50' : ''}`}
              >
                <span className="text-xs">{dayNum}</span>

                {/* Indicator dots */}
                <div className="flex items-center gap-0.5 mt-0.5">
                  {loggedDay && loggedDay.symptoms && (
                    <span className={`w-1.5 h-1.5 rounded-full ${dayStyle === DAY_STYLES.recorded ? 'bg-white' : 'bg-lilac'}`} />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Colour key */}
        <ul aria-label="Shpjegimi i ngjyrave" className="mt-4 pt-3 px-2 border-t border-white/10 space-y-2 text-xs text-paper">
          {Object.values(DAY_STYLES).map(style => (
            <li key={style.label} className="flex items-center gap-2.5">
              <span aria-hidden="true" className={`w-5 h-5 shrink-0 rounded-full ${style.className}`} />
              {style.label}
            </li>
          ))}
          <li className="flex items-center gap-2.5">
            <span aria-hidden="true" className="w-5 h-5 shrink-0 flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-lilac" />
            </span>
            Simptoma të regjistruara
          </li>
        </ul>
      </div>

      {/* Selected Date Details Card */}
      <div className="w-full surface rounded-3xl p-5 shadow-lg">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="font-bold text-lg text-white">
              {formatToAlbanianDate(selectedDateStr)}
            </h2>
            <p className="text-xs text-muted">
              {selectedDateStr === todayISO ? 'Sot' : 'Dita e zgjedhur'}
            </p>
          </div>

          <button
            aria-haspopup="dialog"
            onClick={() => setShowLogModal(true)}
            className="px-3 py-1.5 rounded-xl bg-rose-brand/20 hover:bg-rose-brand/30 text-rose-soft font-bold text-sm flex items-center gap-2 transition cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{selectedLog ? 'Ndrysho' : 'Regjistro'}</span>
          </button>
        </div>

        {!selectedLog ? (
          <p className="text-sm text-muted">
            Asgjë e shënuar për këtë ditë.
          </p>
        ) : (
          <div className="space-y-3 pt-2 border-t border-white/10">
            {selectedLog.flow > 0 && (
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Rrjedhja</span>
                <span className="font-bold px-2.5 py-1 rounded-lg bg-rose-brand/15 text-rose-soft">
                  {getFlowName(selectedLog.flow)} <Emoji symbol={PICTURES.flow.repeat(selectedLog.flow)} />
                </span>
              </div>
            )}

            {selectedLog.pain > 0 && (
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Dhimbja</span>
                <span className="font-bold px-2.5 py-1 rounded-lg bg-lilac/15 text-lilac">
                  {getPainName(selectedLog.pain)} <Emoji symbol={PICTURES.pain.repeat(selectedLog.pain)} />
                </span>
              </div>
            )}

            {selectedLog.mood && (
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted">Humori</span>
                <span className="font-bold px-2.5 py-1 rounded-lg bg-gold/15 text-gold">
                  <Emoji symbol={MOOD_PICTURES[currentLabel(selectedLog.mood)]} /> {currentLabel(selectedLog.mood)}
                </span>
              </div>
            )}

            {selectedLog.symptoms && (
              <div>
                <span className="block text-sm text-muted mb-1.5">
                  Simptomat
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {symptomLabels(selectedLog.symptoms).map((s, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-rose-brand/10 text-rose-soft text-sm"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {selectedLog.notes && (
              <div>
                <span className="block text-sm text-muted mb-1">
                  Shënime
                </span>
                <p className="text-sm text-white bg-white/5 p-2.5 rounded-xl whitespace-pre-wrap break-words">
                  {selectedLog.notes}
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                aria-haspopup="dialog"
                onClick={() => onDeleteLog(selectedLog)}
                className="px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-sm font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Fshij regjistrimin</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Log Modal */}
      {showLogModal && (
        <SymptomLogModal key={selectedDateStr}
          selectedDateStr={selectedDateStr}
          existingLog={selectedLog}
          onSaveLog={async (log,expected) => {
            if (await onSaveLog(log,expected) === false) return false;
            setShowLogModal(false);
            return true;
          }}
          onClose={() => setShowLogModal(false)}
        />
      )}
    </div>
  );
};

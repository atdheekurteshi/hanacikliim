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
import { symptomLabels } from '../utils/labels';
import { SymptomLogModal } from './SymptomLogModal';

// Date's numeric constructor remaps years 0–99 to 1900–1999.
function calendarDate(year:number,month:number,day:number){
  const date=new Date(0);date.setHours(0,0,0,0);date.setFullYear(year,month,day);return date;
}
function monthStart(dateStr:string){const d=parseISODate(dateStr);return calendarDate(d.getFullYear(),d.getMonth(),1);}

const DAY_STYLES = {
  recorded: { label: 'Perioda e regjistruar', className: 'bg-rose-strong text-white font-bold' },
  predicted: { label: 'Perioda e parashikuar', className: 'border-2 border-dashed border-[#FF7096] text-[#FF7096]' },
  fertile: { label: 'Ditët pjellore të parashikuara', className: 'bg-[#FFB800]/20 text-[#FFB800] font-semibold' }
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
  const getPainName = (pain: number) => ['S\'kam', 'Lehtë', 'Mesatare', 'Mjaftueshëm Fortë'][pain] || '';

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-4 pb-24">
      <h1 className="text-xl font-bold text-white mb-3">Kalendari i Ciklit</h1>

      {/* Month Card */}
      <div className="w-full glass-card rounded-3xl px-3 py-5 shadow-lg border border-white/10 mb-5">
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
        <div className="grid grid-cols-7 text-center font-bold text-xs text-[#AFA7CD] mb-2">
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
                  dayStyle?.className ?? (isToday ? 'bg-white/10 text-white font-bold' : 'hover:bg-white/5 text-[#F3F0FF]')
                } ${isSelected ? 'ring-2 ring-white' : isToday ? 'ring-1 ring-white/50' : ''}`}
              >
                <span className="text-xs">{dayNum}</span>

                {/* Indicator dots */}
                <div className="flex items-center gap-0.5 mt-0.5">
                  {loggedDay && loggedDay.symptoms && (
                    <span className={`w-1.5 h-1.5 rounded-full ${dayStyle === DAY_STYLES.recorded ? 'bg-white' : 'bg-[#A88BFF]'}`} />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Colour key */}
        <ul aria-label="Shpjegimi i ngjyrave" className="mt-4 pt-3 px-2 border-t border-white/10 space-y-2 text-xs text-[#F3F0FF]">
          {Object.values(DAY_STYLES).map(style => (
            <li key={style.label} className="flex items-center gap-2.5">
              <span aria-hidden="true" className={`w-5 h-5 shrink-0 rounded-full ${style.className}`} />
              {style.label}
            </li>
          ))}
          <li className="flex items-center gap-2.5">
            <span aria-hidden="true" className="w-5 h-5 shrink-0 flex items-center justify-center">
              <span className="w-1.5 h-1.5 rounded-full bg-[#A88BFF]" />
            </span>
            Simptoma të regjistruara
          </li>
        </ul>
      </div>

      {/* Selected Date Details Card */}
      <div className="w-full glass-card rounded-3xl p-5 shadow-lg border border-white/10">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="font-bold text-sm text-white">
              {formatToAlbanianDate(selectedDateStr)}
            </h3>
            <p className="text-xs text-[#AFA7CD]">
              {selectedDateStr === todayISO ? 'Dita e zgjedhur: Sot' : 'Detajet e ditës'}
            </p>
          </div>

          <button
            aria-haspopup="dialog"
            onClick={() => setShowLogModal(true)}
            className="px-3 py-1.5 rounded-xl bg-[#FF3366]/20 hover:bg-[#FF3366]/30 text-[#FF7096] font-bold text-xs flex items-center gap-1 transition cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{selectedLog ? 'Ndrysho' : 'Regjistro'}</span>
          </button>
        </div>

        {!selectedLog ? (
          <p className="text-xs text-[#AFA7CD] text-center py-6">
            Nuk keni regjistruar simptoma ose fluks për këtë ditë. Klikoni 'Regjistro' më lart.
          </p>
        ) : (
          <div className="space-y-3 pt-2 border-t border-white/10">
            {selectedLog.flow > 0 && (
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#AFA7CD]">Fluksi menstrual:</span>
                <span className="font-bold text-[#FF7096] px-2.5 py-1 rounded-lg bg-[#FF3366]/15">
                  {getFlowName(selectedLog.flow)}
                </span>
              </div>
            )}

            {selectedLog.pain > 0 && (
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#AFA7CD]">Dhimbja:</span>
                <span className="font-bold text-[#A88BFF] px-2.5 py-1 rounded-lg bg-[#A88BFF]/15">
                  {getPainName(selectedLog.pain)}
                </span>
              </div>
            )}

            {selectedLog.mood && (
              <div className="flex justify-between items-center text-xs">
                <span className="text-[#AFA7CD]">Humori:</span>
                <span className="font-bold text-[#FFB800] px-2.5 py-1 rounded-lg bg-[#FFB800]/15">
                  {selectedLog.mood}
                </span>
              </div>
            )}

            {selectedLog.symptoms && (
              <div>
                <span className="block text-xs font-bold text-[#AFA7CD] mb-1.5">
                  Simptomat e regjistruara:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {symptomLabels(selectedLog.symptoms).map((s, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-[#FF3366]/10 text-[#FF7096] text-xs font-medium"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {selectedLog.notes && (
              <div>
                <span className="block text-xs font-bold text-[#AFA7CD] mb-1">
                  Shënime personale:
                </span>
                <p className="text-xs text-white bg-white/5 p-2.5 rounded-xl">
                  {selectedLog.notes}
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                aria-haspopup="dialog"
                onClick={() => onDeleteLog(selectedLog)}
                className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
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

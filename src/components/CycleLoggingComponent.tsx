import React, { useId, useState } from 'react';
import { Calendar as CalendarIcon, Edit3, Plus, Trash2 } from 'lucide-react';
import { CyclePeriod } from '../types';
import { getTodayISO, parseISODate, formatISODate, formatToAlbanianDate } from '../utils/cycle';

interface CycleLoggingComponentProps {
  cyclePeriods: CyclePeriod[];
  onStartToday: () => void;
  onSaveCyclePeriod: (startDate: string, endDate: string | null, reviewed?: CyclePeriod) => boolean | void;
  onDeleteCyclePeriod: (reviewed: CyclePeriod) => boolean | void;
}

export const CycleLoggingComponent: React.FC<CycleLoggingComponentProps> = ({
  cyclePeriods,
  onStartToday,
  onSaveCyclePeriod,
  onDeleteCyclePeriod
}) => {
  const dateFieldId = useId();
  const [startDateInput, setStartDateInput] = useState(getTodayISO());
  const [endDateInput, setEndDateInput] = useState('');
  const [editingCycle, setEditingCycle] = useState<CyclePeriod | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const activeOngoingCycle = cyclePeriods.find(c => c.endDateString === null);
  const startedToday = cyclePeriods.some(c => c.startDateString === getTodayISO());

  const handleCloseToday = () => {
    if (!activeOngoingCycle) return;
    try {
      const today = getTodayISO();
      if (today < activeOngoingCycle.startDateString) {
        throw new Error('Data e sotme është para datës së fillimit të ciklit.');
      }
      if (onSaveCyclePeriod(activeOngoingCycle.startDateString, today, activeOngoingCycle) === false) {
        setSuccessMessage('');
        return;
      }
      setSuccessMessage('Mbarimi u ruajt për sot.');
      setErrorMessage('');
    } catch (e: any) {
      setErrorMessage(e.message || 'Gabim gjatë mbylljes së ciklit.');
      setSuccessMessage('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!startDateInput) {
      setErrorMessage('Ju lutemi vendosni datën e fillimit.');
      return;
    }

    try {
      // Validate date formats
      parseISODate(startDateInput);
      if (endDateInput) {
        parseISODate(endDateInput);
        if (endDateInput < startDateInput) {
          setErrorMessage('Data e mbarimit s\'mund të jetë para datës së fillimit.');
          return;
        }
      }

      const saved = onSaveCyclePeriod(
        startDateInput,
        endDateInput ? endDateInput : null,
        editingCycle ?? undefined
      );

      if (saved === false) {
        setSuccessMessage('');
        return;
      }
      setSuccessMessage(editingCycle ? 'Cikli u përditësua.' : 'Cikli u ruajt.');
      setErrorMessage('');
      setEditingCycle(null);
      setStartDateInput(getTodayISO());
      setEndDateInput('');
    } catch {
      setErrorMessage('Data nuk është e vlefshme. Zgjidheni përsëri.');
      setSuccessMessage('');
    }
  };

  const handleStartEdit = (cycle: CyclePeriod) => {
    setEditingCycle(cycle);
    setStartDateInput(cycle.startDateString);
    setEndDateInput(cycle.endDateString || '');
    setErrorMessage('');
    setSuccessMessage('');
  };

  const handleCancelEdit = () => {
    setEditingCycle(null);
    setStartDateInput(getTodayISO());
    setEndDateInput('');
    setErrorMessage('');
    setSuccessMessage('');
  };

  return (
    <section className="w-full surface rounded-3xl p-5 shadow-lg my-3 border-rose-500/20">
      <h3 className="font-bold text-base text-white mb-3 flex items-center gap-2">
        <CalendarIcon aria-hidden="true" className="w-5 h-5 text-rose-soft" />
        {editingCycle !== null ? 'Ndrysho ciklin' : 'Menstruacionet'}
      </h3>

      {/* Quick Actions */}
      {editingCycle === null && activeOngoingCycle && (
        <button
          type="button"
          onClick={handleCloseToday}
          className="w-full mb-5 py-3 px-4 rounded-2xl bg-rose-strong text-white font-bold text-base shadow-md transition cursor-pointer"
        >
          Mbaruan sot
        </button>
      )}
      {editingCycle === null && !activeOngoingCycle && !startedToday && (
        <div className="mb-5">
          <button
            type="button"
            onClick={onStartToday}
            aria-describedby="period-start-scope"
            className="w-full py-3 px-4 rounded-2xl bg-rose-strong text-white font-bold text-base shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Plus aria-hidden="true" className="w-5 h-5" />
            <span>Filluan sot</span>
          </button>
          <p id="period-start-scope" className="text-xs text-muted mt-2">
            Ruan vetëm datën e fillimit. Rrjedhja, dhimbja dhe simptomat shënohen te Kalendari.
          </p>
        </div>
      )}

      {editingCycle === null && (
        <h4 className="font-bold text-sm text-white mb-2">Shto datat vetë</h4>
      )}

      {/* Inputs Form */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor={`${dateFieldId}-start`} className="block text-xs font-bold text-muted mb-1">
            Data e fillimit
          </label>
          <div className="flex gap-2">
            <input
              type="date"
              id={`${dateFieldId}-start`}
              value={startDateInput}
              onChange={e => {
                setStartDateInput(e.target.value);
                setErrorMessage('');
                setSuccessMessage('');
              }}
              className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
            />
            <button
              type="button"
              onClick={() => setStartDateInput(getTodayISO())}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold"
            >
              Sot
            </button>
          </div>
        </div>

        <div>
          <label htmlFor={`${dateFieldId}-end`} className="block text-xs font-bold text-muted mb-1">
            Data e mbarimit (bosh nëse vazhdojnë)
          </label>
          <div className="flex gap-2">
            <input
              type="date"
              id={`${dateFieldId}-end`}
              value={endDateInput}
              onChange={e => {
                setEndDateInput(e.target.value);
                setErrorMessage('');
                setSuccessMessage('');
              }}
              className="flex-1 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm"
            />
            {endDateInput && (
              <button
                type="button"
                onClick={() => setEndDateInput('')}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-rose-300 font-semibold"
              >
                Pastro
              </button>
            )}
          </div>
        </div>

        {errorMessage && (
          <p className="text-xs font-semibold text-rose-400">{errorMessage}</p>
        )}
        {successMessage && (
          <p className="text-xs font-semibold text-emerald-400">{successMessage}</p>
        )}

        <div className="flex gap-2 pt-2">
          {editingCycle !== null && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition"
            >
              Anulo
            </button>
          )}

          <button
            type="submit"
            className="flex-1 rounded-xl bg-rose-strong hover:bg-rose-strong/90 shadow-md text-white font-bold text-sm transition cursor-pointer"
          >
            {editingCycle !== null ? 'Ruaj ndryshimet' : 'Ruaj ciklin'}
          </button>
        </div>
      </form>

      {/* Logged Periods History List */}
      {cyclePeriods.length > 0 && (
        <div className="mt-5 pt-4 border-t border-white/10">
          <h4 className="text-sm font-bold text-white mb-2">Ciklet e regjistruara</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar">
            {cyclePeriods.map(c => (
              <div
                key={c.id}
                className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 border border-white/5 text-xs"
              >
                <div>
                  <span className="font-bold text-white">
                    {formatToAlbanianDate(c.startDateString)}
                  </span>
                  <span className="text-muted ml-1">
                    {c.endDateString ? `— ${formatToAlbanianDate(c.endDateString)}` : '(vazhdon)'}
                  </span>
                </div>

                <div className="flex shrink-0 items-center">
                  <button
                    onClick={() => handleStartEdit(c)}
                    className="w-11 h-11 flex items-center justify-center text-slate-300 hover:text-white transition cursor-pointer"
                    aria-label={`Ndrysho ciklin: ${formatToAlbanianDate(c.startDateString)}`}
                    title="Ndrysho"
                  >
                    <Edit3 aria-hidden="true" className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => {
                      setSuccessMessage('');
                      onDeleteCyclePeriod(c);
                    }}
                    className="w-11 h-11 flex items-center justify-center text-rose-400 hover:text-rose-300 transition cursor-pointer"
                    aria-label={`Fshij ciklin: ${formatToAlbanianDate(c.startDateString)}`}
                    title="Fshij"
                  >
                    <Trash2 aria-hidden="true" className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};

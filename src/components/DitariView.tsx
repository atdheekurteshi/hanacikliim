import React, { useState } from 'react';
import { FileText, Trash2 } from 'lucide-react';
import { CyclePeriod, DitariSubTab, PeriodDay } from '../types';
import { formatToAlbanianDate, getRecordedCycleLengths } from '../utils/cycle';
import { currentLabel, symptomLabels } from '../utils/labels';

interface DitariViewProps {
  periodDays: PeriodDay[];
  cyclePeriods?: CyclePeriod[];
  onDeleteLog: (log: PeriodDay) => void;
  onOpenDoctorReport?: (opener: HTMLButtonElement) => void;
}

const LEVELS = ['Asnjë', 'Lehtë', 'Mesatare', 'Shumë'];

/** How often each label appears, most frequent first. */
function countLabels(labels: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

export const DitariView: React.FC<DitariViewProps> = ({
  periodDays,
  cyclePeriods = [],
  onDeleteLog,
  onOpenDoctorReport
}) => {
  const [activeSubTab, setActiveSubTab] = useState<DitariSubTab>('LISTA');

  const total = periodDays.length;
  const symptoms = countLabels(periodDays.flatMap(day => symptomLabels(day.symptoms)));
  const moods = countLabels(periodDays.filter(day => day.mood).map(day => currentLabel(day.mood)));
  const recentDays = periodDays.slice(0, 7);

  const cycleLengths = getRecordedCycleLengths(cyclePeriods);
  const shortest = Math.min(...cycleLengths);
  const longest = Math.max(...cycleLengths);

  const facts: { label: string; value: string; note?: string }[] = [
    { label: 'Ditë të regjistruara', value: String(total) },
    { label: 'Ditë me rrjedhje', value: String(periodDays.filter(day => day.flow > 0).length) },
    {
      label: 'Dhimbja mesatare',
      value: total ? `${(periodDays.reduce((sum, day) => sum + day.pain, 0) / total).toFixed(1)} nga 3` : 'Pa të dhëna'
    },
    {
      label: 'Gjatësia e cikleve',
      value: cycleLengths.length === 0 ? 'Pa të dhëna' : shortest === longest ? `${shortest} ditë` : `${shortest}–${longest} ditë`,
      note: cycleLengths.length === 0 ? 'Duhen të paktën dy fillime të shënuara.' : undefined
    }
  ];

  const frequency = (title: string, rows: [string, number][]) =>
    rows.length > 0 && (
      <section>
        <h2 className="font-bold text-lg text-white mb-3">{title}</h2>
        <ul className="space-y-3">
          {rows.map(([label, count]) => (
            <li key={label}>
              <div className="flex justify-between gap-3 text-sm">
                <span>{label}</span>
                <span className="shrink-0 text-muted">{count} ditë</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full bg-lilac" style={{ width: `${(count / total) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-5 pb-28">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h1 className="text-2xl font-bold text-white">Ditari</h1>
        {onOpenDoctorReport && (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={event => onOpenDoctorReport(event.currentTarget)}
            className="px-4 rounded-xl border border-white/20 hover:bg-white/5 text-white font-semibold text-sm flex items-center gap-2 transition cursor-pointer"
          >
            <FileText aria-hidden="true" className="w-4 h-4" />
            Raport për mjekun
          </button>
        )}
      </div>

      <div className="flex border-b border-white/10 mb-2">
        {([['LISTA', 'Regjistrimet'], ['STATISTIKAT', 'Statistikat']] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setActiveSubTab(id)}
            aria-pressed={activeSubTab === id}
            className={`px-4 -mb-px border-b-2 text-sm font-semibold transition cursor-pointer ${
              activeSubTab === id ? 'border-paper text-white' : 'border-transparent text-muted hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeSubTab === 'LISTA' ? (
        periodDays.length === 0 ? (
          <div className="py-8">
            <h2 className="font-bold text-lg text-white">Ditari është bosh</h2>
            <p className="mt-1 text-sm text-muted">
              Hapni Kalendarin, zgjidhni një ditë dhe shënoni rrjedhjen, dhimbjen ose simptomat.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {periodDays.map(log => {
              const details = [
                log.flow > 0 && ['Rrjedhja', LEVELS[log.flow], 'text-rose-soft'],
                log.pain > 0 && ['Dhimbja', LEVELS[log.pain], ''],
                log.mood && ['Humori', currentLabel(log.mood), ''],
                log.symptoms && ['Simptomat', symptomLabels(log.symptoms).join(', '), ''],
                log.bbtTemp && ['Temperatura bazale', `${log.bbtTemp} °C`, '']
              ].filter(Boolean) as [string, string, string][];

              return (
                <article key={log.dateString} className="py-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-white">{formatToAlbanianDate(log.dateString)}</h2>
                    <button
                      aria-haspopup="dialog"
                      onClick={() => onDeleteLog(log)}
                      aria-label={`Fshij regjistrimin: ${formatToAlbanianDate(log.dateString)}`}
                      className="w-11 h-11 -mr-2 flex items-center justify-center rounded-lg text-muted hover:text-white hover:bg-white/5 transition cursor-pointer"
                      title="Fshij"
                    >
                      <Trash2 aria-hidden="true" className="w-5 h-5" />
                    </button>
                  </div>
                  <dl className="space-y-1 text-sm">
                    {details.map(([label, value, color]) => (
                      <div key={label} className="flex gap-3">
                        <dt className="w-24 shrink-0 text-muted">{label}</dt>
                        <dd className={color}>{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {log.notes && <p className="mt-2 text-sm whitespace-pre-wrap break-words">{log.notes}</p>}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-8 pt-2">
          <dl className="divide-y divide-white/10">
            {facts.map(fact => (
              <div key={fact.label} className="py-3 flex items-baseline justify-between gap-4">
                <dt className="text-sm text-muted">
                  {fact.label}
                  {fact.note && <span className="block text-xs">{fact.note}</span>}
                </dt>
                <dd className="shrink-0 font-bold text-white">{fact.value}</dd>
              </div>
            ))}
          </dl>

          {recentDays.length > 0 && (
            <section>
              <h2 className="font-bold text-lg text-white">Rrjedhja dhe dhimbja</h2>
              <p className="text-xs text-muted mb-4 flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="flex items-center gap-1.5"><span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-rose-brand" />Rrjedhja</span>
                <span className="flex items-center gap-1.5"><span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-lilac" />Dhimbja</span>
                <span>{recentDays.length === 1 ? 'Regjistrimi i fundit' : `${recentDays.length} regjistrimet e fundit`}</span>
              </p>
              <ul className="space-y-3">
                {recentDays.map(day => (
                  <li key={day.dateString} className="grid grid-cols-[6.5rem_1fr] items-center gap-3">
                    <span className="text-xs text-muted">{formatToAlbanianDate(day.dateString).split(', ')[1]}</span>
                    <span className="space-y-1">
                      <span className="sr-only">Rrjedhja: {LEVELS[day.flow]}. Dhimbja: {LEVELS[day.pain]}.</span>
                      {([[day.flow, 'bg-rose-brand'], [day.pain, 'bg-lilac']] as const).map(([level, color]) => (
                        <span key={color} aria-hidden="true" className="grid grid-cols-3 gap-1">
                          {[1, 2, 3].map(step => (
                            <span key={step} className={`h-1.5 rounded-full ${step <= level ? color : 'bg-white/10'}`} />
                          ))}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {frequency('Simptomat më të shpeshta', symptoms)}
          {frequency('Humori', moods)}
        </div>
      )}
    </div>
  );
};

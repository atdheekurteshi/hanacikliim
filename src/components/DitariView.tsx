import React, { useState } from 'react';
import { BarChart3, BookOpen, FileText, Trash2 } from 'lucide-react';
import { Emoji, MOOD_PICTURES, PICTURES } from './Emoji';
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

  const facts: { label: string; value: string; color: string; note?: string }[] = [
    { label: 'Ditë të regjistruara', value: String(total), color: 'text-white' },
    { label: 'Ditë me rrjedhje', value: String(periodDays.filter(day => day.flow > 0).length), color: 'text-rose-soft' },
    {
      label: 'Dhimbja mesatare',
      value: total ? `${(periodDays.reduce((sum, day) => sum + day.pain, 0) / total).toFixed(1)} nga 3` : 'Pa të dhëna',
      color: 'text-lilac'
    },
    {
      label: 'Gjatësia e cikleve',
      value: cycleLengths.length === 0 ? 'Pa të dhëna' : shortest === longest ? `${shortest} ditë` : `${shortest}–${longest} ditë`,
      color: 'text-gold',
      note: cycleLengths.length === 0 ? 'Duhen të paktën dy fillime të shënuara.' : undefined
    }
  ];

  const frequency = (title: string, rows: [string, number][]) =>
    rows.length > 0 && (
      <section className="surface rounded-3xl p-5">
        <h2 className="font-bold text-base text-white mb-3">{title}</h2>
        <ul className="space-y-3">
          {rows.map(([label, count]) => (
            <li key={label}>
              <div className="flex justify-between gap-3 text-sm">
                <span><Emoji symbol={MOOD_PICTURES[label]} /> {label}</span>
                <span className="shrink-0 text-muted">{count} ditë</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-rose-brand to-lilac" style={{ width: `${(count / total) * 100}%` }} />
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
            className="px-3 rounded-xl bg-gradient-to-r from-lilac-strong to-rose-strong text-white font-bold text-xs shadow-md hover:opacity-90 flex items-center gap-2 transition cursor-pointer"
          >
            <FileText aria-hidden="true" className="w-4 h-4" />
            Raport për mjekun
          </button>
        )}
      </div>

      <div className="surface p-1.5 rounded-2xl flex gap-1 mb-4">
        {([['LISTA', 'Regjistrimet', BookOpen], ['STATISTIKAT', 'Statistikat', BarChart3]] as const).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setActiveSubTab(id)}
            aria-pressed={activeSubTab === id}
            className={`flex-1 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
              activeSubTab === id ? 'bg-rose-strong text-white shadow-md' : 'text-muted hover:text-white'
            }`}
          >
            <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {activeSubTab === 'LISTA' ? (
        periodDays.length === 0 ? (
          <div className="surface rounded-3xl p-8 text-center">
            <span className="block text-4xl mb-3"><Emoji symbol={PICTURES.book} /></span>
            <h2 className="font-bold text-lg text-white">Ditari është bosh</h2>
            <p className="mt-1 text-sm text-muted">
              Hapni Kalendarin, zgjidhni një ditë dhe shënoni rrjedhjen, dhimbjen ose simptomat.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {periodDays.map(log => {
              const mood = currentLabel(log.mood);
              const tags = [
                log.flow > 0 && [`Rrjedhja: ${LEVELS[log.flow]}`, PICTURES.flow.repeat(log.flow), 'bg-rose-brand/15 text-rose-soft'],
                log.pain > 0 && [`Dhimbja: ${LEVELS[log.pain]}`, PICTURES.pain.repeat(log.pain), 'bg-lilac/15 text-lilac'],
                mood && [mood, MOOD_PICTURES[mood], 'bg-gold/15 text-gold'],
                log.bbtTemp && [`Temperatura bazale: ${log.bbtTemp} °C`, '', 'bg-water/15 text-water']
              ].filter(Boolean) as [string, string, string][];

              return (
                <article key={log.dateString} className="surface rounded-3xl p-5 shadow-lg">
                  <div className="flex items-center justify-between">
                    <h2 className="font-bold text-white">{formatToAlbanianDate(log.dateString)}</h2>
                    <button
                      aria-haspopup="dialog"
                      onClick={() => onDeleteLog(log)}
                      aria-label={`Fshij regjistrimin: ${formatToAlbanianDate(log.dateString)}`}
                      className="w-11 h-11 flex items-center justify-center rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 transition cursor-pointer"
                      title="Fshij"
                    >
                      <Trash2 aria-hidden="true" className="w-5 h-5" />
                    </button>
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-2 text-xs">
                    {tags.map(([text, picture, color]) => (
                      <li key={text} className={`px-2.5 py-1 rounded-lg font-bold ${color}`}>
                        {text} <Emoji symbol={picture} />
                      </li>
                    ))}
                    {symptomLabels(log.symptoms).map(symptom => (
                      <li key={symptom} className="px-2.5 py-1 rounded-lg bg-white/5 text-muted">{symptom}</li>
                    ))}
                  </ul>
                  {log.notes && <p className="mt-3 p-2.5 rounded-xl bg-white/5 text-sm whitespace-pre-wrap break-words">{log.notes}</p>}
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-3">
            {facts.map(fact => (
              <div key={fact.label} className="surface rounded-2xl p-4 flex flex-col justify-between gap-1">
                <dt className="text-xs text-muted">
                  {fact.label}
                  {fact.note && <span className="block mt-1 text-xs">{fact.note}</span>}
                </dt>
                <dd className={`font-black text-2xl ${fact.color}`}>{fact.value}</dd>
              </div>
            ))}
          </dl>

          {recentDays.length > 0 && (
            <section className="surface rounded-3xl p-5">
              <h2 className="font-bold text-base text-white">Rrjedhja dhe dhimbja</h2>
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

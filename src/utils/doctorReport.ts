import type {AppSettings, PeriodDay} from '../types';
import {currentLabel, symptomLabels} from './labels.ts';

export type DoctorReportFields = {
  flow: boolean;
  pain: boolean;
  symptoms: boolean;
  fertility: boolean;
  sexualActivity: boolean;
};

export const defaultDoctorReportFields: DoctorReportFields = {
  flow: true,
  pain: true,
  symptoms: true,
  fertility: false,
  sexualActivity: false,
};

const activityLabels = new Map([
  ['ASNJË', 'Asnjë'],
  ['I_MBROJTUR', 'I mbrojtur'],
  ['I_PAMBROJTUR', 'I pambrojtur'],
]);

export function doctorReportSections(
  settings: AppSettings,
  days: PeriodDay[],
  fields: DoctorReportFields,
) {
  const summary = [`Ditë të regjistruara: ${days.length}`];
  if (fields.flow) {
    summary.push(`Ditë me rrjedhje: ${days.filter(day => day.flow > 0).length}`);
  }
  if (fields.pain) {
    const average = days.length
      ? `${(days.reduce((sum, day) => sum + day.pain, 0) / days.length).toFixed(1)} / 3`
      : 'Pa të dhëna';
    summary.push(`Mesatarja e dhimbjes: ${average}`);
  }

  const sections = [
    {title: 'Profili', lines: [
      `Emri: ${settings.username || 'Pa emër'}`,
      `Gjatësia e ciklit në profil: ${settings.cycleLength} ditë`,
      `Kohëzgjatja e menstruacioneve në profil: ${settings.periodLength} ditë`,
      `Fillimi i ciklit të fundit: ${settings.lastPeriodStart || 'Pa të dhëna'}`,
    ]},
    {title: 'Përmbledhje', lines: summary},
  ];

  if (fields.symptoms) {
    const counts = new Map<string, number>();
    for (const day of days) {
      for (const symptom of symptomLabels(day.symptoms)) {
        counts.set(symptom, (counts.get(symptom) ?? 0) + 1);
      }
    }
    const lines = [...counts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => `${name}: ${count} ditë`);
    sections.push({title: 'Simptomat më të shpeshta', lines: lines.length ? lines : ['Pa të dhëna']});
  }

  const details = [...days].sort((a, b) => b.dateString.localeCompare(a.dateString));
  if (fields.fertility) {
    const lines = details.flatMap(day => {
      const readings = [
        day.bbtTemp && `Temperatura bazale: ${day.bbtTemp}`,
        day.cervicalMucus && `Mukusi: ${currentLabel(day.cervicalMucus)}`,
      ].filter(Boolean);
      return readings.length ? [`${day.dateString} · ${readings.join(' · ')}`] : [];
    });
    sections.push({title: 'Temperatura bazale dhe mukusi', lines: lines.length ? lines : ['Pa të dhëna']});
  }

  if (fields.sexualActivity) {
    const lines = details.flatMap(day => {
      const activity = activityLabels.get(day.sexualActivity ?? '');
      return activity ? [`${day.dateString} · ${activity}`] : [];
    });
    sections.push({title: 'Aktiviteti seksual', lines: lines.length ? lines : ['Pa të dhëna']});
  }
  return sections;
}


const COPY_ACKNOWLEDGEMENT_MS = 10_000;
type DoctorReportCopyResult = 'copied' | 'failed' | 'timedOut' | 'waiting';

export function createDoctorReportCopy(write: (text: string) => Promise<void>) {
  let awaitingClipboard = false;
  return async (text: string): Promise<DoctorReportCopyResult> => {
    if (awaitingClipboard) return 'waiting';
    awaitingClipboard = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<'timedOut'>(resolve => {
      timer = setTimeout(() => resolve('timedOut'), COPY_ACKNOWLEDGEMENT_MS);
    });
    const writing = async (): Promise<DoctorReportCopyResult> => {
      try {
        await write(text);
        return 'copied';
      } catch {
        return 'failed';
      } finally {
        // Clipboard writes cannot be cancelled. Keep the slot until the actual
        // write settles, even when the dialog has stopped waiting for feedback.
        awaitingClipboard = false;
      }
    };
    try {
      return await Promise.race([writing(), deadline]);
    } finally {
      clearTimeout(timer);
    }
  };
}

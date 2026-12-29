import { AppSettings, CyclePeriod, CycleState } from '../types';

export const ALBANIAN_DAYS: Record<number, string> = {
  1: 'E Hënë',
  2: 'E Martë',
  3: 'E Mërkurë',
  4: 'E Enjte',
  5: 'E Premte',
  6: 'E Shtunë',
  0: 'E Diel'
};

export const ALBANIAN_DAYS_SHORT: Record<number, string> = {
  1: 'Hën',
  2: 'Mar',
  3: 'Mër',
  4: 'Enj',
  5: 'Pre',
  6: 'Sht',
  0: 'Die'
};

export const ALBANIAN_MONTHS: Record<number, string> = {
  1: 'Janar',
  2: 'Shkurt',
  3: 'Mars',
  4: 'Prill',
  5: 'Maj',
  6: 'Qershor',
  7: 'Korrik',
  8: 'Gusht',
  9: 'Shtator',
  10: 'Tetor',
  11: 'Nëntor',
  12: 'Dhjetor'
};

export function parseISODate(dateStr: string): Date {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new TypeError('Invalid calendar date');
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(0);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    throw new TypeError('Invalid calendar date');
  }
  return date;
}

export function formatISODate(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(): string {
  return formatISODate(new Date());
}

export function formatToAlbanianDate(dateStr: string): string {
  try {
    const d = parseISODate(dateStr);
    const dayOfWeek = d.getDay(); // 0 is Sunday
    const dayName = ALBANIAN_DAYS[dayOfWeek] || '';
    const dayOfMonth = d.getDate();
    const monthName = ALBANIAN_MONTHS[d.getMonth() + 1] || '';
    return `${dayName}, ${dayOfMonth} ${monthName}`;
  } catch {
    return dateStr;
  }
}

export function getMonthYearAlbanian(dateStr: string): string {
  try {
    const d = parseISODate(dateStr);
    const monthName = ALBANIAN_MONTHS[d.getMonth() + 1] || '';
    return `${monthName} ${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

export function differenceInDays(dateLeft: Date, dateRight: Date): number {
  // Date.UTC treats years 0–99 as 1900–1999. Set the exact year explicitly,
  // while comparing local calendar fields at UTC midnight to exclude DST.
  const calendarTimestamp = (date: Date): number => {
    const utc = new Date(0);
    utc.setUTCFullYear(date.getFullYear(), date.getMonth(), date.getDate());
    return utc.getTime();
  };
  const utc1 = calendarTimestamp(dateLeft);
  const utc2 = calendarTimestamp(dateRight);
  return Math.floor((utc1 - utc2) / (1000 * 60 * 60 * 24));
}

export type CyclePhase = 'MENSTRUALE' | 'FOLIKULARE' | 'OVULUESE' | 'LUTEALE';
type DayRange = { first: number; last: number };

/** First and last cycle day of each phase. A phase with no days of its own is null. */
export function getPhaseDays(cycleLength: number, periodLength: number): Record<CyclePhase, DayRange | null> {
  const ovulationDay = cycleLength - 14;
  const fertileStart = ovulationDay - 3;
  const fertileEnd = ovulationDay + 1;
  const range = (first: number, last: number) => (first <= last ? { first, last } : null);
  return {
    MENSTRUALE: range(1, periodLength),
    FOLIKULARE: range(periodLength + 1, fertileStart - 1),
    OVULUESE: range(Math.max(periodLength + 1, fertileStart), fertileEnd),
    LUTEALE: range(Math.max(periodLength, fertileEnd) + 1, cycleLength)
  };
}

/**
 * Whether a saved cycle covers this day. One without an end date counts for the usual
 * period length, and never past today.
 */
export function isRecordedPeriodDay(
  dateStr: string,
  cycles: CyclePeriod[],
  periodLength: number,
  todayStr: string
): boolean {
  return cycles.some(cycle => {
    if (dateStr < cycle.startDateString) return false;
    if (cycle.endDateString !== null) return dateStr <= cycle.endDateString;
    const day = differenceInDays(parseISODate(dateStr), parseISODate(cycle.startDateString)) + 1;
    return day <= periodLength && dateStr <= todayStr;
  });
}

/** Days between the starts of consecutive recorded cycles, oldest first. */
export function getRecordedCycleLengths(cycles: CyclePeriod[]): number[] {
  const starts = cycles.map(cycle => cycle.startDateString).sort();
  return starts.slice(1).map((start, i) => differenceInDays(parseISODate(start), parseISODate(starts[i])));
}

export function getCycleState(selectedDateStr: string, settings: AppSettings): CycleState {
  const lastStartStr = settings.lastPeriodStart;
  const cLen = settings.cycleLength || 28;
  const pLen = settings.periodLength || 5;

  if (!lastStartStr) {
    return {
      cycleDay: 0,
      phaseName: 'E pa konfiguruar',
      phaseDescription: 'Shënoni ditën e parë të menstruacioneve të fundit. Pastaj këtu shfaqen dita e ciklit dhe parashikimi.',
      nextPeriodDaysLeft: 0,
      nextPeriodDateFormatted: '-',
      ovulationDayLeft: 0,
      isFertile: false,
      colorHex: '#9CA3AF'
    };
  }

  let selectedDate: Date;
  let lastStart: Date;
  try {
    selectedDate = parseISODate(selectedDateStr);
    lastStart = parseISODate(lastStartStr);
  } catch {
    return {
      cycleDay: 0,
      phaseName: 'E pa konfiguruar',
      phaseDescription: 'Kontrolloni datat e regjistruara te parametrat.',
      nextPeriodDaysLeft: 0,
      nextPeriodDateFormatted: '-',
      ovulationDayLeft: 0,
      isFertile: false,
      colorHex: '#9CA3AF'
    };
  }

  const daysBetween = differenceInDays(selectedDate, lastStart);

  let cycleDay = 1;
  if (daysBetween >= 0) {
    cycleDay = (daysBetween % cLen) + 1;
  } else {
    const absDays = Math.abs(daysBetween);
    const rem = absDays % cLen;
    cycleDay = rem === 0 ? 1 : cLen - rem + 1;
  }

  const ovulationDay = cLen - 14;
  const fertileStart = ovulationDay - 3;
  const fertileEnd = ovulationDay + 1;

  let phaseName = '';
  let phaseDescription = '';
  let colorHex = '';
  let isFertile = false;

  if (cycleDay >= 1 && cycleDay <= pLen) {
    phaseName = 'Faza menstruale';
    phaseDescription = 'Ditët e menstruacioneve. Dhimbjet e lehta dhe lodhja janë të zakonshme; ngrohtësia te barku mund të ndihmojë.';
    colorHex = '#FF3366'; // Crimson Rose
  } else if (cycleDay > pLen && cycleDay < fertileStart) {
    phaseName = 'Faza folikulare';
    phaseDescription = 'Estrogjeni rritet pas menstruacioneve. Mund të keni më shumë energji se në ditët e para.';
    colorHex = '#B9A4FF'; // Lilac
  } else if (cycleDay >= fertileStart && cycleDay <= fertileEnd) {
    phaseName = 'Faza ovuluese';
    phaseDescription = 'Sipas datave tuaja, këto janë ditët më pjellore të ciklit. Është vetëm një vlerësim dhe nuk duhet përdorur si kontracepsion.';
    colorHex = '#F2B84B'; // Gold
    isFertile = true;
  } else {
    phaseName = 'Faza luteale';
    phaseDescription = 'Progesteroni rritet pas ovulimit. Mund të shfaqen shenja të PMS, si fryrje ose ndryshime humori.';
    colorHex = '#8FB0D6'; // Slate blue, distinct from the period colour
  }

  const daysToNext = cycleDay <= cLen ? cLen - cycleDay + 1 : cLen;

  const nextPeriodDate = new Date(selectedDate);
  nextPeriodDate.setDate(selectedDate.getDate() + daysToNext);
  const nextPeriodDateFormatted = formatToAlbanianDate(formatISODate(nextPeriodDate));

  let daysToOvulation = 0;
  if (cycleDay < ovulationDay) {
    daysToOvulation = ovulationDay - cycleDay;
  } else if (cycleDay === ovulationDay) {
    daysToOvulation = 0;
  } else {
    daysToOvulation = (cLen - cycleDay) + ovulationDay;
  }

  return {
    cycleDay,
    phaseName,
    phaseDescription,
    nextPeriodDaysLeft: daysToNext,
    nextPeriodDateFormatted,
    ovulationDayLeft: daysToOvulation,
    isFertile,
    colorHex
  };
}

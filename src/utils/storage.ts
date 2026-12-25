import {assertDailyBaseline} from './dailyEntry';
import { AppSettings, CyclePeriod, PeriodDay } from '../types';
import { parseISODate, formatISODate } from './cycle';
export const DELETION_KEY='hena_deletion_v1';
export const STORAGE_KEYS = { PERIOD_DAYS: 'hena_period_days', CYCLE_PERIODS: 'hena_cycle_periods', SETTINGS: 'hena_settings', TRACKING: 'hena_tracking_v1', PIN_ATTEMPTS: 'hena_pin_attempts', AI_SESSION: 'hena_ai_session' };
export const DEFAULT_SETTINGS: AppSettings = {
  username: 'Vajzë', cycleLength: 28, periodLength: 5,
  lastPeriodStart: (() => { const d = new Date(); d.setDate(d.getDate() - 10); return formatISODate(d); })(),
  isPinEnabled: false, pinCode: '', remindPeriod: true, remindFertile: true, remindDaily: true, remindWater: false
};
function requireValue(ok: boolean): asserts ok { if (!ok) throw new Error('Të dhënat nuk janë të vlefshme. Asgjë nuk u mbishkrua.'); }
const string = (v: unknown, max: number) => typeof v === 'string' && v.length <= max;
function validateSettings(raw: unknown): AppSettings {
  requireValue(!!raw && typeof raw === 'object' && !Array.isArray(raw));
  const s = { ...DEFAULT_SETTINGS, ...raw } as AppSettings;
  requireValue(string(s.username, 80) && s.username.trim().length > 0 && Number.isInteger(s.cycleLength) && s.cycleLength >= 18 && s.cycleLength <= 45 && Number.isInteger(s.periodLength) && s.periodLength >= 2 && s.periodLength <= 10 && s.periodLength <= s.cycleLength);
  parseISODate(s.lastPeriodStart);
  for (const key of ['isPinEnabled', 'remindPeriod', 'remindFertile', 'remindDaily', 'remindWater']) requireValue(typeof s[key] === 'boolean');
  // A hash from utils/pin.ts, or the plain digits that earlier versions saved
  const isHashedPin = string(s.pinCode, 200) && /^pbkdf2:[0-9a-f]{32}:[0-9a-f]{64}$/.test(s.pinCode);
  requireValue(isHashedPin || (string(s.pinCode, 4) && (!s.isPinEnabled || /^\d{4}$/.test(s.pinCode))));
  for (const key of ['remindPill', 'discreetNotifications', 'isOnboardingCompleted']) requireValue(s[key] === undefined || typeof s[key] === 'boolean');
  requireValue(s.appGoal === undefined || ['CYCLE', 'PREGNANCY', 'MENOPAUSE'].includes(s.appGoal));
  requireValue(s.baselineSymptoms === undefined || (Array.isArray(s.baselineSymptoms) && s.baselineSymptoms.length <= 30 && s.baselineSymptoms.every(v => string(v, 200))));
  for (const key of ['pillTime', 'discreetText']) requireValue(s[key] === undefined || string(s[key], 500));
  for (const key of Object.keys(s).filter(k => k.startsWith('water_ml_'))) { parseISODate(key.slice(9)); requireValue(Number.isFinite(s[key]) && s[key] >= 0 && s[key] <= 100000); }
  return s;
}
function validateDays(raw: unknown): PeriodDay[] {
  requireValue(Array.isArray(raw) && raw.length <= 10000);
  const dates = new Set<string>();
  for (const d of raw) {
    requireValue(!!d && typeof d === 'object'); parseISODate(d.dateString); requireValue(!dates.has(d.dateString)); dates.add(d.dateString);
    for (const key of ['flow', 'pain']) requireValue(Number.isInteger(d[key]) && d[key] >= 0 && d[key] <= 3);
    for (const key of ['mood', 'symptoms', 'notes']) requireValue(string(d[key], 20000));
    for (const key of ['bbtTemp', 'cervicalMucus', 'sexualActivity', 'ovulationTest']) requireValue(d[key] === undefined || string(d[key], 500));
  }
  return raw;
}
function validateCycles(raw: unknown): CyclePeriod[] {
  requireValue(Array.isArray(raw) && raw.length <= 10000);
  const ids = new Set<number>(), starts = new Set<string>(); let ongoing = 0;
  for (const c of raw) {
    requireValue(!!c && typeof c === 'object' && Number.isSafeInteger(c.id) && c.id > 0 && !ids.has(c.id)); ids.add(c.id);
    parseISODate(c.startDateString); requireValue(!starts.has(c.startDateString)); starts.add(c.startDateString);
    if (c.endDateString === null) ongoing++; else { parseISODate(c.endDateString); requireValue(c.endDateString >= c.startDateString); }
  }
  requireValue(ongoing <= 1); return raw;
}
export class CyclePeriodConflict extends Error {
  constructor() {
    super('Cikli ka ndryshuar. Kontrolloni historikun e përditësuar dhe zgjidhni përsëri ciklin.');
    this.name = 'CyclePeriodConflict';
  }
}
export class SettingsConflict extends Error {
  constructor() {
    super('Cilësimet kanë ndryshuar. Drafti juaj nuk u ruajt.');
    this.name = 'SettingsConflict';
  }
}

function assertReviewedCycle(current: CyclePeriod | undefined, reviewed?: CyclePeriod) {
  if (reviewed && (!current || current.id !== reviewed.id ||
    current.startDateString !== reviewed.startDateString || current.endDateString !== reviewed.endDateString)) {
    throw new CyclePeriodConflict();
  }
}
// Injected storage supports offline integration tests. No load failure is converted
// to an empty/default record, and each mutation validates before its single write.
export function createHenaStorage(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  function assertReadable(){if(storage.getItem(DELETION_KEY)!==null)throw Error('Fshirja lokale nuk ka përfunduar. Konfirmoni fshirjen përsëri.');}
  function read(key: string, fallback: unknown): unknown { const raw = storage.getItem(key); return raw === null ? fallback : JSON.parse(raw); }
  type Tracking = { version: 1; cycles: CyclePeriod[]; days: PeriodDay[] };
  function loadTracking(): Tracking {
    assertReadable();
    const raw = storage.getItem(STORAGE_KEYS.TRACKING);
    if (raw === null) return {version: 1, cycles: validateCycles(read(STORAGE_KEYS.CYCLE_PERIODS, [])), days: validateDays(read(STORAGE_KEYS.PERIOD_DAYS, []))};
    const parsed = JSON.parse(raw);
    requireValue(!!parsed && parsed.version === 1);
    return {version: 1, cycles: validateCycles(parsed.cycles), days: validateDays(parsed.days)};
  }
  function commitTracking(tracking: Tracking): Tracking {
    validateCycles(tracking.cycles); validateDays(tracking.days);
    return write(STORAGE_KEYS.TRACKING, tracking);
  }
  function loadCyclePeriods(): CyclePeriod[] { return loadTracking().cycles; }
  function loadPeriodDays(): PeriodDay[] { return loadTracking().days; }
  function loadStoredSettings(): AppSettings {
    assertReadable();
    return validateSettings(read(STORAGE_KEYS.SETTINGS, {}));
  }
  function withCycleAnchor(settings: AppSettings): AppSettings {
    const cycles = loadCyclePeriods();
    // Use the canonical cycle date for the display without replacing the stored fallback.
    if (!cycles.length) return settings;
    const lastPeriodStart = cycles.map(c => c.startDateString).sort().slice(-1)[0];
    return {...settings, lastPeriodStart};
  }
  function loadSettings(): AppSettings { return withCycleAnchor(loadStoredSettings()); }
  function write<T>(key: string, value: T): T { storage.setItem(key, JSON.stringify(value)); return value; }
  function saveSettings(s: Partial<AppSettings>, reviewed?: AppSettings): void {
    const stored = loadStoredSettings();
    const current = withCycleAnchor(stored);
    if (!reviewed) {
      write(STORAGE_KEYS.SETTINGS, validateSettings(s));
      return;
    }
    const fields = Object.keys(s);
    const matchesReviewed = (field: string, values: Partial<AppSettings>) => field === 'baselineSymptoms'
      ? JSON.stringify(values.baselineSymptoms) === JSON.stringify(reviewed.baselineSymptoms)
      : Object.is(values[field], reviewed[field]);
    if (fields.some(field => !matchesReviewed(field, current))) throw new SettingsConflict();
    const edited = fields.filter(field => !matchesReviewed(field, s));
    if (!edited.length) return;
    const updates = Object.fromEntries(edited.map(field => [field, s[field]]));
    const next = validateSettings({...stored, ...updates});
    write(STORAGE_KEYS.SETTINGS, next);
    if (storage.getItem(STORAGE_KEYS.SETTINGS) !== JSON.stringify(next)) {
      throw Error('Shkrimi i cilësimeve nuk u konfirmua.');
    }
  }
  function adjustWater(key: string, deltaMl: number): AppSettings {
    requireValue(key.startsWith('water_ml_') && Number.isSafeInteger(deltaMl));
    parseISODate(key.slice('water_ml_'.length));
    const stored = loadStoredSettings();
    const current = withCycleAnchor(stored);
    const previous = stored[key] ?? 0;
    const total = Math.max(0, previous + deltaMl);
    if (total === previous) return current;

    // The derived cycle date is for display only. Persist the original profile with the new total.
    write(STORAGE_KEYS.SETTINGS, validateSettings({...stored, [key]: total}));
    const confirmed = loadSettings();
    requireValue(confirmed[key] === total);
    return confirmed;
  }
  function savePeriodDay(log: PeriodDay, expected?: PeriodDay|null): PeriodDay[] {
    const tracking = loadTracking();
    if(expected!==undefined)assertDailyBaseline(log.dateString,tracking.days.find(d=>d.dateString===log.dateString)??null,expected);
    const days = [log, ...tracking.days.filter(d => d.dateString !== log.dateString)].sort((a,b) => b.dateString.localeCompare(a.dateString));
    commitTracking({...tracking, days});
    const confirmed=loadTracking().days;
    requireValue(JSON.stringify(confirmed.find(d=>d.dateString===log.dateString))===JSON.stringify(log));
    return confirmed;
  }
  function deletePeriodDay(date: string, expected?: PeriodDay): PeriodDay[] {
    parseISODate(date);
    const tracking = loadTracking();
    const current = tracking.days.find(day => day.dateString === date) ?? null;
    if (expected !== undefined) assertDailyBaseline(date, current, expected);
    if (current === null) return tracking.days;

    commitTracking({...tracking, days: tracking.days.filter(day => day.dateString !== date)});
    const confirmed = loadTracking().days;
    requireValue(!confirmed.some(day => day.dateString === date));
    return confirmed;
  }
  function newCycleId(current: CyclePeriod[]): number { return Math.max(Date.now(), ...current.map(c => c.id + 1)); }
  function saveCyclePeriod(startDateString: string, endDateString: string | null, id?: number, reviewed?: CyclePeriod): CyclePeriod[] {
    const tracking = loadTracking(), current = tracking.cycles; loadSettings();
    const stored = current.find(cycle => cycle.id === id);
    assertReviewedCycle(stored, reviewed);
    if (id !== undefined) requireValue(stored !== undefined);
    const record = {id: id ?? newCycleId(current), startDateString, endDateString};
    const cycles = id === undefined ? [record, ...current] : current.map(c => c.id === id ? record : c);
    cycles.sort((a,b) => b.startDateString.localeCompare(a.startDateString));
    commitTracking({...tracking, cycles});
    const confirmed = loadCyclePeriods();
    const saved = confirmed.find(cycle => cycle.id === record.id);
    if (saved?.startDateString !== startDateString || saved.endDateString !== endDateString) {
      throw new Error('Ruajtja e ciklit nuk u konfirmua. Ringarkoni të dhënat.');
    }
    return confirmed;
  }
  function deleteCyclePeriod(id: number, reviewed?: CyclePeriod): CyclePeriod[] {
    const tracking = loadTracking();
    const stored = tracking.cycles.find(cycle => cycle.id === id);
    assertReviewedCycle(stored, reviewed);
    requireValue(stored !== undefined);
    commitTracking({...tracking, cycles: tracking.cycles.filter(c => c.id !== id)});
    const confirmed = loadCyclePeriods();
    if (confirmed.some(cycle => cycle.id === id)) {
      throw new Error('Fshirja e ciklit nuk u konfirmua. Ringarkoni të dhënat.');
    }
    return confirmed;
  }
  function startPeriodToday(date: string): {cycles: CyclePeriod[]; days: PeriodDay[]} {
    parseISODate(date); const tracking = loadTracking(); loadSettings();
    const existingCycle = tracking.cycles.find(c => c.startDateString === date);
    // Repeat taps never reopen a closed cycle or add duplicate entries.
    if (existingCycle) requireValue(existingCycle.endDateString === null);
    if (existingCycle) return {cycles: tracking.cycles, days: tracking.days};
    // This action confirms only a cycle start, not flow intensity, pain or mood.
    // Daily observations remain unchanged until explicitly entered and saved.
    const cycles = [{id: newCycleId(tracking.cycles), startDateString: date, endDateString: null}, ...tracking.cycles];
    const days = tracking.days;
    cycles.sort((a,b) => b.startDateString.localeCompare(a.startDateString));
    days.sort((a,b) => b.dateString.localeCompare(a.dateString));
    const saved = commitTracking({version: 1, cycles, days});
    const confirmed = loadTracking();
    requireValue(JSON.stringify(confirmed) === JSON.stringify(saved));
    return {cycles: confirmed.cycles, days: confirmed.days};
  }
  return {loadSettings,saveSettings,adjustWater,loadPeriodDays,savePeriodDay,deletePeriodDay,loadCyclePeriods,saveCyclePeriod,deleteCyclePeriod,startPeriodToday};
}
const browserStore = () => createHenaStorage(localStorage);
export const loadSettings = () => browserStore().loadSettings();
export function saveSettings(s: AppSettings): void;
export function saveSettings(s: Partial<AppSettings>, reviewed: AppSettings): void;
export function saveSettings(s: Partial<AppSettings>, reviewed?: AppSettings): void {
  return browserStore().saveSettings(s, reviewed);
}
export const adjustWater = (key: string, deltaMl: number) => browserStore().adjustWater(key, deltaMl);
export const loadPeriodDays = () => browserStore().loadPeriodDays();
export const savePeriodDay = (d: PeriodDay, expected?:PeriodDay|null) => browserStore().savePeriodDay(d,expected);
export const deletePeriodDay = (d: string, expected?: PeriodDay) => browserStore().deletePeriodDay(d, expected);
export const loadCyclePeriods = () => browserStore().loadCyclePeriods();
export const saveCyclePeriod = (start: string, end: string | null, reviewed?: CyclePeriod) =>
  browserStore().saveCyclePeriod(start, end, reviewed?.id, reviewed);
export const deleteCyclePeriod = (reviewed: CyclePeriod) => browserStore().deleteCyclePeriod(reviewed.id, reviewed);

export const startPeriodToday = (date: string) => browserStore().startPeriodToday(date);

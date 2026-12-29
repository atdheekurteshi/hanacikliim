import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {build} from 'esbuild';

async function load(entry) {
  const {outputFiles} = await build({
    entryPoints: [new URL(entry, import.meta.url).pathname],
    bundle: true, platform: 'node', format: 'esm', write: false,
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
}
const {getCycleState, getPhaseDays, getRecordedCycleLengths, isRecordedPeriodDay} = await load('../src/utils/cycle.ts');
const {currentLabel, symptomLabels} = await load('../src/utils/labels.ts');
const {doctorReportSections, defaultDoctorReportFields} = await load('../src/utils/doctorReport.ts');

test('phase days for the usual 28-day cycle', () => {
  assert.deepEqual(getPhaseDays(28, 5), {
    MENSTRUALE: {first: 1, last: 5},
    FOLIKULARE: {first: 6, last: 10},
    OVULUESE: {first: 11, last: 15},
    LUTEALE: {first: 16, last: 28},
  });
});

test('the advice names the same phase as the dashboard on every day of every allowed cycle', () => {
  const names = {MENSTRUALE: 'Faza menstruale', FOLIKULARE: 'Faza folikulare', OVULUESE: 'Faza ovuluese', LUTEALE: 'Faza luteale'};
  for (let cycleLength = 18; cycleLength <= 45; cycleLength++) {
    for (let periodLength = 2; periodLength <= 10; periodLength++) {
      const phases = Object.entries(getPhaseDays(cycleLength, periodLength));
      for (let day = 1; day <= cycleLength; day++) {
        const date = new Date(2026, 0, day);
        const dateStr = `2026-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const state = getCycleState(dateStr, {cycleLength, periodLength, lastPeriodStart: '2026-01-01'});
        const matching = phases.filter(([, days]) => days && day >= days.first && day <= days.last);
        assert.deepEqual(matching.map(([key]) => names[key]), [state.phaseName], `${cycleLength}/${periodLength} day ${day}`);
      }
    }
  }
});

test('saved cycles cover their own days; an open one stops at the period length and at today', () => {
  const recorded = (date, cycle, today = '2026-03-31') => isRecordedPeriodDay(date, [{id: 1, ...cycle}], 5, today);
  const closed = {startDateString: '2026-02-27', endDateString: '2026-03-02'};
  assert.deepEqual(['2026-02-26', '2026-02-27', '2026-03-02', '2026-03-03'].map(d => recorded(d, closed)), [false, true, true, false]);
  const open = {startDateString: '2026-03-10', endDateString: null};
  assert.deepEqual(['2026-03-10', '2026-03-14', '2026-03-15'].map(d => recorded(d, open)), [true, true, false]);
  assert.deepEqual(['2026-03-11', '2026-03-12'].map(d => recorded(d, open, '2026-03-11')), [true, false]);
});

test('entries saved with the earlier mixed wording read as the new wording', () => {
  assert.equal(currentLabel('Krem (Creamy)'), 'Kremoz');
  assert.equal(currentLabel('My own words'), 'My own words');
  assert.deepEqual(symptomLabels('Dhimbje menstruale (Cramps), Puchrra (Acne),Dhimbje menstruale'), ['Dhimbje menstruale', 'Puçrra (akne)']);
  assert.deepEqual(symptomLabels(''), []);
});

test('the doctor report counts old and new wording as one symptom', () => {
  const day = (dateString, symptoms) => ({dateString, flow: 0, pain: 0, mood: '', symptoms, notes: ''});
  const days = [day('2026-01-01', 'Puchrra (Acne)'), day('2026-01-02', 'Puçrra (akne)')];
  const sections = doctorReportSections({cycleLength: 28, periodLength: 5}, days, defaultDoctorReportFields);
  assert.ok(sections.some(section => section.lines.includes('Puçrra (akne): 2 ditë')));
});

test('white button text reaches 4.5:1 on the filled button colours', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const channel = value => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  for (const name of ['rose-strong', 'lilac-strong']) {
    const hex = css.match(new RegExp(`--color-${name}: #([0-9A-F]{6})`))[1];
    const [r, g, b] = [0, 2, 4].map(i => channel(parseInt(hex.slice(i, i + 2), 16) / 255));
    const contrast = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
    assert.ok(contrast >= 4.5, `${name}: ${contrast.toFixed(2)}`);
  }
});

test('nothing is predicted until a date is entered', async () => {
  const {createHenaStorage, STORAGE_KEYS} = await load('../src/utils/storage.ts');
  const data = new Map();
  const store = createHenaStorage({getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value)});
  assert.equal(store.loadSettings().lastPeriodStart, '');
  assert.equal(getCycleState('2026-03-10', store.loadSettings()).cycleDay, 0);

  // An unknown date stays unknown after setup, and after a reload
  store.saveSettings({username: 'Test', lastPeriodStart: '', isOnboardingCompleted: true}, store.loadSettings());
  assert.equal(store.loadSettings().lastPeriodStart, '');
  assert.ok(data.has(STORAGE_KEYS.SETTINGS));
  store.saveCyclePeriod('2026-03-01', null);
  assert.equal(getCycleState('2026-03-10', store.loadSettings()).cycleDay, 10);
});

test('cycle lengths come from recorded starts only', () => {
  const cycle = startDateString => ({id: 1, startDateString, endDateString: null});
  assert.deepEqual(getRecordedCycleLengths([]), []);
  assert.deepEqual(getRecordedCycleLengths([cycle('2026-01-01')]), []);
  assert.deepEqual(getRecordedCycleLengths([cycle('2026-02-28'), cycle('2026-01-01'), cycle('2026-01-29')]), [28, 30]);
});

test('texts have no emoji; pictures come from Emoji.tsx, which hides them from screen readers', () => {
  const dir = new URL('../src/components/', import.meta.url);
  for (const name of readdirSync(dir)) {
    const source = readFileSync(new URL(name, dir), 'utf8');
    if (name === 'Emoji.tsx') assert.match(source, /<span aria-hidden="true">\{symbol\}<\/span>/);
    else assert.doesNotMatch(source, /\p{Extended_Pictographic}/u, name);
  }
});

test('moods saved with an emoji read as the plain label', () => {
  assert.equal(currentLabel('🌸 E qetë'), 'E qetë');
  assert.equal(currentLabel('🌧️ E pikëlluar'), 'E pikëlluar');
});

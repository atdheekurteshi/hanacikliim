import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHenaStorage,DEFAULT_SETTINGS,STORAGE_KEYS as K} from '../.test-build/storage.js';
import {getCycleState} from '../.test-build/cycle.js';
const settings={...DEFAULT_SETTINGS,username:'Test',lastPeriodStart:'2026-10-01',isOnboardingCompleted:true};
const log={dateString:'2026-11-02',flow:2,pain:1,mood:'Test',symptoms:'',notes:'Fixture only'};
function fixture(){const data=new Map([['other-app','untouched']]);let failed=false,readFailed=false,writes=0;const storage={getItem(k){if(readFailed)throw Error('read blocked');return data.get(k)??null;},setItem(k,v){if(failed)throw Error('quota');writes++;data.set(k,v);}};return {data,storage,get store(){return createHenaStorage(storage);},get writes(){return writes;},fail(v){failed=v;},failRead(v){readFailed=v;}};}
test('onboarding, cycle start/close and calendar day survive fresh storage adapters',()=>{const f=fixture(),s=f.store;s.saveSettings(settings);s.saveCyclePeriod('2026-11-01',null);s.savePeriodDay(log);let reopened=f.store;assert.equal(reopened.loadSettings().isOnboardingCompleted,true);assert.equal(reopened.loadSettings().username,'Test');assert.equal(reopened.loadSettings().lastPeriodStart,'2026-11-01');assert.equal(getCycleState('2026-11-02',reopened.loadSettings()).cycleDay,2);assert.deepEqual(reopened.loadPeriodDays(),[log]);const [c]=reopened.loadCyclePeriods();reopened.saveCyclePeriod(c.startDateString,'2026-11-05',c.id);reopened=f.store;assert.equal(reopened.loadCyclePeriods()[0].endDateString,'2026-11-05');assert.equal(f.data.get('other-app'),'untouched');});
test('cycle mutation is one canonical write, and edit/delete recalculate anchor on reload',()=>{const f=fixture(),s=f.store;s.saveSettings(settings);s.saveCyclePeriod('2026-10-01','2026-10-05');const n=f.writes;const cycles=s.saveCyclePeriod('2026-11-01','2026-11-05');assert.equal(f.writes,n+1);s.saveCyclePeriod('2026-11-03','2026-11-07',cycles[0].id);assert.equal(f.store.loadSettings().lastPeriodStart,'2026-11-03');s.deleteCyclePeriod(cycles[0].id);assert.equal(f.store.loadSettings().lastPeriodStart,'2026-10-01');});
test('failed onboarding/settings/log/cycle writes preserve durable bytes and throw rather than acknowledge success',()=>{for(const action of [s=>s.saveSettings({...settings,username:'Changed'}),s=>s.savePeriodDay(log),s=>s.saveCyclePeriod('2026-11-01',null)]){const f=fixture();f.store.saveSettings(settings);const before=[...f.data];f.fail(true);assert.throws(()=>action(f.store),/quota/);assert.deepEqual([...f.data],before);f.fail(false);assert.equal(f.store.loadSettings().username,'Test');}});
test('unreadable/corrupt/invalid persisted data never silently defaults or overwrites',()=>{for(const [key,values] of [[K.SETTINGS,['{','null','[]','{"cycleLength":0}','{"lastPeriodStart":"2026-02-30"}','{"isPinEnabled":true,"pinCode":"abc"}']],[K.CYCLE_PERIODS,['{','{}','[null]','[{"id":1,"startDateString":"2026-02-30","endDateString":null}]']],[K.PERIOD_DAYS,['{','{}','[null]',JSON.stringify([{...log,flow:5}])]]])for(const raw of values){const f=fixture();f.data.set(key,raw);const method=key===K.SETTINGS?'loadSettings':key===K.CYCLE_PERIODS?'loadCyclePeriods':'loadPeriodDays';assert.throws(()=>f.store[method]());assert.throws(()=>key===K.PERIOD_DAYS?f.store.savePeriodDay(log):key===K.CYCLE_PERIODS?f.store.saveCyclePeriod('2026-11-01',null):f.store.saveSettings(settings));assert.equal(f.data.get(key),raw);assert.equal(f.writes,0);}});
test('invalid input and unknown cycle edits never write; duplicate starts/ongoing periods rejected',()=>{const f=fixture(),s=f.store;s.saveSettings(settings);for(const action of [()=>s.saveCyclePeriod('2026-02-30',null),()=>s.saveCyclePeriod('2026-11-05','2026-11-01'),()=>s.saveCyclePeriod('2026-11-01',null,123),()=>s.savePeriodDay({...log,pain:-1}),()=>s.saveSettings({...settings,cycleLength:Infinity}),()=>s.saveSettings({...settings,water_ml_2026:5})]){const n=f.writes;assert.throws(action);assert.equal(f.writes,n);}s.saveCyclePeriod('2026-11-01',null);const n=f.writes;assert.throws(()=>s.saveCyclePeriod('2026-11-01',null));assert.throws(()=>s.saveCyclePeriod('2026-11-02',null));assert.equal(f.writes,n);});
test('log edit and removal survive reload without touching settings or other keys',()=>{const f=fixture(),s=f.store;s.saveSettings(settings);s.savePeriodDay(log);s.savePeriodDay({...log,notes:'Edited fixture'});assert.equal(f.store.loadPeriodDays().length,1);assert.equal(f.store.loadPeriodDays()[0].notes,'Edited fixture');s.deletePeriodDay(log.dateString);assert.deepEqual(f.store.loadPeriodDays(),[]);assert.equal(f.store.loadSettings().username,'Test');assert.equal(f.data.get('other-app'),'untouched');});
test('read denial recovers without writes and a lost write acknowledgment reconciles by reloading',()=>{const f=fixture();f.failRead(true);assert.throws(()=>f.store.loadSettings());assert.equal(f.writes,0);f.failRead(false);f.store.saveSettings(settings);const uncertain=createHenaStorage({...f.storage,setItem(k,v){f.storage.setItem(k,v);throw Error('ack lost');}});assert.throws(()=>uncertain.saveSettings({...settings,username:'Durable'}));assert.equal(f.store.loadSettings().username,'Durable');});

test('hydration adjustment is bounded and cannot write unrelated or invalid keys', () => {
 const f = fixture();
 const key = 'water_ml_2026-11-02';
 f.store.saveSettings({...settings, [key]:200});
 assert.equal(f.store.adjustWater(key, -250)[key], 0);
 const writes = f.writes;
 assert.equal(f.store.adjustWater(key, -250)[key], 0);
 assert.equal(f.writes, writes);
 for (const [invalidKey, delta] of [['username',250], ['water_ml_2026-02-30',250], [key,NaN], [key,100001]]) {
  assert.throws(() => f.store.adjustWater(invalidKey, delta));
  assert.equal(f.writes, writes);
 }
 assert.equal(f.store.loadSettings().username, settings.username);
});

test('hydration retains the stored fallback when the last cycle is removed and the app is reopened', () => {
  const f = fixture();
  const key = 'water_ml_2026-11-02';
  f.store.saveSettings({...settings, remindWater: true, 'water_ml_2026-11-01': 500});
  const [cycle] = f.store.saveCyclePeriod('2026-11-01', '2026-11-05');
  f.store.savePeriodDay(log);
  const storedProfile = JSON.parse(f.data.get(K.SETTINGS));
  const trackingBefore = f.data.get(K.TRACKING);
  const writes = f.writes;

  assert.equal(f.store.adjustWater(key, 500).lastPeriodStart, cycle.startDateString);
  assert.equal(f.store.adjustWater(key, -250)[key], 250);
  assert.equal(f.writes, writes + 2);
  assert.deepEqual(JSON.parse(f.data.get(K.SETTINGS)), {...storedProfile, [key]: 250});
  assert.equal(f.data.get(K.TRACKING), trackingBefore);

  f.store.deleteCyclePeriod(cycle.id, cycle);
  const reopened = createHenaStorage(f.storage);
  assert.equal(reopened.loadSettings().lastPeriodStart, storedProfile.lastPeriodStart);
  assert.equal(reopened.loadSettings()[key], 250);
  assert.deepEqual(reopened.loadPeriodDays(), [log]);
});

test('hydration refuses to write when the cycle history cannot be loaded', () => {
  const f = fixture();
  f.store.saveSettings(settings);
  f.data.set(K.TRACKING, '{');
  const before = [...f.data];
  const writes = f.writes;

  assert.throws(() => f.store.adjustWater('water_ml_2026-11-02', 250));
  assert.equal(f.writes, writes);
  assert.deepEqual([...f.data], before);
});

test('cycle add and edit require the written dates to survive local storage readback', () => {
  const f = fixture();
  f.store.saveSettings(settings);
  f.store.savePeriodDay(log);
  const ignored = createHenaStorage({...f.storage, setItem() {}});
  const start = '2026-10-07';
  const end = '2026-10-10';
  assert.throws(() => ignored.saveCyclePeriod(start, null));
  assert.deepEqual(f.store.loadCyclePeriods(), []);

  const [created] = f.store.saveCyclePeriod(start, null);
  assert.throws(() => ignored.saveCyclePeriod(start, end, created.id));
  assert.deepEqual(f.store.loadCyclePeriods(), [created]);

  const editedStart = '2026-10-06';
  const partial = createHenaStorage({
    ...f.storage,
    setItem(key, value) {
      const tracking = JSON.parse(value);
      tracking.cycles[0].startDateString = start;
      f.storage.setItem(key, JSON.stringify(tracking));
    },
  });
  assert.throws(() => partial.saveCyclePeriod(editedStart, end, created.id));
  assert.deepEqual(f.store.loadCyclePeriods(), [{...created, endDateString: end}]);
  assert.deepEqual(f.store.saveCyclePeriod(editedStart, end, created.id), [
    {...created, startDateString: editedStart, endDateString: end},
  ]);
  assert.deepEqual(f.store.loadPeriodDays(), [log]);
});

test('cycle removal requires the target to be absent on readback before confirming', () => {
  const f = fixture();
  f.store.saveSettings(settings);
  const [older] = f.store.saveCyclePeriod('2026-10-07', '2026-10-10');
  const [latest] = f.store.saveCyclePeriod('2026-11-01', '2026-11-05');
  f.store.savePeriodDay(log);
  const ignored = createHenaStorage({...f.storage, setItem() {}});

  assert.throws(() => ignored.deleteCyclePeriod(latest.id));
  assert.deepEqual(f.store.loadCyclePeriods(), [latest, older]);
  assert.equal(f.store.loadSettings().lastPeriodStart, latest.startDateString);
  assert.deepEqual(f.store.deleteCyclePeriod(latest.id), [older]);
  assert.deepEqual(f.store.loadCyclePeriods(), [older]);
  assert.equal(f.store.loadSettings().lastPeriodStart, older.startDateString);
  assert.deepEqual(f.store.loadPeriodDays(), [log]);
});

test('cycle edits and quick close cannot replace a row changed in another tab', () => {
  const f = fixture();
  const [reviewed] = f.store.saveCyclePeriod('2026-11-01', null);
  const [updated] = f.store.saveCyclePeriod('2026-11-02', '2026-11-04', reviewed.id);
  const writes = f.writes;
  for (const [start, end] of [['2026-11-01', '2026-11-05'], ['2026-10-31', null]]) {
    assert.throws(() => f.store.saveCyclePeriod(start, end, reviewed.id, reviewed),
      { name: 'CyclePeriodConflict' });
    assert.deepEqual(f.store.loadCyclePeriods(), [updated]);
    assert.equal(f.writes, writes);
  }
  const [saved] = f.store.saveCyclePeriod(updated.startDateString, '2026-11-06', updated.id, updated);
  assert.equal(saved.endDateString, '2026-11-06');
});

test('cycle deletion requires the reviewed dates and rejects a row already removed', () => {
  const f = fixture();
  const [reviewed] = f.store.saveCyclePeriod('2026-11-01', null);
  const [changed] = f.store.saveCyclePeriod('2026-11-01', '2026-11-06', reviewed.id);
  const writes = f.writes;
  assert.throws(() => f.store.deleteCyclePeriod(reviewed.id, reviewed),
    { name: 'CyclePeriodConflict' });
  assert.equal(f.writes, writes);
  assert.deepEqual(f.store.deleteCyclePeriod(changed.id, changed), []);
  assert.throws(() => f.store.deleteCyclePeriod(changed.id, changed),
    { name: 'CyclePeriodConflict' });
  assert.throws(() => f.store.saveCyclePeriod(changed.startDateString, null, changed.id, changed),
    { name: 'CyclePeriodConflict' });
  assert.equal(f.writes, writes + 1);
});

test('reviewed settings save preserves hydration added elsewhere and leaves the stored cycle fallback alone', () => {
 const f=fixture();
 const store=f.store;
 store.saveSettings(settings);
 store.saveCyclePeriod('2026-11-01','2026-11-05');
 const reviewed=store.loadSettings();
 const key='water_ml_2026-11-02';
 const fallback=JSON.parse(f.data.get(K.SETTINGS)).lastPeriodStart;
 f.store.adjustWater(key,250);
 store.saveSettings({username:'Reviewed update',lastPeriodStart:reviewed.lastPeriodStart},reviewed);
 const saved=JSON.parse(f.data.get(K.SETTINGS));
 assert.equal(saved.username,'Reviewed update');
 assert.equal(saved[key],250);
 assert.equal(saved.lastPeriodStart,fallback);
 assert.equal(store.loadSettings().lastPeriodStart,'2026-11-01');
 assert.equal(fallback,'2026-10-01');
});

test('changed reviewed setting blocks stale save before a write and allows a fresh retry', () => {
 const f=fixture();
 const store=f.store;
 store.saveSettings(settings);
 const reviewed=store.loadSettings();
 f.store.saveSettings({...reviewed,username:'Other edit'});
 const before=f.data.get(K.SETTINGS),writes=f.writes;
 assert.throws(()=>store.saveSettings({username:'Stale draft'},reviewed),{name:'SettingsConflict'});
 assert.equal(f.writes,writes);
 assert.equal(f.data.get(K.SETTINGS),before);
 store.saveSettings({username:'Reviewed retry'},store.loadSettings());
 assert.equal(store.loadSettings().username,'Reviewed retry');
});

test('reviewed settings save reads back exact stored bytes before reporting success', () => {
 const f=fixture();
 const store=f.store;
 store.saveSettings(settings);
 const reviewed=store.loadSettings(),before=f.data.get(K.SETTINGS);
 const dropped=createHenaStorage({...f.storage,setItem(){}});
 assert.throws(()=>dropped.saveSettings({username:'Unconfirmed edit'},reviewed),/nuk u konfirmua/);
 assert.equal(f.data.get(K.SETTINGS),before);
});


test('profile setup saves only reviewed fields and preserves independent hydration and reminders', () => {
  const f = fixture();
  const previous = {
    ...settings, isOnboardingCompleted: false, baselineSymptoms: ['Fixture symptom'],
    isPinEnabled: true, pinCode: '4321', discreetNotifications: false,
  };
  f.store.saveSettings(previous);
  const reviewed = f.store.loadSettings();
  const date = 'water_ml_2026-11-28';
  f.store.adjustWater(date, 250);
  f.store.saveSettings({remindPeriod: false}, f.store.loadSettings());
  const current = f.store.loadSettings();

  f.store.saveSettings({
    username: 'Reviewed profile',
    baselineSymptoms: ['Fixture symptom'],
    isPinEnabled: reviewed.isPinEnabled,
    pinCode: reviewed.pinCode,
    discreetNotifications: reviewed.discreetNotifications,
    isOnboardingCompleted: true,
  }, reviewed);

  assert.deepEqual(f.store.loadSettings(), {...current, username: 'Reviewed profile', isOnboardingCompleted: true});
});

test('profile setup rejects a changed reviewed value before writing and confirms a fresh retry', () => {
  const f = fixture();
  f.store.saveSettings({...settings, baselineSymptoms: ['Earlier']});
  const stale = f.store.loadSettings();
  f.store.saveSettings({...stale, baselineSymptoms: ['Newer']});
  const fresh = f.store.loadSettings();
  const writes = f.writes;
  const draft = {username: 'Setup retry', baselineSymptoms: ['Reviewed again'], isOnboardingCompleted: true};

  assert.throws(() => f.store.saveSettings(draft, stale), {name: 'SettingsConflict'});
  assert.equal(f.writes, writes);
  assert.deepEqual(f.store.loadSettings(), fresh);

  const dropped = createHenaStorage({...f.storage, setItem() {}});
  assert.throws(() => dropped.saveSettings(draft, fresh), /nuk u konfirmua/);
  assert.equal(f.writes, writes);
  assert.deepEqual(f.store.loadSettings(), fresh);

  f.store.saveSettings(draft, fresh);
  assert.equal(f.writes, writes + 1);
  assert.deepEqual(f.store.loadSettings(), {...fresh, ...draft});
});

import {test} from 'node:test';import assert from 'node:assert/strict';
import {dailyEntry,createDailySave} from '../.test-build/dailyEntry.js';
import {createHenaStorage,STORAGE_KEYS} from '../.test-build/storage.js';
const log={dateString:'2026-11-13',flow:0,pain:0,mood:'',symptoms:'',notes:'Draft only'};
const fixture=()=>{const data=new Map();return{data,storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}};};
test('untouched optional fields are absent, not fabricated temperature/activity/test observations',()=>{assert.deepEqual(dailyEntry({...log,bbtTemp:'',sexualActivity:'',ovulationTest:'',cervicalMucus:''}),log);});
test('entered and existing values including explicit no activity/not tested survive',()=>{const entered={...log,bbtTemp:'36.8',sexualActivity:'ASNJË',ovulationTest:'NETESTUAR',cervicalMucus:'Nuk ka'};assert.deepEqual(dailyEntry(entered),entered);});
test('malformed/out-of-form-range temperature rejects before save and preserves draft',async()=>{for(const bbtTemp of ['NaN','Infinity','34.9','40.1','1e2','abc']){const d={...log,bbtTemp};let calls=0;await assert.rejects(createDailySave()(d,()=>calls++));assert.equal(calls,0);assert.equal(d.bbtTemp,bbtTemp);}});
test('duplicate pending submit cannot call storage twice; success releases next explicit save',async()=>{const save=createDailySave();let release,calls=0;const pending=save(log,()=>{calls++;return new Promise(r=>release=r);});assert.equal(await save(log,()=>calls++),false);assert.equal(calls,1);release();assert.equal(await pending,true);assert.equal(await save(log,()=>calls++),true);assert.equal(calls,2);});
test('throw/false acknowledgment preserves draft and allows explicit retry',async()=>{for(const fn of [()=>{throw Error('quota');},()=>false]){const save=createDailySave(),draft=structuredClone(log);await assert.rejects(save(draft,fn));assert.deepEqual(draft,log);assert.equal(await save(draft,()=>true),true);}});
test('save and edit confirm canonical data and survive new adapters without changing unrelated keys',()=>{const f=fixture();f.data.set('other-app','keep');let s=createHenaStorage(f.storage);s.savePeriodDay(log);s=createHenaStorage(f.storage);assert.deepEqual(s.loadPeriodDays(),[log]);s.savePeriodDay({...log,notes:'Edited'});assert.equal(createHenaStorage(f.storage).loadPeriodDays()[0].notes,'Edited');assert.equal(f.data.get('other-app'),'keep');});
test('readback failure or discarded write cannot acknowledge success',()=>{for(const mode of ['discard','read-fail']){const f=fixture();let wrote=false;const s=createHenaStorage({getItem:k=>{if(wrote&&mode==='read-fail')throw Error('readback');return f.storage.getItem(k);},setItem:(k,v)=>{wrote=true;if(mode!=='discard')f.storage.setItem(k,v);}});assert.throws(()=>s.savePeriodDay(log));if(mode==='read-fail')assert.deepEqual(createHenaStorage(f.storage).loadPeriodDays(),[log]);}});
test('lost acknowledgment can be checked by reopening without a blind second write',()=>{const f=fixture();let writes=0;const s=createHenaStorage({...f.storage,setItem(k,v){writes++;f.storage.setItem(k,v);throw Error('ack');}});assert.throws(()=>s.savePeriodDay(log));assert.deepEqual(createHenaStorage(f.storage).loadPeriodDays(),[log]);assert.equal(writes,1);assert.ok(f.data.has(STORAGE_KEYS.TRACKING));});
test('stale editor cannot overwrite newer same-day entry; no extra durable write',()=>{const f=fixture(),s=createHenaStorage(f.storage);s.savePeriodDay(log,null);const baseline=s.loadPeriodDays()[0];s.savePeriodDay({...log,notes:'Other edit'});const before=[...f.data];assert.throws(()=>s.savePeriodDay({...log,notes:'Stale draft'},baseline),/ndryshuar/);assert.deepEqual([...f.data],before);});
test('deleted record is not recreated by an old editor',()=>{const f=fixture(),s=createHenaStorage(f.storage);s.savePeriodDay(log);const baseline=s.loadPeriodDays()[0];s.deletePeriodDay(log.dateString);const before=[...f.data];assert.throws(()=>s.savePeriodDay({...log,notes:'Old'},baseline),/ndryshuar/);assert.deepEqual([...f.data],before);});
test('new-record draft rejects a record created since opening; foreign-date baseline rejects',()=>{const f=fixture(),s=createHenaStorage(f.storage);s.savePeriodDay(log);const before=[...f.data];assert.throws(()=>s.savePeriodDay(log,null),/ndryshuar/);assert.throws(()=>s.savePeriodDay(log,{...log,dateString:'2026-11-12'}),/ndryshuar/);assert.deepEqual([...f.data],before);});
test('unrelated day edits and property ordering do not conflict with current baseline',()=>{const f=fixture(),s=createHenaStorage(f.storage);s.savePeriodDay(log);const baseline=Object.fromEntries(Object.entries(log).reverse());s.savePeriodDay({...log,dateString:'2026-11-12',notes:'Other day'});s.savePeriodDay({...log,notes:'Allowed'},baseline);assert.equal(s.loadPeriodDays().find(d=>d.dateString===log.dateString).notes,'Allowed');assert.equal(s.loadPeriodDays().length,2);});
test('uncertain committed write rejects blind retry, read-only reload preserves bytes, explicit adoption can save',()=>{const f=fixture(),s=createHenaStorage(f.storage);s.savePeriodDay(log,null);const baseline=s.loadPeriodDays()[0];const uncertain=createHenaStorage({...f.storage,setItem(k,v){f.storage.setItem(k,v);throw Error('ack lost');}});const draft={...log,notes:'Durable despite lost ack'};assert.throws(()=>uncertain.savePeriodDay(draft,baseline));assert.throws(()=>s.savePeriodDay(draft,baseline),/ndryshuar/);const before=[...f.data],latest=s.loadPeriodDays()[0];assert.deepEqual([...f.data],before);assert.equal(draft.notes,'Durable despite lost ack');s.savePeriodDay({...latest,notes:'After explicit review'},latest);assert.equal(s.loadPeriodDays()[0].notes,'After explicit review');});
test('corruption/deletion marker still fail closed before optimistic daily writes',()=>{for(const [key,value] of [[STORAGE_KEYS.TRACKING,'{'],['hena_deletion_v1','pending']]){const f=fixture();f.data.set(key,value);const before=[...f.data];assert.throws(()=>createHenaStorage(f.storage).savePeriodDay(log,null));assert.deepEqual([...f.data],before);}});

test('reviewed deletion rejects a newer same-day record and a stale retry after another tab deleted it',()=>{
 const f=fixture(),store=createHenaStorage(f.storage),other=createHenaStorage(f.storage);
 store.savePeriodDay(log);
 const reviewed=store.loadPeriodDays()[0];
 const newer={...log,notes:'Newer note'};
 other.savePeriodDay(newer);
 const before=[...f.data];
 assert.throws(()=>store.deletePeriodDay(log.dateString,reviewed),/ndryshuar/);
 assert.deepEqual([...f.data],before);
 other.deletePeriodDay(log.dateString,newer);
 const removed=[...f.data];
 assert.throws(()=>store.deletePeriodDay(log.dateString,newer),/ndryshuar/);
 assert.deepEqual([...f.data],removed);
});

test('confirmed deletion reopens without the reviewed day and preserves an unrelated day, cycle and keys',()=>{
 const f=fixture(),store=createHenaStorage(f.storage);
 const neighbor={...log,dateString:'2026-11-12'};
 f.data.set('other-app','keep');
 store.savePeriodDay(log);
 const reviewed=store.loadPeriodDays()[0];
 store.savePeriodDay(neighbor);
 store.saveCyclePeriod('2026-11-11','2026-11-12');
 assert.deepEqual(store.deletePeriodDay(log.dateString,reviewed),[neighbor]);
 const reopened=createHenaStorage(f.storage);
 assert.deepEqual(reopened.loadPeriodDays(),[neighbor]);
 assert.equal(reopened.loadCyclePeriods()[0].startDateString,'2026-11-11');
 assert.equal(f.data.get('other-app'),'keep');
});

test('daily deletion reports a discarded or unconfirmed write; reload shows the actual outcome',()=>{
 for(const mode of ['discard','lost-ack','readback-failure']){
  const f=fixture(),normal=createHenaStorage(f.storage);
  normal.savePeriodDay(log);
  let wrote=false;
  const guarded=createHenaStorage({
   getItem(k){if(wrote&&mode==='readback-failure')throw Error('readback');return f.storage.getItem(k);},
   setItem(k,value){
    wrote=true;
    if(mode!=='discard')f.storage.setItem(k,value);
    if(mode==='lost-ack')throw Error('ack');
   }
  });
  assert.throws(()=>guarded.deletePeriodDay(log.dateString,log));
  assert.deepEqual(createHenaStorage(f.storage).loadPeriodDays(),mode==='discard'?[log]:[]);
 }
});

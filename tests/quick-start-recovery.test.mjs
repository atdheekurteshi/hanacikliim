import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createHenaStorage,DEFAULT_SETTINGS,STORAGE_KEYS as K} from '../.test-build/storage.js';
import {createHenaPrivacy} from '../.test-build/privacy.js';

const date='2026-11-21';
const entered={dateString:date,flow:1,pain:3,mood:'My choice',symptoms:'My symptoms',notes:'Shënim ë ç',bbtTemp:'36.8'};
function fixture(){const data=new Map([['another.app','preserved']]);let writes=0;const storage={getItem:k=>data.get(k)??null,setItem(k,v){writes++;data.set(k,v);},removeItem:k=>data.delete(k)};return{data,storage,get writes(){return writes;}};}

test('quick-start records only the explicit cycle start; fresh reload/export contains no invented daily observations',()=>{
 for(const existing of [false,true]){
  const f=fixture();let s=createHenaStorage(f.storage);
  s.saveSettings({...DEFAULT_SETTINGS,username:'Synthetic',isOnboardingCompleted:true,isPinEnabled:true,pinCode:'1234'});
  if(existing)s.savePeriodDay(entered,null);
  const before=f.writes,saved=s.startPeriodToday(date);
  assert.equal(f.writes,before+1);assert.deepEqual(saved.days,existing?[entered]:[]);
  s=createHenaStorage(f.storage);assert.deepEqual(s.loadPeriodDays(),existing?[entered]:[]);
  assert.equal(s.loadCyclePeriods()[0].startDateString,date);assert.equal(s.loadSettings().lastPeriodStart,date);
  const exported=JSON.parse(createHenaPrivacy(f.storage).exportJson());assert.deepEqual(exported.periodDays,existing?[entered]:[]);assert.equal('pinCode' in exported.settings,false);
  const n=f.writes;s.startPeriodToday(date);assert.equal(f.writes,n);assert.equal(f.data.get('another.app'),'preserved');
 }
});

test('quick-start cannot acknowledge silent, mismatched or unreadable commits; uncertain committed start reopens without duplicate writes',()=>{
 for(const mode of ['discard','mismatch','read-denied','lost-ack']){
  const f=fixture();createHenaStorage(f.storage).savePeriodDay(entered,null);const before=f.data.get(K.TRACKING);let attempted=false;
  const storage={...f.storage,getItem(k){if(attempted&&mode==='read-denied'&&k===K.TRACKING)throw Error('read denied');return f.storage.getItem(k);},setItem(k,v){attempted=true;if(mode==='discard')return;if(mode==='mismatch'){const d=JSON.parse(v);d.cycles[0].startDateString='2026-11-20';f.storage.setItem(k,JSON.stringify(d));return;}f.storage.setItem(k,v);if(mode==='lost-ack')throw Error('ack lost');}};
  assert.throws(()=>createHenaStorage(storage).startPeriodToday(date),undefined,mode);
  const reopened=createHenaStorage(f.storage);assert.deepEqual(reopened.loadPeriodDays(),[entered]);assert.equal(f.data.get('another.app'),'preserved');
  if(mode==='discard'){assert.equal(f.data.get(K.TRACKING),before);assert.deepEqual(reopened.loadCyclePeriods(),[]);}
  if(['read-denied','lost-ack'].includes(mode)){assert.equal(reopened.loadCyclePeriods()[0].startDateString,date);const n=f.writes;reopened.startPeriodToday(date);assert.equal(f.writes,n);}
  if(mode==='mismatch')assert.equal(reopened.loadCyclePeriods()[0].startDateString,'2026-11-20');
 }
});

// Actual App handlers/storage with hook/child boundary doubles, not a DOM/browser.
const appCode=(await build({entryPoints:[new URL('../src/App.tsx',import.meta.url).pathname],bundle:true,jsx:'transform',platform:'node',format:'cjs',packages:'external',write:false,plugins:[{name:'child-boundaries',setup(b){b.onResolve({filter:/^\.\/components\//},a=>({path:'child:'+a.path.split('/').at(-1),external:true}));}}]})).outputFiles[0].text;
function app(storage){let cursor=0,tree;const slots=[],effects=[];const React={createElement:(type,props,...children)=>({type,props:{...props,children:children.flat(Infinity)}}),useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v];},useRef(value){const i=cursor++;if(!(i in slots))slots[i]={current:value};return slots[i];},useEffect(fn){const i=cursor++;if(!(i in slots)){slots[i]=true;effects.push(fn);}}};
 const mod={exports:{}};new Function('require','module','exports','localStorage','setTimeout',appCode)(name=>name==='react'?React:name==='react/jsx-runtime'?{jsx:(type,props)=>({type,props:{...props,children:[props.children].flat(Infinity)}}),jsxs:(type,props)=>({type,props:{...props,children:[props.children].flat(Infinity)}})}:name.startsWith('child:')?{[name.slice(6)]:name.slice(6)}:assert.fail(name),mod,mod.exports,storage,()=>0);
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.props?.children??[]).flatMap(nodes)];
 const h={render(){cursor=0;tree=mod.exports.App();if(effects.length){effects.splice(0).forEach(fn=>fn());cursor=0;tree=mod.exports.App();}return tree;},child(name){const n=nodes(tree).find(n=>n.type===name);assert.ok(n,name);return n.props;},nodes:()=>nodes(tree)};h.render();return h;
}
test('actual App onboarding → explicit cycle start → calendar entry/save → diary → cold reopen/export and failed-start recovery',()=>{
 const f=fixture(),h=app(f.storage);h.child('OnboardingModal').onCompleteOnboarding({username:'Synthetic',lastPeriodStart:'2026-10-01'});h.render();
 assert.equal(h.child('SotDashboard').onTogglePeriodStartToday(),true);h.render();assert.deepEqual(createHenaStorage(f.storage).loadPeriodDays(),[]);
 const start=createHenaStorage(f.storage).loadCyclePeriods()[0].startDateString;
 h.child('HenaBottomNav').onTabChange('KALENDARI');h.render();assert.deepEqual(h.child('KalendariView').periodDays,[]);
 const log={...entered,dateString:start};h.child('KalendariView').onSaveLog(log,null);h.render();assert.deepEqual(h.child('KalendariView').periodDays,[log]);
 h.child('HenaBottomNav').onTabChange('DITARI');h.render();assert.deepEqual(h.child('DitariView').periodDays,[log]);
 const reopened=app(f.storage);reopened.child('HenaBottomNav').onTabChange('DITARI');reopened.render();assert.deepEqual(reopened.child('DitariView').periodDays,[log]);assert.deepEqual(JSON.parse(createHenaPrivacy(f.storage).exportJson()).periodDays,[log]);
 const g=fixture();createHenaStorage(g.storage).saveSettings({...DEFAULT_SETTINGS,isOnboardingCompleted:true});
 const failed=app({...g.storage,setItem(k,v){if(k!==K.TRACKING)g.storage.setItem(k,v);}});
 assert.equal(failed.child('SotDashboard').onTogglePeriodStartToday(),false);failed.render();assert.ok(failed.nodes().find(n=>n.props?.role==='alert'));assert.deepEqual(createHenaStorage(g.storage).loadCyclePeriods(),[]);
 const reload=failed.nodes().find(n=>n.type==='button'&&n.props.children.join('')==='Ringarko të dhënat e ruajtura');assert.ok(reload);reload.props.onClick();failed.render();assert.deepEqual(failed.child('SotDashboard').cyclePeriods,[]);assert.equal(g.data.get('another.app'),'preserved');
});

test('actual hydration actions from one render apply each adjustment to saved data', () => {
 const f = fixture();
 const store = createHenaStorage(f.storage);
 const key = 'water_ml_2026-11-21';
 const otherDay = 'water_ml_2026-11-20';
 store.saveSettings({...DEFAULT_SETTINGS, isOnboardingCompleted:true, [otherDay]:500});
 const view = app(f.storage);
 const adjust = view.child('SotDashboard').onUpdateWater;

 store.saveSettings({...store.loadSettings(), username:'Saved elsewhere'});
 assert.equal(adjust(key, 250), true);
 assert.equal(adjust(key, 250), true);
 assert.equal(adjust(key, 500), true);
 assert.equal(adjust(key, -250), true);
 view.render();

 const saved = createHenaStorage(f.storage).loadSettings();
 assert.equal(saved[key], 750);
 assert.equal(saved[otherDay], 500);
 assert.equal(saved.username, 'Saved elsewhere');
 assert.equal(view.child('SotDashboard').settings[key], 750);
 assert.equal(app(f.storage).child('SotDashboard').settings[key], 750);
});

test('actual hydration write uncertainty requires reload before any further adjustment', () => {
 for (const mode of ['silent', 'lost-ack']) {
  const f = fixture();
  const key = 'water_ml_2026-11-21';
  createHenaStorage(f.storage).saveSettings({...DEFAULT_SETTINGS, isOnboardingCompleted:true, [key]:250});
  let fail = true;
  let attempts = 0;
  const storage = {...f.storage, setItem(k, value) {
   attempts++;
   if (fail && mode === 'silent') return;
   f.storage.setItem(k, value);
   if (fail) throw Error('ack lost');
  }};
  const view = app(storage);
  const adjust = view.child('SotDashboard').onUpdateWater;
  assert.equal(adjust(key, 250), false, mode);
  fail = false;
  assert.equal(adjust(key, 250), false, 'the retained handler must wait for reload');
  assert.equal(attempts, 1);
  view.render();
  assert.ok(view.nodes().some(node => node.props?.role === 'alert'));
  const reload = view.nodes().find(node => node.type === 'button' &&
    node.props.children.join('') === 'Ringarko të dhënat e ruajtura');
  reload.props.onClick();
  view.render();
  const recovered = mode === 'silent' ? 250 : 500;
  assert.equal(view.child('SotDashboard').settings[key], recovered);
  assert.equal(view.child('SotDashboard').onUpdateWater(key, -250), true);
  assert.equal(createHenaStorage(f.storage).loadSettings()[key], recovered - 250);
  assert.equal(attempts, 2);
 }
});

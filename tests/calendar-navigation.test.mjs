import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {createHenaStorage} from '../.test-build/storage.js';
// Execute actual calendar handlers with hook doubles; not a browser/React renderer.
const code=buildSync({entryPoints:[new URL('../src/components/KalendariView.tsx',import.meta.url).pathname],bundle:true,jsx:'transform',platform:'node',format:'cjs',packages:'external',write:false}).outputFiles[0].text;
function fixture(date,save=()=>true){
 let cursor=0;const slots=[],effects=[];let props={settings:{cycleLength:28,periodLength:5,lastPeriodStart:''},periodDays:[],selectedDateStr:date,onSelectDate:d=>{props.selectedDateStr=d;},onSaveLog:save,onDeleteLog:()=>{}},tree;
 const React={createElement:(type,props,...children)=>({type,props:{...props,children:children.flat(Infinity)}}),useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>slots[i]=typeof v==='function'?v(slots[i]):v];},useRef(value){const i=cursor++;if(!(i in slots))slots[i]={current:value};return slots[i];},useEffect(fn,deps){const i=cursor++;if(!(i in slots)||deps.some((d,n)=>d!==slots[i][n])){slots[i]=deps;effects.push(fn);}}};
 const mod={exports:{}};new Function('require','module','exports',code)(name=>name==='react'?React:name==='react/jsx-runtime'?{jsx:(type,props)=>({type,props:{...props,children:[props.children].flat(Infinity)}}),jsxs:(type,props)=>({type,props:{...props,children:[props.children].flat(Infinity)}})}:name==='lucide-react'?Object.fromEntries(['ChevronLeft','ChevronRight','Edit3','Trash2','X','Thermometer','Activity','Heart','Check','Sparkles'].map(n=>[n,n])):assert.fail(name),mod,mod.exports);const Calendar=mod.exports.KalendariView;
 const nodes=n=>!n||typeof n!=='object'?[]:[n,...(n.props?.children??[]).flatMap(nodes)];const text=n=>typeof n==='string'||typeof n==='number'?String(n):(n?.props?.children??[]).map(text).join('');
 const h={props,render(){cursor=0;tree=Calendar(props);if(effects.length){effects.splice(0).forEach(f=>f());cursor=0;tree=Calendar(props);}return tree;},nodes:()=>nodes(tree),button(label){const node=nodes(tree).find(n=>n.type==='button'&&(n.props['aria-label']===label||text(n)===label));assert.ok(node,label);return node.props;},heading(){return text(nodes(tree).find(n=>n.type==='h2'));},days(){return nodes(tree).filter(n=>n.type==='button'&&'aria-pressed' in n.props);},modal(){return nodes(tree).find(n=>typeof n.type==='function'&&n.props.selectedDateStr)?.props;}};h.render();return h;
}
test('January31 moves to adjacent February then March without skipped months or selected-date mutation',()=>{
 const h=fixture('2026-01-31');for(const label of ['Shkurt 2026','Mars 2026','Prill 2026']){h.button('Muaji tjetër').onClick();h.render();assert.equal(h.heading(),label);}assert.equal(h.props.selectedDateStr,'2026-01-31');assert.equal(h.days().filter(n=>n.props['aria-pressed']).length,0);
});
test('March31 previous-month and leap February grid retain exact dates on selection',()=>{
 const h=fixture('2024-03-31');h.button('Muaji i kaluar').onClick();h.render();assert.equal(h.heading(),'Shkurt 2024');assert.equal(h.days().length,29);h.days().at(-1).props.onClick();h.render();assert.equal(h.props.selectedDateStr,'2024-02-29');assert.match(h.days().at(-1).props['aria-label'],/29 Shkurt 2024/);assert.equal(h.days().at(-1).props['aria-pressed'],true);h.button('Muaji i kaluar').onClick();h.render();assert.equal(h.heading(),'Janar 2024');
});
test('early-year leap grid does not silently become1900 and navigation remains four-digit bounded',()=>{
 const h=fixture('0000-02-29');assert.equal(h.days().length,29);h.days().at(-1).props.onClick();assert.equal(h.props.selectedDateStr,'0000-02-29');h.button('Muaji i kaluar').onClick();h.render();assert.equal(h.button('Muaji i kaluar').disabled,true);h.button('Muaji i kaluar').onClick();h.render();assert.equal(h.heading(),'Janar 0');const end=fixture('9999-12-31');assert.equal(end.button('Muaji tjetër').disabled,true);end.button('Muaji tjetër').onClick();end.render();assert.equal(end.heading(),'Dhjetor 9999');
});
test('year rollover and externally selected month synchronize without day ambiguity',()=>{
 const h=fixture('2026-12-31');h.button('Muaji tjetër').onClick();h.render();assert.equal(h.heading(),'Janar 2027');h.props.selectedDateStr='2024-02-29';h.render();assert.equal(h.heading(),'Shkurt 2024');assert.equal(h.days().filter(n=>n.props['aria-pressed']).length,1);assert.ok(h.nodes().find(n=>n.type==='h2').props['aria-live']);
});
test('failed calendar save keeps editor open; confirmed save closes and original day survives reload',async()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)},repo=createHenaStorage(storage);let confirmed=false;const log={dateString:'2026-01-31',flow:0,pain:0,mood:'',symptoms:'',notes:'Fixture note'};const h=fixture(log.dateString,(value,expected)=>{if(!confirmed)return false;repo.savePeriodDay(value,expected);return true;});h.button('Regjistro').onClick();h.render();assert.ok(h.modal());assert.equal(await h.modal().onSaveLog(log,null),false);h.render();assert.ok(h.modal());assert.equal(data.size,0);confirmed=true;assert.equal(await h.modal().onSaveLog(log,null),true);h.render();assert.equal(h.modal(),undefined);assert.equal(createHenaStorage(storage).loadPeriodDays()[0].dateString,'2026-01-31');assert.equal(createHenaStorage(storage).loadPeriodDays()[0].notes,'Fixture note');
});
test('day selection is labeled/pressed and cancellation requests no save',()=>{
 let saves=0;const h=fixture('2026-11-15',()=>saves++);assert.ok(h.days().every(n=>/2026$/.test(n.props['aria-label'])));h.button('Regjistro').onClick();h.render();h.modal().onClose();h.render();assert.equal(h.modal(),undefined);assert.equal(saves,0);
});

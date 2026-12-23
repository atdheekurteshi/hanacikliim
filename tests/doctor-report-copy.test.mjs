import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createDoctorReportCopy,defaultDoctorReportFields,doctorReportSections} from '../src/utils/doctorReport.ts';

for (const resolution of ['success','failure']) {
  test(`clipboard deadline releases report controls while a late ${resolution} keeps its write reserved`, async t => {
    t.mock.timers.enable({apis:['setTimeout']});
    const writes = [];
    let resolveWrite, rejectWrite;
    const copy = createDoctorReportCopy(text => {
      writes.push(text);
      if(writes.length===1) return new Promise((resolve,reject)=>{resolveWrite=resolve; rejectWrite=reject;});
      return Promise.resolve();
    });

    const pending = copy('Original report');
    t.mock.timers.tick(9999);
    assert.equal(await copy('Duplicate'), 'waiting');
    t.mock.timers.tick(1);
    assert.equal(await pending, 'timedOut');
    assert.equal(await copy('Copied with a different selection'), 'waiting');
    assert.deepEqual(writes,['Original report']);

    if(resolution==='success') resolveWrite();
    else rejectWrite(Error('Late unavailable clipboard'));
    await new Promise(setImmediate);
    assert.equal(await copy('Newly reviewed report'), 'copied');
    assert.deepEqual(writes,['Original report','Newly reviewed report']);
  });
}

test('a synchronous browser failure releases the clipboard slot',async()=>{
  let calls=0;
  const copy=createDoctorReportCopy(()=>{
    if(++calls===1)throw Error('Clipboard unavailable');
    return Promise.resolve();
  });
  assert.equal(await copy('First'), 'failed');
  assert.equal(await copy('Second'), 'copied');
});

test('the report uses one shared clipboard slot, hides late dialog feedback and keeps print available',()=>{
  const ui=readFileSync(new URL('../src/components/DoctorReportModal.tsx',import.meta.url),'utf8');
  assert.ok(ui.indexOf('const writeReportText = createDoctorReportCopy(') < ui.indexOf('export function DoctorReportModal'));
  assert.match(ui,/if \(dialogRef.current\?\.open\) setCopyStatus\(outcome\)/);
  assert.match(ui,/fieldset disabled=\{copyStatus === 'pending'\}/);
  assert.match(ui,/Printo \/ Ruaj PDF/);
});


test('only a newly selected optional field enters the next report copy',async()=>{
  const written=[];
  const copy=createDoctorReportCopy(async text=>{written.push(text);});
  const settings={username:'Synthetic profile',cycleLength:28,periodLength:5};
  const days=[{dateString:'2026-11-22',flow:1,pain:2,symptoms:'Fixture symptom',notes:'Fixture private note',bbtTemp:'36.6'}];
  const report=fields=>doctorReportSections(settings,days,fields).flatMap(section=>[section.title,...section.lines]).join('\n');
  assert.equal(await copy(report(defaultDoctorReportFields)),'copied');
  assert.equal(await copy(report({...defaultDoctorReportFields,fertility:true})),'copied');
  assert.match(written[0],/Fixture symptom/);
  assert.doesNotMatch(written[0],/36\.6|Fixture private note/);
  assert.match(written[1],/36\.6/);
  assert.doesNotMatch(written[1],/Fixture private note/);
});

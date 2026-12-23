import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import * as icons from 'lucide-react';

// Render the actual wizard at each step with only the step state substituted.
// These checks cover semantic markup. Browser keyboard and screen reader acceptance remain open.
const settings = {
 username:'Fixture',cycleLength:28,periodLength:5,lastPeriodStart:'2026-11-01',
 isPinEnabled:false,pinCode:'',remindPeriod:true,remindFertile:true,remindDaily:true,remindWater:false,
 appGoal:'PREGNANCY',baselineSymptoms:['Cikël i parregullt'],
};
async function render(step: number) {
 const result=await build({
  entryPoints:['src/components/OnboardingModal.tsx'],write:false,bundle:true,format:'cjs',platform:'node',packages:'external',
  plugins:[{name:'wizard-step',setup(builder){
   builder.onLoad({filter:/OnboardingModal\.tsx$/},args=>({
    loader:'tsx',contents:readFileSync(args.path,'utf8').replace('useState<number>(1)',`useState<number>(${step})`),
   }));
  }}],
 });
 const module={exports:{} as any};
 const {createRequire}=await import('node:module');
 new Function('require','module','exports',result.outputFiles[0].text)((name: string) => name === 'lucide-react' ? icons : createRequire(import.meta.url)(name),module,module.exports);
 return renderToStaticMarkup(React.createElement(module.exports.OnboardingModal,{
  settings,conflict:null,onReloadProfile(){},onCompleteOnboarding(){},
 }));
}
test('goal and symptom choices are keyboard buttons with announced selected state',async()=>{
 const goals=await render(2);
 assert.equal((goals.match(/aria-pressed="(?:true|false)"/g)||[]).length,3);
 assert.equal((goals.match(/aria-pressed="true"/g)||[]).length,1);
 assert.match(goals,/<button[^>]*type="button"[^>]*aria-pressed="true"/);
 assert.doesNotMatch(goals,/<button[^>]*>[\s\S]*?<h3/);
 const symptoms=await render(4);
 assert.equal((symptoms.match(/aria-pressed="(?:true|false)"/g)||[]).length,8);
 assert.equal((symptoms.match(/aria-pressed="true"/g)||[]).length,1);
});
test('profile name, date, sliders and privacy controls expose accessible names',async()=>{
 assert.match(await render(1),/aria-label="Emri juaj"/);
 const history=await render(3);
 for(const name of ['Menstruacionet e fundit','Gjatësia e ciklit','Kohëzgjatja e periodave']) {
  assert.ok(history.includes(`aria-label="${name}"`),name);
 }
 assert.match(history,/aria-valuetext="28 Ditë"/);
 assert.match(history,/aria-valuetext="5 Ditë"/);
 const privacy=await render(5);
 for(const name of ['PIN Mbrojtës (4 shifra)','Mënyra Diskrete e Njoftimeve','Teksti diskret në ekran']) {
  assert.ok(privacy.includes(`aria-label="${name}"`),name);
 }
});

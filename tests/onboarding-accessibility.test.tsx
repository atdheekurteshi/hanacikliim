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
test('name, dates, sliders and PIN controls expose accessible names',async()=>{
 assert.match(await render(1),/aria-label="Emri juaj"/);
 const history=await render(2);
 for(const name of ['Menstruacionet e fundit','Gjatësia e ciklit','Kohëzgjatja e menstruacioneve']) {
  assert.ok(history.includes(`aria-label="${name}"`),name);
 }
 assert.match(history,/aria-valuetext="28 ditë"/);
 assert.match(history,/aria-valuetext="5 ditë"/);
 assert.match(await render(3),/aria-label="Kërko PIN me 4 shifra"/);
});
test('setup asks only for what the app uses',async()=>{
 for(const step of [1,2,3]) assert.doesNotMatch(await render(step),/Shtatzëni|menopauz|Njoftim/i);
});

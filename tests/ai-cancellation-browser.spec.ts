import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{
 test.use({viewport});
 test('revoke consent → ignore late result → explicit retry → changed source requires fresh consent',async({page})=>{
  // Serve ai-cancellation-harness.js in a local HTML page with <div id="root">.
  let resolveOld:any,started:any;const entered=new Promise(r=>started=r);
  await page.route('**/api/ai/chat',async route=>{if(!resolveOld){await new Promise<void>(resolve=>{resolveOld=resolve;started();});try{await route.fulfill({json:{text:'Old fixture answer'}});}catch{} }else await route.fulfill({json:{text:'Fresh fixture answer'}});});
  await page.goto(process.env.HENA_CANCEL_HARNESS_URL||'http://127.0.0.1:4194');
  const consent=page.getByRole('checkbox',{name:'Lejoj dërgimin',exact:false}),input=page.getByPlaceholder('Shkruaj një pyetje për Hëna AI...');
  await consent.check();await input.fill('Fixture question');await input.press('Enter');await entered;await consent.uncheck();await expect(input).toBeEnabled();await expect(input).toHaveValue('Fixture question');
  resolveOld();await consent.check();await input.press('Enter');await expect(page.getByText('Fresh fixture answer',{exact:true})).toBeVisible();await expect(page.getByText('Old fixture answer',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Change fixture date',exact:true}).click();await expect(consent).not.toBeChecked();await expect(page.getByText('Fresh fixture answer',{exact:true})).toHaveCount(0);await expect(input).toHaveValue('');
  await consent.check();await page.getByRole('button',{name:'Change fixture source',exact:true}).click();await expect(consent).not.toBeChecked();
 });
});

// Prepared actual-calendar fixture, NOT executed browser acceptance.
import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px month navigation`,()=>{
 test.use({viewport});
 test('January31 → February → day edit/save → reopen/reload retains original day',async({page})=>{
  await page.goto(process.env.HENA_CALENDAR_HARNESS_URL||'http://127.0.0.1:4196');await page.evaluate(()=>localStorage.removeItem('hena_tracking_v1'));await page.reload();await expect(page.getByRole('heading',{name:'Janar 2026',exact:true})).toBeVisible();await page.getByRole('button',{name:'Muaji tjetër',exact:true}).click();await expect(page.getByRole('heading',{name:'Shkurt 2026',exact:true})).toBeVisible();await page.getByRole('button',{name:/28 Shkurt 2026$/}).click();await page.getByRole('button',{name:'Regjistro',exact:true}).click();await page.locator('#daily-notes').fill('Calendar fixture note');await page.getByRole('button',{name:'Ruaj Logun Ditore ✨',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await page.getByRole('button',{name:'Ndrysho',exact:true}).click();await expect(page.locator('#daily-notes')).toHaveValue('Calendar fixture note');await page.reload();await page.getByRole('button',{name:'Muaji tjetër',exact:true}).click();await page.getByRole('button',{name:/28 Shkurt 2026$/}).click();await page.getByRole('button',{name:'Ndrysho',exact:true}).click();await expect(page.locator('#daily-notes')).toHaveValue('Calendar fixture note');
 });
});

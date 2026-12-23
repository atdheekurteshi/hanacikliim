import {test,expect} from '@playwright/test';
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`${viewport.width}px`,()=>{test.use({viewport});test('blank optional biomarkers → failed write retains draft → retry → reopen/reload',async({page})=>{let fail=true;await page.route('**/fixture/save',r=>r.fulfill({status:fail?503:200,json:{}}));await page.goto(process.env.HENA_DAILY_HARNESS_URL||'http://127.0.0.1:4197');await page.evaluate(()=>localStorage.clear());await page.reload();await page.getByRole('button',{name:'Open daily entry'}).click();await page.locator('#daily-notes').fill('Fixture draft');await page.getByRole('button',{name:'Ruaj Logun Ditore ✨'}).click();await expect(page.getByRole('alert')).toBeVisible();await expect(page.locator('#daily-notes')).toHaveValue('Fixture draft');await expect(page.getByTestId('saved')).toHaveText('[]');fail=false;await page.getByRole('button',{name:'Ruaj Logun Ditore ✨'}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByTestId('saved')).toContainText('Fixture draft');await expect(page.getByTestId('saved')).not.toContainText('bbtTemp');await expect(page.getByTestId('saved')).not.toContainText('sexualActivity');await expect(page.getByTestId('saved')).not.toContainText('ovulationTest');await page.reload();await page.getByRole('button',{name:'Open daily entry'}).click();await expect(page.locator('#daily-notes')).toHaveValue('Fixture draft');});
test('pending save locks fields and duplicate submit',async({page})=>{let release,entered,calls=0;const started=new Promise(r=>entered=r);await page.route('**/fixture/save',async r=>{calls++;entered();await new Promise(r=>release=r);await r.fulfill({json:{}});});await page.goto(process.env.HENA_DAILY_HARNESS_URL||'http://127.0.0.1:4197');await page.getByRole('button',{name:'Open daily entry'}).click();await page.getByRole('button',{name:'Ruaj Logun Ditore ✨'}).click();await started;await expect(page.locator('#daily-notes')).toBeDisabled();await expect(page.getByRole('button',{name:'Duke ruajtur…'})).toBeDisabled();await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toBeVisible();expect(calls).toBe(1);release();await expect(page.getByRole('dialog')).toHaveCount(0);});});
for(const viewport of [{width:1280,height:900},{width:390,height:844}])test.describe(`conflict ${viewport.width}px`,()=>{test.use({viewport});test('newer stored version rejects draft; view retains draft; explicit replace then edit/reopen',async({page})=>{
 await page.route('**/fixture/save',r=>r.fulfill({json:{}}));await page.goto(process.env.HENA_DAILY_HARNESS_URL||'http://127.0.0.1:4197');await page.getByRole('button',{name:'Open daily entry'}).click();await page.locator('#daily-notes').fill('My unsaved draft');
 await page.evaluate(()=>localStorage.setItem('hena_tracking_v1',JSON.stringify({version:1,cycles:[],days:[{dateString:'2026-11-13',flow:1,pain:1,mood:'',symptoms:'',notes:'Newer stored note'}]})));
 await page.getByRole('button',{name:'Ruaj Logun Ditore ✨'}).click();await expect(page.getByRole('alert')).toContainText('ndryshuar');await expect(page.locator('#daily-notes')).toHaveValue('My unsaved draft');await page.getByRole('button',{name:'Shfaq versionin e ruajtur pa ndryshuar shënimet'}).click();await expect(page.getByRole('region',{name:'Versioni i ruajtur'})).toContainText('Newer stored note');await expect(page.locator('#daily-notes')).toHaveValue('My unsaved draft');
 await page.getByRole('button',{name:'Zëvendëso shënimet e formularit me versionin e ruajtur'}).click();await expect(page.locator('#daily-notes')).toHaveValue('Newer stored note');await page.locator('#daily-notes').fill('Reviewed edit');await page.getByRole('button',{name:'Ruaj Logun Ditore ✨'}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await page.reload();await page.getByRole('button',{name:'Open daily entry'}).click();await expect(page.locator('#daily-notes')).toHaveValue('Reviewed edit');
});});

for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test.describe(`daily entry keyboard ${viewport.width}px`,()=>{
  test.use({viewport});
  test('tab stays within the editor and Escape returns focus without saving',async({page})=>{
   let writes=0;
   await page.route('**/fixture/save',route=>{writes++;return route.fulfill({json:{}});});
   await page.goto(process.env.HENA_DAILY_HARNESS_URL||'http://127.0.0.1:4197');
   const opener=page.getByRole('button',{name:'Open daily entry'});
   const dialog=page.getByRole('dialog',{name:/Regjistrimi i Ditës/});
   const before=await page.getByTestId('saved').textContent();
   await opener.focus();
   await opener.press('Enter');
   await expect(dialog).toBeVisible();
   await expect(dialog).toHaveJSProperty('open',true);
   await page.locator('#daily-notes').fill('Unsaved keyboard fixture');
   for(let i=0;i<12;i++){
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(node=>document.activeElement===document.body||node.contains(document.activeElement))).toBe(true);
   }
   await page.keyboard.press('Escape');
   await expect(dialog).toHaveCount(0);
   await expect(opener).toBeFocused();
   await expect(page.getByTestId('saved')).toHaveText(before);
   expect(writes).toBe(0);
  });
 });
}

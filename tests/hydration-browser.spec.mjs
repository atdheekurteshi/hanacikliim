// Synthetic browser fixture for the built Hëna frontend. No provider calls.
import {expect, test} from '@playwright/test';

for (const viewport of [{width: 1280, height: 900}, {width: 390, height: 844}]) {
  test.describe(`Hydration save and recovery at ${viewport.width}px`, () => {
    test.use({viewport});
    test('rapid additions, removal, uncertain write, reload and reopen', async ({page}) => {
      await page.addInitScript(() => {
        const key = 'hena_settings';
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, JSON.stringify({isOnboardingCompleted: true, lastPeriodStart: '2026-10-01'}));
          localStorage.setItem('hena_tracking_v1', JSON.stringify({
            version: 1,
            cycles: [{id: 1, startDateString: '2026-11-01', endDateString: '2026-11-05'}],
            days: [],
          }));
        }
        const persist = Storage.prototype.setItem;
        Storage.prototype.setItem = function (name, value) {
          if (name !== key || !window.dropHydrationWrite) persist.call(this, name, value);
        };
      });
      await page.goto(process.env.HENA_PREVIEW_URL || 'http://127.0.0.1:4174');
      const total = ml => page.getByRole('status').filter({hasText: new RegExp(`^${ml} / 2000 ml$`)});
      const add = page.getByRole('button', {name: '+250 ml 🥛', exact: true});

      await add.dblclick();
      await expect(total(500)).toBeVisible();
      await page.getByRole('button', {name: 'Hiq 250 ml', exact: true}).focus();
      await page.keyboard.press('Enter');
      await expect(total(250)).toBeVisible();

      await page.evaluate(() => { window.dropHydrationWrite = true; });
      await add.click();
      await expect(page.getByRole('alert')).toContainText('Ruajtja nuk u konfirmua');
      await page.evaluate(() => { window.dropHydrationWrite = false; });
      await page.getByRole('button', {name: 'Ringarko të dhënat e ruajtura', exact: true}).click();
      await expect(total(250)).toBeVisible();
      await add.click();
      await expect(total(500)).toBeVisible();
      await page.reload();
      await expect(total(500)).toBeVisible();
      const saved = await page.evaluate(() => ({
        profile: JSON.parse(localStorage.getItem('hena_settings')),
        tracking: JSON.parse(localStorage.getItem('hena_tracking_v1')),
      }));
      expect(saved.profile.lastPeriodStart).toBe('2026-10-01');
      expect(saved.tracking.cycles).toEqual([{id: 1, startDateString: '2026-11-01', endDateString: '2026-11-05'}]);
    });
  });
}

for (const viewport of [{width:1280,height:900},{width:390,height:844}]) {
 test.describe(`Settings and hydration at ${viewport.width}px`, () => {
  test.use({viewport});
  test('settings save preserves a hydration update and requires review of a changed profile field',async({page})=>{
   const key='hena_settings';
   await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({username:'Fixture',isOnboardingCompleted:true}));
   },key);
   await page.goto(process.env.HENA_PREVIEW_URL||'http://127.0.0.1:4174');
   const settings=page.getByRole('button',{name:'Cilësimet',exact:true});
   const save=page.getByRole('button',{name:'Ruaj Cilësimet',exact:true});
   const name=page.getByPlaceholder('Shkruani emrin tuaj...');
   await settings.click();
   await name.fill('My draft');
   await page.evaluate(key=>{
    const current=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify({...current,'water_ml_2026-11-28':250}));
   },key);
   await save.click();
   expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key)).toMatchObject({username:'My draft','water_ml_2026-11-28':250});
   await settings.click();
   await name.fill('Conflicting draft');
   await page.evaluate(key=>{
    localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)),username:'Separate update'}));
   },key);
   await save.focus();
   await page.keyboard.press('Enter');
   await expect(page.getByRole('alert')).toContainText('Cilësimet kanë ndryshuar');
   await expect(name).toHaveValue('Conflicting draft');
   expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).username,key)).toBe('Separate update');
   await page.getByRole('button',{name:'Ringarko cilësimet dhe hiq draftin',exact:true}).click();
   await expect(name).toHaveValue('Separate update');
   await name.fill('Reviewed update');
   await save.click();
   await page.reload();
   await settings.click();
   await expect(name).toHaveValue('Reviewed update');
   expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key))['water_ml_2026-11-28'],key)).toBe(250);
  });
 });
}


for (const viewport of [{width: 1280, height: 900}, {width: 390, height: 844}]) {
  test.describe(`Profile setup recovery at ${viewport.width}px`, () => {
    test.use({viewport});
    test('retain the reviewed draft and save a fresh profile without replacing hydration', async ({page}) => {
      await page.addInitScript(() => {
        const key = 'hena_settings';
        if (!localStorage.getItem(key)) {
          localStorage.setItem(key, JSON.stringify({
            username: 'Saved fixture',
            isOnboardingCompleted: true,
            appGoal: 'CYCLE',
            baselineSymptoms: ['Cikël i parregullt'],
            discreetNotifications: false,
          }));
        }
      });
      await page.goto(process.env.HENA_PREVIEW_URL || 'http://127.0.0.1:4174');
      await page.getByRole('button', {name: 'Cilësimet', exact: true}).click();
      await page.getByRole('button', {name: 'Hap konfigurimin', exact: true}).click();
      const name = page.getByPlaceholder('Emri juaj (P.sh. Elena)');
      const next = page.getByRole('button', {name: 'Vazhdo', exact: true});
      const back = page.getByRole('button', {name: 'Mbrapa', exact: true});
      const finish = page.getByRole('button', {name: 'Përfundo & Hap Hënën', exact: true});
      await expect(name).toHaveValue('Saved fixture');
      await name.fill('My retained draft');
      for (let i = 0; i < 4; i++) await next.click();
      await page.evaluate(() => {
        const key = 'hena_settings';
        const profile = JSON.parse(localStorage.getItem(key));
        localStorage.setItem(key, JSON.stringify({
          ...profile, username: 'Another tab', 'water_ml_2026-11-28': 500, remindDaily: false,
        }));
      });
      await finish.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('alert')).toContainText('Profili ka ndryshuar');
      for (let i = 0; i < 4; i++) await back.click();
      await expect(name).toHaveValue('My retained draft');

      await page.getByRole('button', {name: 'Ringarko profilin dhe hiq draftin', exact: true}).click();
      await expect(name).toHaveValue('Another tab');
      await name.fill('Reviewed retry');
      for (let i = 0; i < 4; i++) await next.click();
      await finish.click();
      await expect(finish).toHaveCount(0);
      await page.reload();
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('hena_settings')));
      expect(saved).toMatchObject({
        username: 'Reviewed retry',
        baselineSymptoms: ['Cikël i parregullt'],
        discreetNotifications: false,
        'water_ml_2026-11-28': 500,
        remindDaily: false,
      });
    });
  });
}

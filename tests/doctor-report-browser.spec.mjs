// Uses the built Hëna preview and synthetic local diary data.
import {expect, test} from '@playwright/test';

for (const viewport of [{width: 1280, height: 900}, {width: 390, height: 844}]) {
  test.describe(`Doctor report at ${viewport.width}px`, () => {
    test.use({viewport});
    test('both diary entries open a modal and closing restores focus', async ({page}) => {
      await page.addInitScript(() => {
        localStorage.setItem('hena_settings', JSON.stringify({isOnboardingCompleted: true}));
        localStorage.setItem('hena_tracking_v1', JSON.stringify({
          version: 1,
          cycles: [],
          days: [{
            dateString: '2026-11-22', flow: 1, pain: 2, mood: '', symptoms: 'Lodhje',
            notes: 'Private fixture note', bbtTemp: '36.6',
          }],
        }));
      });
      await page.goto(process.env.HENA_REPORT_PREVIEW_URL || 'http://127.0.0.1:4174');
      await page.getByRole('button', {name: 'Ditari', exact: true}).click();
      const opener = page.getByRole('button', {name: 'Raport për mjekun', exact: true});
      await opener.focus();
      await page.keyboard.press('Enter');

      const dialog = page.getByRole('dialog', {name: 'Eksporto raportin për mjekun'});
      const printReport = page.locator('.hena-print-report');
      await expect(dialog).toBeVisible();
      expect(await dialog.evaluate(node => node.matches(':modal'))).toBe(true);
      await expect(dialog.getByRole('button', {name: 'Mbyll raportin'})).toBeFocused();
      for (let step = 0; step < 12; step++) {
        await page.keyboard.press('Tab');
        expect(await dialog.evaluate(node =>
          node.contains(document.activeElement) || document.activeElement === document.body
        )).toBe(true);
      }

      await expect(printReport).toBeHidden();
      await dialog.getByRole('checkbox', {name: 'Temperatura bazale dhe mukusi'}).check();
      await expect(dialog).toContainText('36.6');
      await page.emulateMedia({media: 'print'});
      await expect(page.locator('.hena-with-doctor-report')).toBeHidden();
      await expect(printReport).toBeVisible();
      await expect(printReport).toContainText('36.6');
      await expect(printReport).not.toContainText('Private fixture note');
      await page.emulateMedia({media: 'screen'});

      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
      await expect(printReport).toHaveCount(0);
      await expect(opener).toBeFocused();

      await page.getByRole('button', {name: 'Statistikat', exact: true}).click();
      const statisticsOpener = page.getByRole('button', {name: 'Raport për mjekun', exact: true});
      await statisticsOpener.focus();
      await page.keyboard.press('Space');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByRole('checkbox', {name: 'Temperatura bazale dhe mukusi'})).not.toBeChecked();
      await dialog.getByRole('button', {name: 'Mbyll raportin'}).click();
      await expect(dialog).toHaveCount(0);
      await expect(statisticsOpener).toBeFocused();
    });
  });
}


for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
 test.describe(`doctor report clipboard recovery at ${viewport.width}px`,()=>{
  test.use({viewport});
  test('a stalled copy frees the controls and only an explicit fresh action copies changed fields',async({page})=>{
   await page.clock.install();
   await page.addInitScript(()=>{
    localStorage.setItem('hena_settings',JSON.stringify({isOnboardingCompleted:true}));
    localStorage.setItem('hena_tracking_v1',JSON.stringify({version:1,cycles:[],days:[{
     dateString:'2026-11-22',flow:1,pain:2,mood:'',symptoms:'Lodhje',notes:'Private fixture note',bbtTemp:'36.6',
    }]}));
    window.reportCopies=[];
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText(text){
     window.reportCopies.push(text);
     if(window.reportCopies.length===1)return new Promise(resolve=>{window.finishOldCopy=resolve;});
     return Promise.resolve();
    }}});
   });
   await page.goto(process.env.HENA_REPORT_PREVIEW_URL||'http://127.0.0.1:4174');
   await page.getByRole('button',{name:'Ditari',exact:true}).click();
   const opener=page.getByRole('button',{name:'Raport për mjekun',exact:true});
   await opener.press('Enter');
   const dialog=page.getByRole('dialog',{name:'Eksporto raportin për mjekun'});
   const copy=dialog.getByRole('button',{name:'Kopjo tekstin',exact:true});
   const temperature=dialog.getByRole('checkbox',{name:'Temperatura bazale dhe mukusi'});
   await copy.click();
   await expect(temperature).toBeDisabled();
   await page.clock.fastForward(10_001);
   await expect(dialog.getByRole('status')).toContainText('Kopjimi nuk u konfirmua në kohë.');
   await expect(temperature).toBeEnabled();
   await expect(dialog.getByRole('button',{name:'Printo / Ruaj PDF'})).toBeEnabled();
   await temperature.check();
   await copy.click();
   await expect(dialog.getByRole('status')).toContainText('Kopjimi i mëparshëm është ende në pritje.');
   expect(await page.evaluate(()=>window.reportCopies.length)).toBe(1);
   await page.evaluate(()=>window.finishOldCopy());
   await expect(dialog.getByRole('status')).not.toContainText('Teksti i raportit u kopjua.');
   await copy.press('Enter');
   await expect(dialog.getByRole('status')).toContainText('Teksti i raportit u kopjua.');
   const copies=await page.evaluate(()=>window.reportCopies);
   expect(copies).toHaveLength(2);
   expect(copies[0]).not.toContain('36.6');
   expect(copies[1]).toContain('36.6');
   expect(copies[1]).not.toContain('Private fixture note');
   await page.keyboard.press('Escape');
   await expect(opener).toBeFocused();
  });
 });
}

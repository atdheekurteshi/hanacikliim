// Synthetic records against the real preview. Requires an available desktop/phone browser.
import {expect, test} from '@playwright/test';

for (const viewport of [{width: 1280, height: 900}, {width: 390, height: 844}]) {
  test.describe(`Cycle record recovery at ${viewport.width}px`, () => {
    test.use({viewport});
    test('unconfirmed add, edit and removal recover from durable cycle history', async ({page}) => {
      await page.addInitScript(() => {
        if (!localStorage.getItem('hena_settings')) {
          localStorage.setItem('hena_settings', JSON.stringify({isOnboardingCompleted: true}));
        }
        const persist = Storage.prototype.setItem;
        Storage.prototype.setItem = function (name, value) {
          if (name !== 'hena_tracking_v1' || !window.dropCycleWrite) {
            persist.call(this, name, value);
          }
        };
      });
      await page.goto(process.env.HENA_PREVIEW_URL || 'http://127.0.0.1:4174');
      const start = page.getByLabel('Data e fillimit', {exact: true});
      const end = page.getByLabel('Data e mbarimit (bosh nëse vazhdojnë)', {exact: true});
      const history = page.getByRole('heading', {name: 'Ciklet e regjistruara', exact: true});
      const edit = page.getByTitle('Ndrysho', {exact: true});
      const save = page.getByRole('button', {name: 'Ruaj ciklin', exact: true});
      const update = page.getByRole('button', {name: 'Ruaj ndryshimet', exact: true});
      const remove = page.getByTitle('Fshij', {exact: true});
      const dropWrites = value => page.evaluate(drop => {window.dropCycleWrite = drop;}, value);
      const recover = async () => {
        await expect(page.getByRole('alert')).toContainText('Ruajtja nuk u konfirmua');
        await dropWrites(false);
        await page.getByRole('button', {name:'Ringarko të dhënat e ruajtura', exact:true}).click();
      };
      const addCycle = async () => {
        await start.fill('2026-10-07');
        await end.fill('2026-10-10');
        await save.focus();
        await page.keyboard.press('Enter');
      };

      await dropWrites(true);
      await addCycle();
      await recover();
      await expect(history).toHaveCount(0);

      await addCycle();
      await expect(history).toBeVisible();
      await edit.click();
      await expect(end).toHaveValue('2026-10-10');
      await end.fill('2026-10-12');
      await dropWrites(true);
      await update.click();
      await recover();
      await edit.click();
      await expect(end).toHaveValue('2026-10-10');
      await end.fill('2026-10-12');
      await update.click();
      await page.reload();
      await edit.click();
      await expect(end).toHaveValue('2026-10-12');
      await page.getByRole('button', {name: 'Anulo', exact: true}).click();

      const confirmRemoval = page.getByRole('button', {name: 'Konfirmo fshirjen', exact: true});
      await remove.click();
      await page.getByRole('dialog').getByRole('button', {name: 'Anulo', exact: true}).click();
      await expect(history).toBeVisible();

      await dropWrites(true);
      await remove.click();
      await confirmRemoval.click();
      await recover();
      await expect(history).toBeVisible();
      await remove.click();
      await confirmRemoval.click();
      await expect(history).toHaveCount(0);
      await page.reload();
      await expect(history).toHaveCount(0);
    });
  });
}

import {expect,test} from '@playwright/test';

for (const viewport of [{width:1280,height:900}, {width:390,height:844}]) {
 test.describe(`PIN correction at ${viewport.width}px`, () => {
  test.use({viewport, hasTouch:viewport.width<768});
  test('wrong PIN permits immediate retry and reload relocks the app', async ({page}) => {
   await page.route('**/api/**', route => route.abort());
   await page.goto(process.env.HENA_UI_URL || 'http://127.0.0.1:4174');
   await page.evaluate(() => {
    localStorage.setItem('hena_settings', JSON.stringify({
     username:'Fixture', isOnboardingCompleted:true, isPinEnabled:true, pinCode:'2468',
    }));
   });
   await page.reload();
   const locked = page.getByRole('heading', {name:'Hëna · Kodi PIN', exact:true});
   await expect(locked).toBeVisible();
   const button = name => page.getByRole('button', {name, exact:true});
   const press = name => viewport.width<768 ? button(name).tap() : button(name).press('Enter');
   for (const digit of '1111') await press(digit);
   await expect(page.getByRole('alert')).toContainText('Kodi PIN është i pasaktë');
   await press('2');
   await expect(page.getByRole('alert')).toHaveCount(0);
   await press('5');
   await press('Fshij shifrën e fundit');
   await expect(page.getByRole('status')).toContainText('1 nga 4');
   for (const digit of '468') await press(digit);
   await expect(locked).toHaveCount(0);
   await page.reload();
   await expect(locked).toBeVisible();
  });
 });
}

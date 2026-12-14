import {expect,test,type Page} from '@playwright/test';

type Report=Window&{
  __spitefall?:{state:{mode:string;ticks:number;replayFrames:number}};
  __spitefallQA?:{placeAt:(x:number,y:number)=>void;advance:(seconds:number)=>void};
};
async function enter(page:Page){
  await page.addInitScript(()=>localStorage.setItem('spitefall:settings',JSON.stringify({quality:'low',mute:true})));
  await page.goto('/?seed=2026-12-14');
  await page.locator('#menu-start').click();
  await expect(page.locator('#shaft')).toBeFocused({timeout:20000});
}
const game=(page:Page)=>page.evaluate(()=>(window as Report).__spitefall?.state);

test('tower keyboard shortcut and reverse navigation both work; nested confirmations stay paused',async({page})=>{
  await enter(page);
  const shaft=page.locator('#shaft'),settings=page.locator('#settings-dialog'),reset=page.locator('#reset-dialog');
  await page.keyboard.press('Tab');
  await expect(page.locator('#altar-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(shaft).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#run-menu')).toBeFocused();
  await expect(page.locator('#toast')).toBeHidden();
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#settings')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(settings).toBeVisible();
  const frozen=(await game(page))?.ticks;
  await page.locator('#reset').click();
  await expect(reset.getByRole('button',{name:'Keep climbing',exact:true})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(reset).toBeHidden();
  await expect(settings).toBeVisible();
  await expect(page.locator('#reset')).toBeFocused();
  expect((await game(page))?.mode).toBe('paused');
  await page.locator('#summary').click();
  await expect(page.locator('#summit-dialog')).toBeVisible();
  await expect(page.locator('#result-stats')).toContainText('Peak altitude');
  await page.keyboard.press('Escape');
  await expect(settings).toBeVisible();
  await expect(page.locator('#summary')).toBeFocused();
  expect((await game(page))?.ticks).toBe(frozen);
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await expect(page.locator('#settings')).toBeFocused();
  await shaft.focus();
  await page.keyboard.press('Shift');
  await expect(page.locator('#toast')).toContainText('No active relic ready.');
});

test('replay removes inactive tower from the tab order and restores the initiating control',async({page})=>{
  test.skip(process.env.VITE_SPITEFALL_QA!=='1','Uses QA-only placement to create a replay');
  await enter(page);
  await page.evaluate(()=>{const qa=(window as Report).__spitefallQA!;qa.placeAt(10.5,55);qa.advance(5)});
  await expect.poll(async()=>(await game(page))?.replayFrames??0).toBeGreaterThan(60);
  const shaft=page.locator('#shaft'),replay=page.locator('#replay'),opener=page.locator('#replay-open');
  await page.keyboard.press('KeyV');
  await expect(replay).toBeVisible();
  await expect(page.locator('#replay-exit')).toBeFocused();
  await expect(shaft).toHaveAttribute('inert','');
  for(let i=0;i<6;i++){
    await page.keyboard.press('Tab');
    await expect(shaft).not.toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(replay).toBeHidden();
  await expect(shaft).toBeFocused();
  await opener.click();
  await expect(replay).toBeVisible();
  await page.locator('#replay-exit').click();
  await expect(opener).toBeFocused();
});

import {expect,test,type Page} from '@playwright/test';

type State={mode:string;seed:string;peak:number;spite:number;charge:number;ticks:number;elapsed:number;player:{x:number;y:number;vx:number;vy:number;grounded:boolean}};
type GameWindow=Window&{__spitefall?:{state:State};__spitefallQA?:{advance:(seconds:number)=>void;placeAt:(x:number,y:number)=>void}};
const state=(page:Page)=>page.evaluate(()=>{
  const s=(window as GameWindow).__spitefall?.state;
  return s?{x:s.player.x,y:s.player.y,vx:s.player.vx,vy:s.player.vy,grounded:s.player.grounded,mode:s.mode,seed:s.seed,peak:s.peak,spite:s.spite,charge:s.charge,ticks:s.ticks,elapsed:s.elapsed}:null;
});
async function startAtTitle(page:Page,path='/'){
  if(process.env.PW_SOFTWARE_GL==='1')await page.addInitScript(()=>{if(!localStorage.getItem('spitefall:settings'))localStorage.setItem('spitefall:settings',JSON.stringify({quality:'low'}))});
  await page.goto(path);
  await expect(page.locator('#menu-screen')).toBeVisible();
}
async function enter(page:Page){
  await page.locator('#menu-start').click();
  await expect(page.locator('#menu-screen')).toBeHidden({timeout:15000});
  await expect.poll(async()=>(await state(page))?.mode,{timeout:15000}).toBe('playing');
}

test('title precedes the engine; settings, help and records return keyboard focus',async({page})=>{
  const engineRequests:string[]=[];
  page.on('request',r=>{if(/\/assets\/(visual|physics|tower)-[^/]+\.js/.test(r.url()))engineRequests.push(r.url())});
  await startAtTitle(page);
  await expect(page.getByRole('heading',{name:'Spitefall',exact:true})).toBeVisible();
  expect(await state(page)).toBeNull();
  for(const [button,dialog] of [['menu-help','help-dialog'],['menu-settings','settings-dialog'],['menu-records','records-dialog']]){
    const trigger=page.locator('#'+button);
    await trigger.focus();await page.keyboard.press('Enter');
    await expect(page.locator('#'+dialog)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#'+dialog)).toBeHidden();
    await expect(trigger).toBeFocused();
  }
  expect(engineRequests).toEqual([]);
  await enter(page);
  await expect(page.locator('#shaft')).toBeFocused();
  expect(engineRequests.length).toBeGreaterThan(0);
});

test('WebGL failure keeps title, Help and settings accessible',async({page})=>{
  await page.addInitScript(()=>{
    const original=HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype,'getContext',{configurable:true,value:function(this:HTMLCanvasElement,kind:string,...args:unknown[]){
      return kind==='webgl2'?null:Reflect.apply(original,this,[kind,...args]);
    }});
  });
  await startAtTitle(page);
  await page.locator('#menu-start').click();
  await expect(page.locator('#menu-status')).toContainText(/(?:WebGL2|graphics)/i,{timeout:15000});
  await expect(page.locator('#menu-screen')).toBeVisible();
  await page.locator('#menu-help').click();
  await expect(page.locator('#help-dialog')).toBeVisible();
  expect(await state(page)).toBeNull();
});

test('a custom tower round-trips its URL without inventing a saved run',async({page})=>{
  await startAtTitle(page);
  await page.locator('#menu-custom summary').click();
  await page.getByLabel('Tower seed').fill('crawler-QA_22');
  await page.locator('#menu-custom-start').click();
  await expect.poll(async()=>(await state(page))?.seed,{timeout:15000}).toBe('crawler-QA_22');
  expect(new URL(page.url()).searchParams.get('seed')).toBe('crawler-QA_22');
  await page.reload();
  await expect(page.locator('#menu-start-label')).toContainText(/shared tower/i);
  await expect(page.locator('#menu-new-daily')).toBeVisible();
  await expect(page.locator('#menu-resume')).toBeHidden();
  await enter(page);
  expect((await state(page))?.seed).toBe('crawler-QA_22');
});

test('pause cancels a held charge, freezes the run, and makes resume primary',async({page})=>{
  await startAtTitle(page);await enter(page);
  await expect.poll(async()=>(await state(page))?.grounded).toBe(true);
  await page.keyboard.down('Space');
  await expect.poll(async()=>(await state(page))?.charge??0).toBeGreaterThan(.15);
  await page.keyboard.press('Escape');
  await page.keyboard.up('Space');
  await expect(page.locator('#menu-screen')).toBeVisible();
  const frozen=await state(page);expect(frozen?.mode).toBe('menu');expect(frozen?.charge).toBe(0);
  await page.waitForTimeout(250);expect(await state(page)).toEqual(frozen);
  await expect(page.locator('#menu-resume')).toBeFocused();
  await page.locator('#menu-start').click();
  await expect(page.locator('#replace-run-dialog')).toBeVisible();
  await expect(page.getByRole('button',{name:'Keep current climb',exact:true})).toBeFocused();
  await page.keyboard.press('Escape');
  expect(await state(page)).toEqual(frozen);
  await page.locator('#menu-custom summary').click();
  await page.locator('#menu-custom-seed').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('#menu-custom')).not.toHaveAttribute('open','');
  await expect(page.locator('#menu-custom summary')).toBeFocused();
  expect(await state(page)).toEqual(frozen);
  await page.locator('#menu-resume').click();
  await expect.poll(async()=>(await state(page))?.mode).toBe('playing');
  expect((await state(page))?.peak).toBeLessThan(.15);
});

test('replacing a live climb with a different tower requires deliberate confirmation',async({page})=>{
  await startAtTitle(page,'/?seed=first-tower');await enter(page);
  await page.locator('#run-menu').click();
  await page.locator('#menu-custom summary').click();
  await page.getByLabel('Tower seed').fill('second-tower');
  await page.locator('#menu-custom-start').click();
  await expect(page.locator('#replace-run-dialog')).toBeVisible();
  expect((await state(page))?.seed).toBe('first-tower');
  await page.locator('#confirm-new-run').click();
  await expect.poll(async()=>(await state(page))?.seed,{timeout:15000}).toBe('second-tower');
  expect(new URL(page.url()).searchParams.get('seed')).toBe('second-tower');
  expect((await state(page))?.peak).toBeLessThan(.15);
});

test('pause freezes altitude, velocity and timer during an actual fall',async({page})=>{
  test.skip(process.env.VITE_SPITEFALL_QA!=='1','Uses QA-only placement to start a fall');
  await startAtTitle(page);await enter(page);
  await page.evaluate(()=>(window as GameWindow).__spitefallQA!.placeAt(10.5,55));
  await page.locator('#run-menu').click();
  const frozen=await state(page);
  const timer=await page.locator('#time').textContent();
  expect(frozen?.mode).toBe('menu');
  expect(frozen?.grounded).toBe(false);
  await page.waitForTimeout(350);
  expect(await state(page)).toEqual(frozen);
  expect(await page.locator('#time').textContent()).toBe(timer);
  await page.keyboard.press('Escape');
  await expect.poll(async()=>(await state(page))?.mode).toBe('playing');
  await page.evaluate(()=>(window as GameWindow).__spitefallQA!.advance(.8));
  expect((await state(page))?.y??60).toBeLessThan(frozen?.y??0);
});

for(const [width,height] of [[320,568],[667,375]])test('touch menu fits '+width+'×'+height+' with an operable primary target',async({browser,baseURL})=>{
  const ctx=await browser.newContext({baseURL,viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage();await startAtTitle(page);
    const menu=page.locator('#menu-screen'),start=page.locator('#menu-start');
    await expect(menu).toBeVisible();await expect(start).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    expect(await menu.evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
    const box=await start.boundingBox();expect(box?.height??0).toBeGreaterThanOrEqual(44);
    const screenshot=await page.screenshot({animations:'disabled'});
    await test.info().attach('menu-'+width,{body:screenshot,contentType:'image/png'});
    await page.locator('#menu-help').tap();await expect(page.locator('#help-dialog')).toBeVisible();
    await page.locator('#help-dialog [data-close]').first().tap();await expect(menu).toBeVisible();
  }finally{await ctx.close()}
});

test('reduced motion chosen from the title persists without starting a run',async({page})=>{
  await page.emulateMedia({reducedMotion:'no-preference'});
  await startAtTitle(page);
  await page.locator('#menu-settings').click();
  await page.locator('#reduce').check();
  await expect(page.locator('html')).toHaveClass(/reduced/);
  await page.locator('#settings-dialog [data-close]').first().click();
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/reduced/);
  await page.locator('#menu-settings').click();
  await expect(page.locator('#reduce')).toBeChecked();
  expect(await state(page)).toBeNull();
});

test('shared menu and Altar fit a notched short landscape viewport',async({browser,baseURL})=>{
  const width=667,height=375,left=44,right=44,bottom=21;
  const context=await browser.newContext({baseURL,viewport:{width,height},isMobile:true,hasTouch:true});
  try{
    const page=await context.newPage();
    const cdp=await context.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,right,bottom,left}});
    const safe=async(selector:string)=>{
      const el=page.locator(selector);
      await expect(el).toBeVisible();
      const bounds=await el.boundingBox();
      if(!bounds)throw Error('Missing safe-area bounds for '+selector);
      expect(bounds.x,selector).toBeGreaterThanOrEqual(left-.1);
      expect(bounds.x+bounds.width,selector).toBeLessThanOrEqual(width-right+.1);
      expect(bounds.y+bounds.height,selector).toBeLessThanOrEqual(height-bottom+.1);
      if(selector!=='#altar-dialog')expect(bounds.height,selector).toBeGreaterThanOrEqual(44);
    };
    await startAtTitle(page,'/?seed=2026-12-14');
    await page.locator('#menu-title').evaluate(()=>document.fonts.ready);
    for(const selector of ['#menu-start','#menu-help','#menu-records','#menu-settings'])await safe(selector);
    await page.locator('#menu-start').tap();
    await expect(page.locator('#altar-open')).toBeEnabled({timeout:30000});
    await page.locator('#altar-open').tap();
    for(const selector of ['#altar-dialog','#altar-dialog header [data-close]','#reroll','#altar-dialog footer [data-close]'])await safe(selector);
    await page.locator('#altar-dialog footer [data-close]').tap();
    await expect(page.locator('#altar-open')).toBeFocused();
  }finally{await context.close()}
});

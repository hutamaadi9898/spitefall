import {expect,test,type Page} from '@playwright/test';

type PerfWindow=Window&{
  __spitefall?:{state:{ticks:number;mode:string};stats:{calls:number;shadows:boolean}},
  __draws:number
};

const runtime=(page:Page)=>page.evaluate(()=>{
  const w=window as unknown as PerfWindow;
  return {frames:w.__draws,debug:w.__spitefall?.state,stats:w.__spitefall?.stats};
});

test.use({viewport:{width:960,height:540}});
test.beforeEach(async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('spitefall:settings',JSON.stringify({quality:'low',mute:true}));
    const w=window as unknown as PerfWindow;
    w.__draws=0;
    const proto=WebGL2RenderingContext.prototype;
    const draw=proto.drawElementsInstanced;
    proto.drawElementsInstanced=function(...args:Parameters<typeof draw>){w.__draws++;return draw.apply(this,args)};
  });
  await page.goto('/');
  await page.locator('#menu-start').click();
  await expect(page.locator('#boot')).toBeHidden({timeout:25000});
  await expect.poll(async()=>Boolean((await runtime(page)).stats?.calls),{timeout:12000}).toBe(true);
});

test('play resumes after idle modal and visibility suspension without hidden catch-up',async({page})=>{
  await page.locator('#help').click();
  await expect(page.locator('#help-dialog')).toBeVisible();
  await expect.poll(async()=>(await runtime(page)).debug?.mode).toBe('paused');
  await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const paused=await runtime(page);
  await page.waitForTimeout(300);
  expect(await runtime(page)).toEqual(paused);
  await page.keyboard.press('Escape');
  await expect.poll(async()=>(await runtime(page)).debug?.ticks??0).toBeGreaterThan(paused.debug?.ticks??0);
  await page.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const hidden=await runtime(page);
  await page.waitForTimeout(300);
  expect(await runtime(page)).toEqual(hidden);
  await page.evaluate(()=>{
    Reflect.deleteProperty(document,'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(async()=>(await runtime(page)).debug?.ticks??0).toBeGreaterThan(hidden.debug?.ticks??0);
});

test('quality toggles shadows even when DPR and backing-store size stay fixed',async({page})=>{
  expect(await page.evaluate(()=>devicePixelRatio)).toBe(1);
  const size=await page.locator('#shaft').evaluate((e:HTMLCanvasElement)=>[e.width,e.height]);
  await expect.poll(async()=>(await runtime(page)).stats?.shadows,{timeout:12000}).toBe(false);
  await page.locator('#settings').click();
  await page.locator('#quality').selectOption('balanced');
  await expect.poll(async()=>(await runtime(page)).stats?.shadows,{timeout:12000}).toBe(true);
  await page.locator('#quality').selectOption('low');
  await expect.poll(async()=>(await runtime(page)).stats?.shadows,{timeout:12000}).toBe(false);
  expect(await page.locator('#shaft').evaluate((e:HTMLCanvasElement)=>[e.width,e.height])).toEqual(size);
});

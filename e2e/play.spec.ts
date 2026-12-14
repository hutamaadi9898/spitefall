import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';

interface Debug {
  state:{mode:string;player:{x:number;y:number;vx:number;vy:number;grounded:boolean};peak:number;spite:number;seed:string;won:boolean;replayFrames:number};
  stats:{calls:number;triangles:number;fixedDt:number};
}
type QAWindow=Window&{__spitefall?:Debug;__spitefallQA?:{placeAt:(x:number,y:number)=>void;advance:(seconds:number)=>void}};

async function debug(page:Page){
  return page.evaluate(()=>{
    const d=(window as QAWindow).__spitefall;
    return d?{...d.state,stats:d.stats}:null;
  });
}
async function boot(page:Page){
  const errors:string[]=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text())});
  if(process.env.PW_SOFTWARE_GL==='1')await page.addInitScript(()=>{if(!localStorage.getItem('spitefall:settings'))localStorage.setItem('spitefall:settings',JSON.stringify({quality:'low'}))});
  await page.goto('/');
  const start=page.locator('#menu-start');if(await start.isVisible())await start.click();
  await expect(page.locator('#shaft')).toBeVisible({timeout:5000});
  await expect(page.locator('#boot')).toBeHidden({timeout:5000});
  await expect.poll(async()=>(await debug(page))?.stats.calls??0).toBeGreaterThan(0);
  return errors;
}
async function advance(page:Page,seconds:number){
  if(process.env.PW_SOFTWARE_GL==='1'&&process.env.VITE_SPITEFALL_QA==='1'){
    await page.evaluate(n=>(window as QAWindow).__spitefallQA?.advance(n),seconds);
  }
}
async function drag(page:Page,dx:number,dy:number,release=true){
  const box=await page.locator('#shaft').boundingBox();
  if(!box)throw Error('Missing stage dimensions');
  const x=box.x+box.width*.5,y=box.y+box.height*.45;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:5});
  if(release)await page.mouse.up();
}
test('production WebGL scene is visible, nonblank, and under draw budgets',async({page})=>{
  const errors=await boot(page);
  const frame=await page.locator('#shaft').screenshot({animations:'disabled'});
  const colors=await page.evaluate(async encoded=>{
    const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();
    const canvas=document.createElement('canvas');canvas.width=32;canvas.height=24;
    const ctx=canvas.getContext('2d')!;ctx.drawImage(image,0,0,32,24);
    const {data}=ctx.getImageData(0,0,32,24);
    const palette=new Set<number>();
    for(let i=0;i<data.length;i+=4)palette.add((data[i]>>4)*256+(data[i+1]>>4)*16+(data[i+2]>>4));
    return palette.size;
  },frame.toString('base64'));
  expect(colors).toBeGreaterThan(8);
  const d=(await debug(page))!;
  expect(d.stats.calls).toBeLessThanOrEqual(80);
  expect(d.stats.triangles).toBeLessThanOrEqual(40000);
  expect(d.stats.triangles).toBeGreaterThan(0);
  expect(d.stats.fixedDt).toBe(1/120);
  expect(errors).toEqual([]);
});
test('two real slingshot launches clear the first two ledges without Spite',async({page})=>{
  const errors=await boot(page);
  await drag(page,-36,140);
  await advance(page,3.7);
  await expect.poll(async()=>(await debug(page))?.peak??0).toBeGreaterThan(3.4);
  await expect.poll(async()=>{
    const p=(await debug(page))?.player;
    return !!p&&p.grounded&&p.y>3.2&&p.x>2.65&&p.x<6.75;
  },{timeout:8500}).toBe(true);
  expect((await debug(page))?.spite).toBe(0);
  await expect(page.locator('#altar-open')).toBeEnabled({timeout:8500});
  await drag(page,34,140);
  await advance(page,3.7);
  await expect.poll(async()=>{
    const p=(await debug(page))?.player;
    return !!p&&p.grounded&&p.y>=7.25&&Math.abs(p.x)<2.4;
  },{timeout:9500}).toBe(true);
  expect(errors).toEqual([]);
});
test('keyboard steering and charge work after Help closes',async({page})=>{
  const errors=await boot(page);
  await page.locator('#help').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('#shaft').focus();
  await page.keyboard.down('ArrowRight');await page.waitForTimeout(75);await page.keyboard.up('ArrowRight');
  await page.keyboard.down('Space');await page.waitForTimeout(900);await page.keyboard.up('Space');
  await advance(page,1.2);
  await expect.poll(async()=>(await debug(page))?.peak??0).toBeGreaterThan(2);
  expect(errors).toEqual([]);
});
test('touch HUD fits a narrow reduced-motion viewport and exposes settings',async({browser,baseURL})=>{
  const ctx=await browser.newContext({baseURL,viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  try{
    const page=await ctx.newPage();const errors=await boot(page);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await expect(page.locator('#touch-charge')).toBeVisible();
    await page.locator('#run-menu').tap();
    await page.locator('#menu-settings').tap();
    const panel=page.getByRole('dialog');
    await expect(panel).toBeVisible();
    await expect(panel.locator('#reduce')).toBeVisible();
    await page.locator('#summary').tap();
    await expect(page.locator('#summit-dialog')).toBeVisible();
    await expect(page.locator('#result-stats .report-metrics dt')).toHaveCount(3);
    await page.locator('#summit-menu').tap();
    await expect(page.locator('#menu-screen')).toBeVisible();
    await expect(page.locator('#menu-resume')).toBeFocused();
    expect(errors).toEqual([]);
  }finally{await ctx.close()}
});
test('pointer cancellation does not launch',async({page})=>{
  const errors=await boot(page);
  await drag(page,-36,140,false);
  await page.locator('#shaft').dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse'});
  await page.mouse.up();
  await page.waitForTimeout(250);
  expect((await debug(page))?.peak??9).toBeLessThan(.12);
  expect(errors).toEqual([]);
});
test('hill-climb opening launch tolerance',async({page})=>{
  const offsets=[-42,-39,-36,-33,-30];
  const landed:boolean[]=[];
  for(const dx of offsets){
    await boot(page);await drag(page,dx,140);await advance(page,3.7);
    try{
      await expect.poll(async()=>{
        const p=(await debug(page))?.player;
        return !!p&&p.grounded&&p.y>3.2&&p.x>2.65&&p.x<6.75;
      },{timeout:5200,intervals:[95,150,230]}).toBe(true);
      landed.push(true);
    }catch{landed.push(false)}
  }
  await test.info().attach('opening-tolerance',{body:JSON.stringify({offsets,landed}),contentType:'application/json'});
  expect(landed.filter(Boolean).length).toBeGreaterThanOrEqual(3);
});
test('UTC seed is stable on reload and changes across midnight',async({page})=>{
  await page.clock.setFixedTime(new Date('2026-12-14T23:59:59Z'));
  await boot(page);const a=(await debug(page))?.seed;expect(a).toBeTruthy();
  await boot(page);expect((await debug(page))?.seed).toBe(a);
  await page.clock.setFixedTime(new Date('2026-12-15T00:00:01Z'));
  await boot(page);expect((await debug(page))?.seed).not.toBe(a);
});
test('55m fall banks Spite, exports clips, buys and scraps a relic, then resets',async({page})=>{
  test.skip(process.env.VITE_SPITEFALL_QA!=='1','Fixture is only compiled in an explicit QA build');
  const errors=await boot(page);
  await page.evaluate(()=>{
    const qa=(window as QAWindow).__spitefallQA;
    if(!qa)throw Error('Missing QA-only placement fixture');
    qa.placeAt(10.5,55);
  });
  await advance(page,5);
  await expect.poll(async()=>(await debug(page))?.spite??0,{timeout:20000}).toBeGreaterThan(95);
  await expect(page.locator('#toast')).toContainText(/SPITE.*FALL/i);
  await expect.poll(async()=>(await debug(page))?.replayFrames??0).toBeGreaterThanOrEqual(60);
  await page.locator('#replay-open').click();
  await expect.poll(async()=>(await debug(page))?.mode).toBe('replay');
  const banked=(await debug(page))!.spite;
  const replayToggle=page.locator('#replay-play');
  const replayProgress=page.locator('#replay-progress');
  if((await replayToggle.textContent())==='Replay again')await replayToggle.click();
  await expect(replayToggle).toHaveText('Pause replay');
  await replayToggle.click();
  await expect(replayToggle).toHaveText('Play replay');
  const frozenReplay=await replayProgress.evaluate((e:HTMLProgressElement)=>e.value);
  await page.waitForTimeout(120);
  expect(await replayProgress.evaluate((e:HTMLProgressElement)=>e.value)).toBe(frozenReplay);
  const webm=page.waitForEvent('download',{timeout:15000});
  await page.locator('#save-clip').click();
  const clip=await webm;
  expect(clip.suggestedFilename()).toMatch(/\.webm$/);
  expect((await readFile(await clip.path())).subarray(0,4).toString('hex')).toBe('1a45dfa3');
  expect((await debug(page))?.spite).toBe(banked);
  await page.locator('#replay-exit').click();
  await expect(page.locator('#altar-open')).toBeEnabled();
  await page.locator('#shaft').focus();await page.keyboard.press('Tab');
  await expect(page.locator('#altar-dialog')).toBeVisible();
  await expect(page.locator('#offers > .offer')).toHaveCount(3);
  const offer=page.locator('#offers > .offer:enabled').first();
  const cost=Number(await offer.getAttribute('data-cost'));expect(cost).toBeGreaterThan(0);
  await offer.click();await expect(page.locator('#sockets .filled')).toHaveCount(1);
  expect((await debug(page))?.spite).toBe(banked-cost);
  await page.locator('#equipped .scrap').click();
  expect((await debug(page))?.spite).toBe(banked-cost/2);
  await page.keyboard.press('Escape');
  await page.locator('#settings').click();await page.locator('#summary').click();
  const png=page.waitForEvent('download');
  await page.locator('#share-png').click();
  await expect(page.locator('#result-stats .report-metrics dt')).toHaveCount(3);
  const bytes=await readFile(await (await png).path());
  expect(bytes.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
  expect([bytes.readUInt32BE(16),bytes.readUInt32BE(20)]).toEqual([1080,1350]);
  await page.locator('#restart').click();
  await page.locator('#confirm-reset').click();
  await expect.poll(async()=>(await debug(page))?.spite).toBe(0);
  expect((await debug(page))?.replayFrames).toBe(0);
  expect(errors).toEqual([]);
});

test('summit requires a held landing and opens a report',async({page})=>{
  test.skip(process.env.VITE_SPITEFALL_QA!=='1','Fixture is only compiled in an explicit QA build');
  const errors=await boot(page);
  await page.evaluate(()=>(window as QAWindow).__spitefallQA!.placeAt(0,500));
  await advance(page,1);
  expect((await debug(page))?.won).toBe(false);
  await advance(page,1.3);
  await expect.poll(async()=>(await debug(page))?.won,{timeout:20000}).toBe(true);
  await expect(page.locator('#summit-dialog')).toBeVisible();
  await expect(page.getByRole('heading',{name:'The Crown is yours.'})).toBeVisible();
  expect(errors).toEqual([]);
});

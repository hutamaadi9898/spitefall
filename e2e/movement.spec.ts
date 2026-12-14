import {expect,test,type Page} from '@playwright/test';

type MovementWindow=Window&{
  __spitefall?:{state:{player:{y:number;settled:boolean;canLaunch:boolean};peak:number;spite:number}};
  __spitefallQA?:{advance:(seconds:number)=>void};
};

const position=(page:Page)=>page.evaluate(()=>(window as MovementWindow).__spitefall?.state);
const settle=(page:Page)=>page.evaluate(()=>(window as MovementWindow).__spitefallQA?.advance(3.7));

async function start(page:Page){
  await page.addInitScript(()=>localStorage.setItem('spitefall:settings',JSON.stringify({quality:'low',reduce:true,mute:true})));
  await page.goto('/?seed=2026-12-14');
  await page.locator('#menu-start').click();
  await expect.poll(async()=>(await position(page))?.player.canLaunch,{timeout:25000}).toBe(true);
}

for(const method of ['keyboard','mouse','touch'] as const){
  test('three taps climb the opening without a direction chord: '+method,async({browser,baseURL})=>{
    const touch=method==='touch';
    const context=await browser.newContext({
      viewport:touch?{width:390,height:844}:{width:1280,height:720},hasTouch:touch,isMobile:touch,baseURL,
    });
    try{
      const page=await context.newPage();
      await start(page);
      const errors:string[]=[];
      page.on('pageerror',e=>errors.push(e.message));
      for(const target of [3.4,7.4,11.2]){
        if(method==='keyboard')await page.keyboard.press('Space');
        else if(method==='mouse')await page.locator('#shaft').click({position:{x:622,y:295}});
        else await page.locator('#touch-charge').tap();
        await settle(page);
        await expect.poll(async()=>{
          const state=await position(page);
          return !!state?.player.settled&&Math.abs(state.player.y-target)<.13;
        },{timeout:12000}).toBe(true);
      }
      expect((await position(page))?.spite).toBe(0);
      expect(errors).toEqual([]);
    }finally{await context.close()}
  });
}

test('a small thumb drift remains a tap, and native cancel launches nothing',async({browser,baseURL})=>{
  const context=await browser.newContext({baseURL,viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
    const page=await context.newPage();
    await start(page);
    const cdp=await context.newCDPSession(page);
    const touch=(type:'touchStart'|'touchMove'|'touchEnd'|'touchCancel',point?:{x:number;y:number})=>
      cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[{...point,id:1}]:[]});
    const jump=await page.locator('#touch-charge').boundingBox();
    if(!jump)throw Error('Jump button not visible');
    await touch('touchStart',{x:jump.x+jump.width/2,y:jump.y+jump.height/2});
    await touch('touchMove',{x:jump.x+jump.width/2,y:jump.y-35});
    await touch('touchEnd');
    await settle(page);
    expect((await position(page))?.peak).toBeLessThan(.15);
    await touch('touchStart',{x:200,y:345});
    await touch('touchMove',{x:210,y:351});
    await touch('touchCancel');
    await settle(page);
    expect((await position(page))?.peak).toBeLessThan(.15);
    await touch('touchStart',{x:200,y:345});
    await touch('touchMove',{x:210,y:351});
    await touch('touchEnd');
    await settle(page);
    await expect.poll(async()=>{
      const p=(await position(page))?.player;
      return !!p?.settled&&p.y>3.2;
    },{timeout:12000}).toBe(true);
  }finally{await context.close()}
});

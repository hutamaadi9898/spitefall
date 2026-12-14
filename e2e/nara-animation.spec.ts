import {expect,test,type Browser,type Page} from '@playwright/test';

interface Debug {
  state:{
    ticks:number;spite:number;peak:number;replayFrames:number;
    player:{x:number;y:number;vx:number;vy:number;grounded:boolean;settled:boolean;canLaunch:boolean};
  };
  stats:{avatar:string;pose:string;phase:string;frame:number;guideDots:number};
}
type AnimationWindow=Window&{
  __spitefall?:Debug;
  __spitefallQA?:{placeAt:(x:number,y:number)=>void;advance:(seconds:number)=>void};
};

async function boot(page:Page,reduce:boolean){
  await page.setViewportSize({width:960,height:540});
  await page.emulateMedia({reducedMotion:reduce?'reduce':'no-preference'});
  await page.addInitScript(lowMotion=>localStorage.setItem('spitefall:settings',
    JSON.stringify({quality:'low',mute:true,reduce:lowMotion})),reduce);
  await page.goto('/?seed=2026-12-14');
  await page.locator('#menu-start').click();
  await expect(page.locator('#shaft')).toBeFocused({timeout:35000});
  await expect.poll(()=>page.evaluate(()=>{
    const d=(window as AnimationWindow).__spitefall;
    return d?.stats.avatar==='illustrated'&&d.stats.pose==='idle'&&d.stats.frame>=0&&d.state.player.grounded;
  }),{timeout:15000}).toBe(true);
}

function observe(page:Page,kind:'idle'|'fall',reduced=false){
  return page.evaluate(({kind,reduced})=>new Promise<{
    finished:boolean;frames:Debug[];final:Debug;airborne:boolean;movement:number;lastSprawl:number;
  }>((resolve,reject)=>{
    const w=window as AnimationWindow;
    const d=w.__spitefall;
    if(!d)throw Error('Missing illustrated game report');
    if(kind==='fall'){
      if(!w.__spitefallQA)throw Error('Missing QA-only drop placement');
      w.__spitefallQA.placeAt(10.5,55);
      // Skip only the slow opening part of freefall, never contact or recovery.
      w.__spitefallQA.advance(1.6);
      const p=d.state.player;
      if(p.grounded||p.y<=6||p.vy>=0)throw Error('Drop fixture must still be well above contact');
    }
    const begin=d.state;
    let airborne=false,movement=0,lastSprawl=-1,firstLanding=-1;
    const frames:Debug[]=[];
    let last:Debug={state:begin,stats:d.stats},raf=0;
    function finish(finished:boolean){
      cancelAnimationFrame(raf);
      clearTimeout(wall);
      resolve({finished,frames,final:last,airborne,movement,lastSprawl});
    }
    function sample(){
      try{
        const state=d!.state,stats=d!.stats,p=state.player;
        const old=frames.at(-1);
        last={state,stats};
        if(!old||stats.frame!==old.stats.frame||stats.phase!==old.stats.phase||p.grounded!==old.state.player.grounded)
          frames.push(last);
        movement=Math.max(movement,Math.hypot(p.x-begin.player.x,p.y-begin.player.y));
        airborne ||= !p.grounded;
        if(airborne&&p.grounded&&state.spite>0&&firstLanding<0)firstLanding=state.ticks;
        if(stats.phase==='sprawl')lastSprawl=state.ticks;
        if(kind==='idle'&&state.ticks-begin.ticks>=(reduced?180:396))return finish(true);
        if(kind==='fall'&&firstLanding>=0&&state.ticks-firstLanding>=108&&p.settled&&p.canLaunch&&stats.phase==='idle')
          return finish(true);
        if(state.ticks-begin.ticks>1250)return finish(false);
        raf=requestAnimationFrame(sample);
      }catch(e){clearTimeout(wall);reject(e)}
    }
    const wall=window.setTimeout(()=>finish(false),35000);
    raf=requestAnimationFrame(sample);
  }),{kind,reduced});
}

for(const reduce of [false,true]){
  test('Nara’s grounded idle '+(reduce?'holds one cel in reduced motion':'exposes authored cels'),async({page},info)=>{
    await boot(page,reduce);
    const trace=await observe(page,'idle',reduce);
    await info.attach('idle-exposures',{body:JSON.stringify(trace),contentType:'application/json'});
    expect(trace.finished).toBe(true);
    expect(trace.airborne).toBe(false);
    expect(trace.movement).toBeLessThan(.02);
    expect(trace.final.state.spite).toBe(0);
    expect(trace.frames.length).toBeGreaterThan(0);
    expect(trace.frames.every(({stats})=>stats.avatar==='illustrated'&&stats.pose==='idle'&&stats.frame>=0)).toBe(true);
    const distinct=new Set(trace.frames.map(({stats})=>stats.frame)).size;
    if(reduce)expect(distinct).toBe(1);
    else expect(distinct).toBe(9);
  });
}

async function drop(browser:Browser,baseURL:string|undefined,reduce:boolean){
  const context=await browser.newContext({baseURL});
  try{
    const page=await context.newPage();
    await boot(page,reduce);
    return await observe(page,'fall');
  }finally{await context.close()}
}

test('a real long fall sprawls and recovers without changing the landing',async({browser,baseURL},info)=>{
  test.skip(process.env.VITE_SPITEFALL_QA!=='1','Drop placement only exists in an explicit QA build');
  test.setTimeout(process.env.PW_SOFTWARE_GL==='1'?125000:60000);
  const trace=await drop(browser,baseURL,false),reduced=await drop(browser,baseURL,true);
  await info.attach('long-fall-exposures',{body:JSON.stringify({normal:trace,reduced}),contentType:'application/json'});
  for(const {mode,expected} of [{mode:trace,expected:'motion'},{mode:reduced,expected:'static'}] as const){
    expect(mode.finished).toBe(true);
    expect(mode.airborne).toBe(true);
    const prone=mode.frames.filter(({stats})=>stats.phase==='sprawl');
    const artFrames=new Set(prone.map(({stats})=>stats.frame)).size;
    if(expected==='motion')expect(artFrames).toBeGreaterThan(1);
    else expect(artFrames).toBe(1);
    expect(prone.every(({stats})=>stats.avatar==='illustrated'&&stats.frame>=0)).toBe(true);
    expect(prone.some(({state})=>state.player.grounded)).toBe(true);
    expect(prone.every(({stats})=>stats.guideDots===0)).toBe(true);
    expect(mode.lastSprawl).toBeLessThan(mode.final.state.ticks);
    expect(mode.final.stats.phase).toBe('idle');
    expect(mode.final.state.player.canLaunch).toBe(true);
    expect(mode.final.state.player.y).toBeCloseTo(0,1);
    expect(mode.final.state.spite).toBeGreaterThan(95);
    expect(mode.final.state.replayFrames).toBeGreaterThanOrEqual(60);
    const {vx,vy}=mode.final.state.player;
    expect(Math.abs(vx)+Math.abs(vy)).toBeLessThan(.10);
  }
  const recoil=trace.frames.filter(({stats})=>stats.phase==='recoil');
  expect(recoil.length).toBeGreaterThan(0);
  expect(recoil.every(({state})=>!state.player.grounded)).toBe(true);
  expect(recoil[0].state.ticks).toBeLessThan(trace.frames.find(({stats})=>stats.phase==='sprawl')!.state.ticks);
  expect(trace.final.state.player.x).toBeCloseTo(reduced.final.state.player.x,1);
  expect(trace.final.state.player.y).toBeCloseTo(reduced.final.state.player.y,2);
  expect(trace.final.state.spite).toBe(reduced.final.state.spite);
});

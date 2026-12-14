import { chromium } from 'playwright';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';

const url = process.env.PROFILE_URL ?? 'http://127.0.0.1:4185/';
const duration = Number(process.env.PROFILE_MS ?? 1800);
const loops = Number(process.env.PROFILE_RUNS ?? 1);
const executablePath = process.env.PW_CHROMIUM_EXECUTABLE;
const scenarios = [
  {name:'menu',viewport:{width:1280,height:720},start:false},
  {name:'camp-balanced',viewport:{width:1280,height:720}},
  {name:'modal-balanced',viewport:{width:1280,height:720},modal:true},
  {name:'hidden-synthetic',viewport:{width:1280,height:720},hidden:true},
  {name:'charging-balanced',viewport:{width:1280,height:720},charge:true},
  {name:'fall-effects',viewport:{width:1280,height:720},fall:true, quality:'low'},
  {name:'mobile-reduced',viewport:{width:390,height:844},mobile:true,reduced:true,quality:'balanced',dpr:2},
];
const filtered = process.argv.slice(2);
const browser = await chromium.launch({executablePath,args:process.env.PW_SOFTWARE_GL==='0'?[]:['--in-process-gpu','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
const round = value => Math.round(value*100)/100;
try{
  for(let repetition=0;repetition<loops;repetition++)for(const sc of scenarios){
    if(filtered.length&&!filtered.includes(sc.name))continue;
    const ctx=await browser.newContext({viewport:sc.viewport,deviceScaleFactor:sc.dpr??1,hasTouch:!!sc.mobile,isMobile:!!sc.mobile,reducedMotion:sc.reduced?'reduce':'no-preference'});
    const page=await ctx.newPage();
    const downloads=new Map(),pending=new Set(),errors=[];
    page.on('response',res=>{
      if(!res.url().startsWith(new URL(url).origin)||res.status()>=400)return;
      const job=res.body().then(body=>downloads.set(res.url(),[body.length,gzipSync(body,{level:9}).length])).catch(()=>{});
      pending.add(job);void job.then(()=>pending.delete(job));
    });
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    page.setDefaultTimeout(30000);
    await page.addInitScript(quality=>{
      localStorage.setItem('spitefall:settings',JSON.stringify({quality,mute:true}));
      let callbacks=0, draws=0, uploads=0, uploadBytes=0;
      window.__profiler=()=>({callbacks,draws,uploads,uploadBytes});
      const raf=window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame=fn=>raf(t=>{callbacks++;fn(t)});
      for(const name of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced','bufferSubData']){
        const proto=WebGL2RenderingContext.prototype;
        const orig=proto[name];
        proto[name]=function(...args){
          if(name==='bufferSubData'){
            uploads++;
            uploadBytes+=(args[4]??(args[2]?.length-(args[3]??0)))*(args[2]?.BYTES_PER_ELEMENT??1)||0;
          }else draws++;
          return orig.apply(this,args);
        };
      }
    },sc.quality??'balanced');
    const cdp=await ctx.newCDPSession(page);
    await cdp.send('Performance.enable');
    const started=performance.now();
    await page.goto(url,{waitUntil:'networkidle'});
    await page.locator('#menu-start').waitFor();
    await Promise.all(Array.from(pending));
    const menuResources=Array.from(downloads.values());
    const menuReadyMs=performance.now()-started;
    let firstFrameMs=null;
    if(sc.start!==false){
      const load=performance.now();
      await page.locator('#menu-start').click();
      await page.waitForFunction(()=>document.documentElement.dataset.screen==='play'&&window.__spitefall?.stats.calls>0).catch(async e=>{console.error(errors,await page.locator('body').innerText());throw e});
      firstFrameMs=performance.now()-load;
      await page.waitForLoadState('networkidle');
    }
    await Promise.all(Array.from(pending));
    if(sc.modal)await page.locator('#help').click();
    if(sc.hidden)await page.evaluate(()=>{
      Object.defineProperty(document,'hidden',{configurable:true,value:true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(400);
    if(sc.charge){
      await page.locator('#shaft').focus();
      await page.keyboard.down('Space');
    }
    if(sc.fall)await page.evaluate(()=>{
      if(!window.__spitefallQA)throw Error('Fall benchmark requires build with VITE_SPITEFALL_QA=1');
      window.__spitefallQA.placeAt(10.5,55);
    });
    const begin=await page.evaluate(()=>({gpu:window.__profiler(),ticks:window.__spitefall?.state.ticks??0}));
    const before=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
    const frames=await page.evaluate(ms=>new Promise(resolve=>{
      const gaps=[],samples=[];
      let last=performance.now();
      const start=last;
      function tick(now){
        gaps.push(now-last);
        last=now;
        if(window.__spitefall)samples.push(window.__spitefall.stats);
        if(now-start>=ms){resolve({gaps:gaps.slice(1),samples,elapsed:now-start});return}
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }),duration);
    const after=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
    const end=await page.evaluate(()=>({gpu:window.__profiler(),state:window.__spitefall?.state??null,
      device:document.getElementById('shaft')?.width+'×'+document.getElementById('shaft')?.height}));
    if(sc.charge)await page.keyboard.up('Space');
    const percentile=p=>frames.gaps.sort((a,b)=>a-b)[Math.min(frames.gaps.length-1,Math.floor(frames.gaps.length*p))]??null;
    const sums=arr=>arr.reduce((total,qty)=>[total[0]+qty[0],total[1]+qty[1]],[0,0]);
    console.log(JSON.stringify({
      scenario:sc.name,repetition,errors,device:end.device,menuBytes:sums(menuResources),bytesToScene:sums([...downloads.values()]),
      menuReadyMs:round(menuReadyMs),firstFrameMs:firstFrameMs===null?null:round(firstFrameMs),
      sampledWallMs:round(frames.elapsed),rafGapCount:frames.gaps.length,rafP50Ms:percentile(.5)===null?null:round(percentile(.5)),rafP95Ms:percentile(.95)===null?null:round(percentile(.95)),
      appRafs:end.gpu.callbacks-begin.gpu.callbacks-(frames.gaps.length+1),
      glDraws:end.gpu.draws-begin.gpu.draws,
      glUploads:end.gpu.uploads-begin.gpu.uploads,
      glUploadBytes:end.gpu.uploadBytes-begin.gpu.uploadBytes,
      glBytesPerDraw:round((end.gpu.uploadBytes-begin.gpu.uploadBytes)/Math.max(1,end.gpu.draws-begin.gpu.draws)),
      jsMs:round((after.ScriptDuration-before.ScriptDuration)*1000),
      taskMs:round((after.TaskDuration-before.TaskDuration)*1000),
      heapUsedMiB:round(after.JSHeapUsedSize/1048576),
      maxCalls:Math.max(0,...frames.samples.map(s=>s.calls)),maxTris:Math.max(0,...frames.samples.map(s=>s.triangles)),
      simTicks:(end.state?.ticks??0)-begin.ticks,mode:end.state?.mode??'title',altitude:round(end.state?.player.y??0),
    }));
    await ctx.close();
  }
}finally{await browser.close()}

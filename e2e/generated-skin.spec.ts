import {expect,test} from '@playwright/test';

for(const [width,height,touch,poster] of [
  [1280,720,false,'skyward-cover.webp'],
  [320,568,true,'skyward-cover-mobile.webp'],
] as const){
  test('skybound art loads on demand at '+width+'px',async({browser,baseURL})=>{
    const ctx=await browser.newContext({
      baseURL,viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',
    });
    try{
      const page=await ctx.newPage();
      const artRequests:string[]=[],art=new Set<string>(),engine:string[]=[],errors:string[]=[];
      page.on('request',request=>{
        const p=new URL(request.url()).pathname;
        if(p.includes('/art/'))artRequests.push(p.split('/').at(-1)!);
      });
      page.on('response',r=>{
        const p=new URL(r.url()).pathname;
        if(p.includes('/art/')&&r.ok())art.add(p.split('/').at(-1)!);
        if(/\/assets\/(physics|visual|tower)-[^/]+\.js/.test(p))engine.push(p);
        if(r.status()>=400)errors.push(r.status()+' '+p);
      });
      page.on('pageerror',err=>errors.push(err.message));
      await page.addInitScript(()=>localStorage.setItem('spitefall:settings',JSON.stringify({quality:'low',mute:true})));
      await page.goto('/');
      const hero=page.locator('#menu-screen img').first();
      await expect(hero).toBeVisible();
      await expect.poll(()=>hero.evaluate((img:HTMLImageElement,name)=>img.complete&&img.naturalWidth>0&&new URL(img.currentSrc).pathname.endsWith('/'+name),poster)).toBe(true);
      expect(artRequests).toEqual([poster]);
      expect([...art]).toEqual([poster]);
      expect(engine).toHaveLength(0);

      await page.locator('#menu-start').click();
      await expect(page.locator('#shaft')).toBeFocused({timeout:35000});
      await expect.poll(()=>art.has('shaft-mattes.webp'),{timeout:15000}).toBe(true);
      expect(artRequests.filter(p=>p==='shaft-mattes.webp')).toHaveLength(1);
      await expect.poll(()=>art.has('nara-poses.webp'),{timeout:15000}).toBe(true);
      const meter=page.getByRole('progressbar',{name:'Piston charge',includeHidden:true});
      await expect(meter).toBeHidden();
      if(touch){
        const jump=page.getByRole('button',{name:'Jump',exact:true});
        await expect(jump).toBeVisible();
        const box=await jump.boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);
        if(!box)throw Error('Missing Jump control bounds');
        const cdp=await ctx.newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
        await expect(meter).toBeVisible();
        await expect.poll(()=>meter.evaluate((el:HTMLProgressElement)=>el.value)).toBeGreaterThan(0);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
        await expect(meter).toBeHidden();
      }else{
        await page.keyboard.down('Space');
        await expect(meter).toBeVisible();
        await expect.poll(()=>meter.evaluate((el:HTMLProgressElement)=>el.value)).toBeGreaterThan(0);
        await page.keyboard.press('Escape');
        await page.keyboard.up('Space');
        await expect(page.locator('#menu-resume')).toBeFocused();
      }
      expect(artRequests.filter(p=>p==='nara-poses.webp')).toHaveLength(1);
      expect(artRequests.filter(p=>/^hud-(rail|deck|meter)\.webp$/.test(p))).toEqual([]);
      expect(artRequests.filter(p=>/^skyward-cover(?:-mobile)?\.webp$/.test(p)&&p!==poster)).toEqual([]);
      expect(engine.length).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    }finally{await ctx.close()}
  });
}

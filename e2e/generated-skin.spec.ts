import {expect,test} from '@playwright/test';

for(const [width,height,touch,poster] of [
  [1280,720,false,'nara-cover.webp'],
  [320,568,true,'nara-cover-mobile.webp'],
] as const){
  test('generated game skin loads on demand at '+width+'px',async({browser,baseURL})=>{
    const ctx=await browser.newContext({
      baseURL,viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce',
    });
    try{
      const page=await ctx.newPage();
      const art=new Set<string>(),engine:string[]=[],errors:string[]=[];
      const paintedShaftRequests:string[]=[];
      page.on('request',request=>{
        if(new URL(request.url()).pathname.endsWith('/art/shaft-mattes.webp'))paintedShaftRequests.push(request.url());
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
      expect([...art]).toEqual([poster]);
      expect(engine).toHaveLength(0);
      expect(paintedShaftRequests).toHaveLength(0);
      await page.locator('#menu-start').click();
      await expect(page.locator('#shaft')).toBeFocused({timeout:35000});
      await expect.poll(()=>art.has('hud-rail.webp')&&art.has('hud-deck.webp')&&art.has('shaft-mattes.webp'),{timeout:15000}).toBe(true);
      expect(paintedShaftRequests).toHaveLength(1);
      if(!touch){
        await page.keyboard.down('Space');
        await expect.poll(()=>art.has('hud-meter.webp'),{timeout:12000}).toBe(true);
        await page.keyboard.press('Escape');
        await page.keyboard.up('Space');
        await expect(page.locator('#menu-resume')).toBeFocused();
      }
      expect(engine.length).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    }finally{await ctx.close()}
  });
}

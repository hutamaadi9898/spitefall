import {createRequire} from 'node:module';
import {expect,test,type Page} from '@playwright/test';

const require=createRequire(import.meta.url);
const axe=require.resolve('axe-core/axe.min.js');
type AxeResult={violations:Array<{id:string;impact:string|null;nodes:Array<{target:unknown;failureSummary?:string}>}>};
type AuditedWindow=Window&{axe?:{run:(options:unknown)=>Promise<AxeResult>}};

async function audit(page:Page,label:string){
  const issues=await page.evaluate(async()=>{
    const engine=(window as AuditedWindow).axe;
    if(!engine)throw new Error('Accessibility audit engine failed to load');
    const result=await engine.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
    return result.violations.map(({id,impact,nodes})=>({id,impact,nodes:nodes.map(n=>({target:n.target,summary:n.failureSummary}))}));
  });
  expect(issues,label).toEqual([]);
}

for(const [width,height,touch] of [[1280,720,false],[320,568,true]] as const){
  test('no automated WCAG A/AA violations in checked states at '+width+'px',async({browser,baseURL})=>{
    const ctx=await browser.newContext({baseURL,viewport:{width,height},hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
    try{
      const page=await ctx.newPage();
      if(process.env.PW_SOFTWARE_GL==='1')await page.addInitScript(()=>localStorage.setItem('spitefall:settings','{"quality":"low"}'));
      await page.goto('/');
      await expect(page.locator('#menu-screen')).toBeVisible();
      await page.addScriptTag({path:axe});
      await audit(page,'Title');
      await page.locator('#menu-help').click();await audit(page,'Help');await page.keyboard.press('Escape');
      await page.locator('#menu-settings').click();await audit(page,'Settings');await page.keyboard.press('Escape');
      await page.locator('#menu-start').click();
      await expect(page.locator('#hud')).toBeVisible({timeout:20000});
      await audit(page,'HUD');
      await page.locator('#altar-open').click();
      await expect(page.locator('#reroll')).toBeInViewport();
      await expect(page.locator('#altar-dialog footer [data-close]')).toBeInViewport();
      await audit(page,'Altar');
    }finally{await ctx.close()}
  });
}

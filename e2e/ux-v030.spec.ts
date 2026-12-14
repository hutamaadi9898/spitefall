import {expect,test,type Page} from '@playwright/test';

type UXWindow=Window&{
  __spitefall:{state:{spite:number;player:{canLaunch:boolean;settled:boolean;y:number}}};
  __spitefallQA:{placeAt:(x:number,y:number)=>void;advance:(seconds:number)=>void};
};

async function begin(page:Page){
  await page.addInitScript(()=>localStorage.setItem('spitefall:settings',JSON.stringify({quality:'low',reduce:true,mute:true})));
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'));
  await page.goto('/');
  await page.locator('#menu-start').click();
  await expect.poll(()=>page.evaluate(()=>(window as unknown as UXWindow).__spitefall?.state.player.canLaunch)).toBe(true);
}

async function pull(page:Page,dx:number,dy:number){
  const box=await page.locator('#shaft').boundingBox();
  if(!box)throw new Error('Game canvas missing');
  const x=box.x+box.width*.47, y=box.y+box.height*.45;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+dx,y+dy,{steps:3});
  await page.mouse.up();
}

const drive=(page:Page,seconds:number)=>page.evaluate(s=>(window as unknown as UXWindow).__spitefallQA.advance(s),seconds);

test('initial guide switches input, returns after a weak jump, then stays out of the way',async({page})=>{
  test.skip(process.env.VITE_SPITEFALL_QA!=='1','Requires fixed-tick QA clock');
  await begin(page);
  const hint=page.getByRole('group',{name:'First jump guide'});
  await expect(hint.getByText('Reach the first ledge')).toBeVisible();
  await expect(hint.getByText('Click the tower or press Space to jump.',{exact:true})).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(hint.getByText('Press Space to jump.',{exact:true})).toBeVisible();
  await pull(page,0,32);
  await drive(page,3.7);
  await expect(hint.getByText('Reach the first ledge')).toBeVisible();
  await pull(page,-36,140);
  await drive(page,3.7);
  await expect.poll(()=>page.evaluate(()=>(window as unknown as UXWindow).__spitefall.state.player.y)).toBeGreaterThan(3.2);
  await expect(hint).toBeHidden();
  await page.evaluate(()=>(window as unknown as UXWindow).__spitefallQA.placeAt(0,0));
  await drive(page,.8);
  await expect(hint).toBeHidden();
});

test('short landscape altar shows three full offers and reaches buy, scrap, and reroll',async({browser,baseURL})=>{
  test.skip(process.env.VITE_SPITEFALL_QA!=='1','Requires the repeatable 55 m placement fixture');
  const context=await browser.newContext({baseURL,viewport:{width:667,height:375},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  try{
    const page=await context.newPage();
    await begin(page);
    await page.evaluate(()=>(window as unknown as UXWindow).__spitefallQA.placeAt(10.5,55));
    await drive(page,5.5);
    await page.locator('#altar-open').tap();
    const dialog=page.locator('#altar-dialog');
    await expect(dialog).toBeVisible();
    const bounds=await dialog.evaluate(el=>{
      const header=el.querySelector('header')!.getBoundingClientRect();
      const footer=el.querySelector('footer')!.getBoundingClientRect();
      return [...el.querySelectorAll('.offer')].map(o=>{
        const b=o.getBoundingClientRect();
        return b.top>=header.bottom&&b.bottom<=footer.top;
      });
    });
    expect(bounds).toEqual([true,true,true]);
    await expect(page.locator('#reroll')).toBeInViewport();
    const offer=page.locator('#offers .offer:enabled').first();
    const cost=Number(await offer.getAttribute('data-cost'));
    const bank=await page.evaluate(()=>(window as unknown as UXWindow).__spitefall.state.spite);
    await offer.tap();
    expect(await page.evaluate(()=>(window as unknown as UXWindow).__spitefall.state.spite)).toBe(bank-cost);
    await page.locator('#equipped .scrap').tap();
    expect(await page.evaluate(()=>(window as unknown as UXWindow).__spitefall.state.spite)).toBe(bank-cost/2);
    await page.locator('#reroll').tap();
    expect(await page.evaluate(()=>(window as unknown as UXWindow).__spitefall.state.spite)).toBeLessThan(bank-cost/2);
    await dialog.locator('footer [data-close]').tap();
    await expect(dialog).toBeHidden();
  }finally{await context.close()}
});

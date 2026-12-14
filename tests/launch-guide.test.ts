import {afterEach,describe,expect,it,vi} from 'vitest';
import {createLaunchGuide} from '../src/launch-guide';

function rig(startsCoarse=false){
  let change=()=>{};
  const media={
    matches:startsCoarse,
    addEventListener:(_type:string,listener:()=>void)=>{change=listener}
  };
  vi.stubGlobal('matchMedia',()=>media);
  const hud={dataset:{} as Record<string,string>};
  const card={hidden:true};
  const guide=createLaunchGuide(hud as unknown as HTMLElement,card as unknown as HTMLElement);
  return {
    hud,card,guide,coarse(value:boolean){media.matches=value;change()}
  };
}

afterEach(()=>vi.unstubAllGlobals());

describe('First jump guidance',()=>{
  it('starts from pointer capability but follows the most recent real input thereafter',()=>{
    const {hud,guide,coarse}=rig(true);
    expect(hud.dataset.input).toBe('touch');
    coarse(false);
    expect(hud.dataset.input).toBe('pointer');
    guide.input('keyboard');
    coarse(true);
    expect(hud.dataset.input).toBe('keyboard');
    guide.input('touch');
    expect(hud.dataset.input).toBe('touch');
  });

  it('helps again after a weak camp landing and stays hidden after settling on a ledge',()=>{
    const {hud,card,guide}=rig();
    guide.update('camp',true,true);
    expect(card.hidden).toBe(false);
    guide.launched(true,.15);
    expect(card.hidden).toBe(true);
    guide.update('air',false,false);
    guide.update('camp',true,false);
    expect(card.hidden).toBe(true);
    guide.update('camp',true,true);
    expect(card.hidden).toBe(false);
    expect(hud.dataset.guide).toBe('short');
    guide.launched(true,1);
    guide.update('ledge',true,true);
    guide.update('camp',true,true);
    expect(card.hidden).toBe(true);
    guide.reset();
    guide.update('camp',true,true);
    expect(card.hidden).toBe(false);
    expect(hud.dataset.guide).toBe('learn');
  });
});

import menuMarkup from './title-screen.html?raw';
import hudMarkup from './hud-v2.html?raw';
import './title-screen.css';
import './hud-v2.css';
import {bestFor,customRun,dailyRun,readPrefs,records,savePrefs,selectedRun,type RunSeed} from './profile';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const show=(id:string,value:boolean)=>{const e=$(id);if(e)e.hidden=!value};
const text=(id:string,value:string)=>{const e=$(id);if(e)e.textContent=value};
const bind=(id:string,action:()=>void)=>$(id)?.addEventListener('click',action);
const closeAll=()=>document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(e=>e.close());
const reducedOS=matchMedia('(prefers-reduced-motion: reduce)');
export const prefs=readPrefs();
export const reduced=()=>prefs.reduce||reducedOS.matches;

export type LiveRun={
  pause:()=>void;
  clearInput:()=>void;
  resume:()=>void;
  replace:(seed:RunSeed)=>Promise<void>;
  syncPrefs:()=>void;
  snapshot:()=>{altitude:number;peak:number;seed:string;elapsed:number;won:boolean};
};

export function mountShell(start:(seed:RunSeed,shell:ShellPort)=>Promise<LiveRun>){
  const host=$('title-host');
  const hud=$('hud');
  host.innerHTML=menuMarkup;
  hud.innerHTML=hudMarkup;
  hud.classList.add('spite-hud');
  const shaft=$<HTMLCanvasElement>('shaft');
  const menu=$('menu-screen');
  const resumeButton=$<HTMLButtonElement>('menu-resume');
  const startButton=$<HTMLButtonElement>('menu-start');
  const settings=$<HTMLDialogElement>('settings-dialog');
  const form=$<HTMLFormElement>('menu-custom-form');
  const seedInput=$<HTMLInputElement>('menu-custom-seed');
  const again=$<HTMLDialogElement>('replace-run-dialog');
  const status=$('menu-status');
  let selected=selectedRun(location.search);
  let live:LiveRun|null=null;
  let phase:'title'|'loading'|'play'='title';
  let pending:RunSeed|null=null;
  let lostGraphics=false;

  function statusMessage(value:string,error=false){
    status.textContent=value;
    status.classList.toggle('is-error',error);
  }
  function refreshMenu(){
    if(selected.kind==='daily')selected=dailyRun();
    const state=live?.snapshot();
    text('menu-mode',selected.kind==='daily'?'Daily tower':'Shared tower');
    text('menu-seed',selected.value+(selected.kind==='daily'?' UTC':''));
    const best=bestFor(selected.value);
    text('menu-best',best>0?Math.floor(best)+' m':'No record');
    text('menu-start-label',selected.kind==='daily'?'Climb the daily tower':'Climb shared tower');
    text('menu-resume-label',state?.won?'View summit report':'Resume climb');
    text('menu-run-label',state?'This tab · '+Math.max(0,Math.floor(state.altitude))+' m':'This tab');
    show('menu-resume',!!state&&!lostGraphics);
    show('menu-new-daily',selected.kind==='custom');
    if(seedInput&&selected.kind==='custom'&&!seedInput.value)seedInput.value=selected.value;
  }
  function paint(){
    const inGame=phase==='play';
    show('menu-screen',phase==='title');
    show('boot',phase==='loading');
    show('hud',inGame);
    shaft.inert=!inGame;shaft.tabIndex=inGame?0:-1;
    hud.inert=!inGame;
    menu.inert=phase!=='title';
    document.documentElement.dataset.screen=phase;
  }
  function renderSettings(){
    savePrefs(prefs);
    document.documentElement.classList.toggle('reduced',reduced());
    for(const [id,value] of [['reduce',prefs.reduce],['sound-off',prefs.mute],['aim-forward',prefs.forward]] as const){
      const node=$<HTMLInputElement>(id);if(node)node.checked=value;
    }
    const q=$<HTMLSelectElement>('quality');if(q)q.value=prefs.quality;
    $('mute')?.setAttribute('aria-pressed',String(prefs.mute));
    live?.syncPrefs();
  }
  function showPanel(id:string){
    const d=$<HTMLDialogElement>(id);
    if(!d||d.open)return;
    closeAll();
    live?.clearInput();
    d.showModal();
  }
  function showTitle(message=''){
    if(phase==='loading')return;
    if(phase==='play')live?.pause();
    closeAll();
    phase='title';
    const disclosure=$<HTMLDetailsElement>('menu-custom');if(disclosure)disclosure.open=false;
    refreshMenu();paint();menu.scrollTop=0;
    statusMessage(message);
    (live&&!lostGraphics?resumeButton:startButton)?.focus({preventScroll:true});
  }
  function enterRun(){
    phase='play';paint();
    live?.resume();
    shaft.focus({preventScroll:true});
  }
  function changeAddress(run:RunSeed){
    const url=new URL(location.href);
    if(run.kind==='custom')url.searchParams.set('seed',run.value);
    else url.searchParams.delete('seed');
    try{history.replaceState(history.state,'',url)}catch{}
  }
  async function launch(run:RunSeed){
    if(phase==='loading')return;
    closeAll();
    phase='loading';paint();
    text('boot-status','Opening '+(run.kind==='daily'?'the daily shaft':'the shared shaft')+'…');
    $('boot')?.focus({preventScroll:true});
    await new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
    const port={showTitle,graphicsLost};
    try{
      if(live)await live.replace(run);
      else live=await start(run,port);
      lostGraphics=false;selected=run;changeAddress(run);renderSettings();enterRun();
    }catch(e){
      console.error(e);
      phase='title';refreshMenu();paint();
      statusMessage('The shaft needs WebGL2. Check hardware acceleration, then try again. Help and settings still work.',true);
      startButton?.focus({preventScroll:true});
    }
  }
  function graphicsLost(){
    lostGraphics=true;
    showTitle('Graphics connection lost. Reload the page before climbing again.');
    status.classList.add('is-error');
  }
  function requestStart(run:RunSeed){
    if(phase!=='title')return;
    if(lostGraphics){location.reload();return}
    if(live&&!live.snapshot().won){
      pending=run;
      text('replace-seed',run.kind==='daily'?'the daily tower':'seed '+run.value);
      showPanel('replace-run-dialog');
      return;
    }
    void launch(run);
  }
  function showRecords(){
    const list=$('records-list');
    if(!list)return;
    const rows=records();
    if(!rows.length){
      const p=document.createElement('p');
      p.textContent='No climbs recorded. Your best altitude for each seed appears here.';
      list.replaceChildren(p);
    }else{
      const ol=document.createElement('ol');ol.className='records-rows';
      for(const r of rows){
        const row=document.createElement('li');
        const seed=document.createElement('span');seed.textContent=r.seed;
        const peak=document.createElement('strong');peak.textContent=Math.floor(r.peak)+' m';
        row.append(seed,peak);ol.append(row);
      }
      list.replaceChildren(ol);
    }
    showPanel('records-dialog');
  }
  bind('menu-start',()=>requestStart(selected.kind==='daily'?dailyRun():selected));
  bind('menu-new-daily',()=>requestStart(dailyRun()));
  bind('menu-resume',()=>{if(phase==='title'&&live&&!lostGraphics)enterRun()});
  bind('menu-help',()=>showPanel('help-dialog'));
  bind('menu-settings',()=>showPanel('settings-dialog'));
  bind('menu-records',showRecords);
  bind('run-menu',()=>showTitle());
  bind('summit-menu',()=>showTitle());
  bind('help',()=>showPanel('help-dialog'));
  bind('settings',()=>showPanel('settings-dialog'));
  bind('confirm-new-run',()=>{
    const target=pending;
    pending=null;
    if(target)void launch(target);
  });
  again?.addEventListener('close',()=>{pending=null});
  form?.addEventListener('submit',event=>{
    event.preventDefault();
    if(phase!=='title')return;
    const run=customRun(seedInput?.value??'');
    if(!run){statusMessage('Enter 1–40 letters, numbers, dashes or underscores.',true);seedInput?.focus();return}
    requestStart(run);
  });
  seedInput?.addEventListener('input',()=>statusMessage(''));
  form?.addEventListener('invalid',()=>statusMessage('Enter 1–40 letters, numbers, dashes or underscores.',true),true);
  settings?.addEventListener('focusin',()=>{
    show('run-only-settings',!!live);
    show('reset',phase==='play');
    show('play-reset-note',phase==='play');
  });
  for(const [id,key] of [['reduce','reduce'],['sound-off','mute'],['aim-forward','forward']] as const){
    $<HTMLInputElement>(id)?.addEventListener('change',e=>{prefs[key]=(e.target as HTMLInputElement).checked;renderSettings()});
  }
  $<HTMLSelectElement>('quality')?.addEventListener('change',e=>{
    const q=(e.target as HTMLSelectElement).value;
    prefs.quality=q==='low'||q==='native'?q:'balanced';renderSettings();
  });
  bind('mute',()=>{prefs.mute=!prefs.mute;renderSettings()});
  closeAll();
  document.querySelectorAll<HTMLDialogElement>('dialog').forEach(d=>{
    for(const b of d.querySelectorAll('[data-close]'))b.addEventListener('click',()=>d.close());
  });
  reducedOS.addEventListener('change',renderSettings);
  window.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||phase!=='title'||document.querySelector('dialog[open]'))return;
    const disclosure=$<HTMLDetailsElement>('menu-custom');
    if(disclosure?.open){
      event.preventDefault();disclosure.open=false;disclosure.querySelector('summary')?.focus();return;
    }
    if(live&&!lostGraphics){event.preventDefault();enterRun()}
  });
  refreshMenu();renderSettings();paint();
}
export type ShellPort={showTitle:(message?:string)=>void;graphicsLost:()=>void};

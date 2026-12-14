import './cover.css';
import './panels.css';
import {createLaunchGuide} from './launch-guide';
import {aimStep,aimRepeatDelay,aimRepeatInterval,aimRepeatScale,defaultTapPower,dragDeadZone,heldJumpPower,jumpPreset,starterAssistHeight} from './jump-controls';
import {relicIcon} from './relicArt';
import {createFoley} from './foley';
import {createNaraImpact,createNaraReplayImpact,type NaraImpactReplayFrame} from './nara-impact';
import {FallRecorder, FallClip, capture, downloadBlob, type Pose} from './replay';
import {climate,gatePosition} from './climate';
import {bestFor,updateBest,type RunSeed} from './profile';
import {mountShell,prefs,reduced,type LiveRun,type ShellPort} from './shell';
import cfg from './data/physics-constants.json';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const set=(id:string,v:string)=>{const e=$(id);if(e&&e.textContent!==v)e.textContent=v};
const visible=(id:string,show:boolean)=>{const e=$(id);if(e)e.hidden=!show};
const ctrl=cfg.launchControls, step=cfg.simulation.fixedDt;
const maxAngle=ctrl.maxAimAngleFromVerticalDeg*Math.PI/180;
const clamp=(s:number,l:number,h:number)=>Math.min(h,Math.max(l,s));
const titleCase=(v:string)=>v.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const ui=(id:string,fn:()=>void)=>$(id)?.addEventListener('click',fn);
const fmtTime=(n:number)=>Math.floor(n/60).toString().padStart(2,'0')+':'+Math.floor(n%60).toString().padStart(2,'0');
function txt<K extends keyof HTMLElementTagNameMap>(tag:K,text:string,cls?:string){
  const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;
}

async function boot(target:RunSeed,shell:ShellPort):Promise<LiveRun>{
  const canvas=$<HTMLCanvasElement>('shaft');
  if(!canvas)throw new Error('Missing game canvas');
  const [world,{createPhysics},{createVisual},{RunEconomy,slots}]=await Promise.all([
    import('./tower'),import('./physics'),import('./visual'),import('./relics')
  ]);
  let seed=target.value,custom=target.kind==='custom';
  let weathers=[0,1,2,3].map(b=>world.weatherFor(seed,b));
  let platforms=world.generateTower(seed);
  let physics=await createPhysics(platforms);
  let visual:ReturnType<typeof createVisual>|undefined;
  try{
    visual=createVisual(canvas,platforms);
    visual.render(physics.player(),{charge:0,aim:.27,preview:false,reduce:reduced(),quality:prefs.quality,relics:[],dt:0});
  }catch(e){visual?.dispose();physics.dispose();throw e}
  let renderer=visual;
  let eco=new RunEconomy(seed,platforms);
  const foley=createFoley();
  foley.setMuted(prefs.mute);
  let menuPaused=true,raf=0,resetting=false;
  const recorder=new FallRecorder();
  const naraImpact=createNaraImpact(),replayImpact=createNaraReplayImpact();
  let illustrationReplayFrame:NaraImpactReplayFrame|undefined;
  let replay:FallClip|null=null,replaying=false,replayRunning=false,elapsedReplay=0,exporter:MediaRecorder|null=null,exportSequence=0;
  let replayOpener:HTMLElement|null=null;
  let won=false,started=false,elapsed=0,stopTime=0,summitTime=0,ticks=0,acc=0;
  let startedKey=false,chargeStart=0,heldSeconds=0,aim=.27,charge=0,aiming=0,resetHold=0,shiftRelic=false;
  let drag:{id:number,x:number,y:number,moved:boolean,initialAim:number,deadZone:number}|null=null;
  let aimedFrom=-1,aimedX=0,aimedTo=-1,quickPower=defaultTapPower,steered=false,buttonPower=defaultTapPower;
  let steerDirection=0,nextSteer=0,steerSteps=0,manualHintShown=false;
  let aimMode:'starter'|'recovery'|'manual'='starter';
  type JumpInput='keyboard'|'touch'|'button';
  let jumpInput:JumpInput|null=null;
  let lastMilestone=0,receiptUntil=0,statsTick=0,lastGate: string|undefined, gateCooldown=0,lastStorm='';
  const collected=new Set<string>();
  let shards=platforms.filter(p=>p.shard);
  const trace=new Float32Array(1800);
  let traceCount=0,traceAt=0,lastTrace=-1;
  const keys=new Set<string>();
  let best=bestFor(seed);
  const previous={...physics.player()};
  let renderTime=0;
  const launchGuide=createLaunchGuide($('hud'),$('hint'));
  const dialogs=[...document.querySelectorAll<HTMLDialogElement>('dialog')];
  const dialogOpen=()=>dialogs.some(d=>d.open);
  function scheduleFrame(){
    if(!raf&&!menuPaused&&!document.hidden)raf=requestAnimationFrame(frame);
  }
  function stopFrames(){
    if(raf){cancelAnimationFrame(raf);raf=0}
    renderTime=0;
    foley.update(0,0,true);
  }
  const mode=()=>menuPaused?'menu':replaying?'replay':won?'summit':dialogOpen()?'paused':'playing';
  let toastTimer=0;
  const showToast=(line:string,seconds=2.8,receipt=false)=>{
    const now=performance.now();
    if(!receipt&&now<receiptUntil)return false;
    set('toast',line);visible('toast',true);
    if(receipt)receiptUntil=now+1800;
    clearTimeout(toastTimer);
    toastTimer=window.setTimeout(()=>visible('toast',false),seconds*1000);
    return true;
  };
  function resetInput(){
    const activeDrag=drag;drag=null;
    if(activeDrag)aim=activeDrag.initialAim;
    if(activeDrag&&canvas.hasPointerCapture(activeDrag.id))canvas.releasePointerCapture(activeDrag.id);
    keys.clear();aiming=0;steerDirection=0;nextSteer=0;steerSteps=0;startedKey=false;jumpInput=null;chargeStart=0;heldSeconds=0;resetHold=0;charge=0;shiftRelic=false;
  }
  const dialog=(id:string)=>$<HTMLDialogElement>(id);
  function showDialog(id:string){
    const el=dialog(id);
    if(!el||el.open)return;
    if(replaying)exitReplay();
    const fromSettings=dialog('settings-dialog')?.open;
    const nested=(id==='summit-dialog'&&fromSettings)||(id==='reset-dialog'&&(fromSettings||dialog('summit-dialog')?.open));
    if(!nested)for(const old of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))old.close();
    resetInput();el.showModal();
  }
  let wasDialog=false;
  const dialogObserver=new MutationObserver(()=>{
    const open=dialogOpen();
    if(open===wasDialog)return;
    wasDialog=open;
    if(open)stopFrames();
    else renderTime=0;
    scheduleFrame();
  });
  dialogs.forEach(d=>{
    d.addEventListener('cancel',resetInput);
    dialogObserver.observe(d,{attributes:true,attributeFilter:['open']});
  });
  function canPlay(){return !menuPaused&&!resetting&&!won&&!replaying&&!dialogOpen()&&!document.hidden}
  function refreshAim(p=physics.player()){
    if(!p.grounded||!p.canLaunch||p.platformIndex<0||startedKey||drag)return;
    if(aimedFrom===p.platformIndex&&(steered||(!physics.hidden.has(aimedTo)&&Math.abs(p.x-aimedX)<.18)))return;
    const next=jumpPreset(platforms,p.platformIndex,p.x,physics.hidden,world.planJump);
    if(next.angle!==null){aim=next.angle;steered=false}
    quickPower=next.quick;
    aimMode=next.angle===null?'manual':next.to<0&&platforms[p.platformIndex]?.id==='camp'?'recovery':'starter';
    const hud=$('hud');
    if(hud.dataset.aimMode!==aimMode)hud.dataset.aimMode=aimMode;
    aimedFrom=p.platformIndex;aimedX=p.x;aimedTo=next.to;
  }
  function moveAim(direction:number,scale=1){
    const p=physics.player();
    if(!canPlay()||drag||(!p.canLaunch&&!eco.canCeilingLaunch&&!eco.equipped.some(r=>r.active)))return;
    refreshAim(p);
    aim=clamp(aim+direction*aimStep*scale,-maxAngle,maxAngle);
    steered=true;
  }
  function starterPower(){return quickPower}
  function launch(){
    if(!canPlay()||charge<=0)return;
    const p=physics.player();
    const mods=eco.mods(p.surface,charge);
    const useCharge=Math.max(charge,mods.minCharge??ctrl.minChargeRatio,mods.freeCharge?1:0);
    const fromCamp=platforms[p.platformIndex]?.id==='camp';
    const wobble=useCharge>1&&heldSeconds>0?.012*Math.sin(heldSeconds*35):0;
    if(physics.launch(aim+mods.wobble+wobble,useCharge,{...mods,ceiling:eco.canCeilingLaunch})){
      started=true;
      eco.launched(useCharge,useCharge>1);
      foley.launch(Math.min(useCharge,1));
      launchGuide.launched(fromCamp);
      aimedFrom=-1;steered=false;
    }
  }
  function applyEffect(e:ReturnType<typeof eco.trigger>){
    if(!e)return;
    if(e.warp){
      physics.reset(e.warp.x,e.warp.y);naraImpact.reset();
      Object.assign(previous,physics.player());
    }
    if(e.dx||e.dy||e.spin)physics.kick(e.dx,e.dy,e.spin);
    if(e.label)showToast(e.label);
  }
  function active(){
    if(!canPlay())return;
    foley.unlock();
    const e=eco.trigger(aim,physics.player(),aim+Math.PI);
    if(e)applyEffect(e);
    else showToast('No active relic ready.',1.4);
  }
  function prepare(input:JumpInput){
    if(!canPlay()||!(physics.player().canLaunch||eco.canCeilingLaunch)||drag||startedKey)return;
    refreshAim();foley.unlock();startedKey=true;jumpInput=input;chargeStart=performance.now();heldSeconds=0;buttonPower=starterPower();charge=buttonPower;
  }
  function chargeRatio(){
    heldSeconds=Math.max(0,(performance.now()-chargeStart)/1000);
    const m=eco.mods(physics.player().surface,charge);
    const power=heldJumpPower(heldSeconds,buttonPower,m.chargeTime||ctrl.fullChargeSeconds,ctrl.overchargeStartSeconds);
    return m.freeCharge&&power<=1?1:power;
  }
  function release(input:JumpInput){
    if(!startedKey||jumpInput!==input)return;
    charge=chargeRatio();startedKey=false;jumpInput=null;launch();charge=0;heldSeconds=0;chargeStart=0;
  }
  function dragMove(event:PointerEvent){
    if(event.pointerId!==drag?.id)return;
    const sx=event.clientX-drag.x,sy=event.clientY-drag.y,d=prefs.forward?1:-1;
    if(Math.hypot(sx,sy)<drag.deadZone){aim=drag.initialAim;charge=drag.moved?0:starterPower();return}
    drag.moved=true;
    aim=clamp(Math.atan2(d*sx,-d*sy),-maxAngle,maxAngle);
    charge=clamp(Math.hypot(sx,sy)/Math.min(145,Math.max(110,innerHeight*.26)),.15,1);
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!canPlay()||drag||startedKey||!(physics.player().canLaunch||eco.canCeilingLaunch)||event.button!==0)return;
    launchGuide.input(event.pointerType==='touch'?'touch':'pointer');
    event.preventDefault();foley.unlock();canvas.focus({preventScroll:true});
    refreshAim();
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,moved:false,initialAim:aim,deadZone:event.pointerType==='touch'?16:dragDeadZone};charge=starterPower();
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',dragMove);
  canvas.addEventListener('pointerup',event=>{
    if(event.pointerId!==drag?.id)return;
    dragMove(event);
    const initial=drag.initialAim;
    drag=null;launch();charge=0;
    if(aimedFrom>=0)aim=initial;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
  });
  for(const event of ['lostpointercapture','pointercancel'])canvas.addEventListener(event,e=>{
    if((e as PointerEvent).pointerId===drag?.id&&drag){aim=drag.initialAim;drag=null;charge=0}
  });
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{if(e.button===2){e.preventDefault();active()}});
  window.addEventListener('blur',resetInput);
  document.addEventListener('visibilitychange',()=>{
    resetInput();
    if(document.hidden)stopFrames();
    else scheduleFrame();
  });
  window.addEventListener('resize',scheduleFrame);
  window.addEventListener('pointerdown',foley.unlock,{once:true});
  window.addEventListener('pointerdown',()=>{shiftRelic=false},true);
  window.addEventListener('keydown',foley.unlock,{once:true});
  const typing=(t:EventTarget|null)=>t instanceof HTMLElement&&t.matches('button,input,select,textarea,a,summary,[contenteditable]');
  const aimKeys=new Set(['KeyA','KeyD','ArrowLeft','ArrowRight']);
  window.addEventListener('keydown',e=>{
    if(e.code!=='ShiftLeft'&&e.shiftKey)shiftRelic=false;
    if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey)return;
    if(replaying&&e.code==='Escape'){e.preventDefault();closeReplayFromInput();return}
    if(e.code==='Escape'&&!menuPaused&&!document.querySelector('dialog[open]')){
      e.preventDefault();shell.showTitle();return;
    }
    if(!canPlay()||typing(e.target))return;
    if(e.code==='Tab'&&e.target===canvas){
      if(e.shiftKey){e.preventDefault();$('run-menu')?.focus();return}
      if(physics.player().safe){e.preventDefault();openAltar();return}
    }
    if(aimKeys.has(e.code)||e.code==='Space')launchGuide.input('keyboard');
    if(aimKeys.has(e.code)||['Space','KeyE','ShiftLeft','KeyR'].includes(e.code))e.preventDefault();
    keys.add(e.code);
    if(e.repeat)return;
    if(e.code==='Space')prepare('keyboard');
    if(aimKeys.has(e.code)){
      const direction=e.code==='KeyA'||e.code==='ArrowLeft'?-1:1;
      moveAim(direction);steerDirection=direction;nextSteer=aimRepeatDelay;steerSteps=0;
    }
    if(e.code==='KeyE')active();
    if(e.code==='ShiftLeft')shiftRelic=true;
    if(e.code==='KeyV')viewReplay(canvas);
  });
  window.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(e.code==='ShiftLeft'&&shiftRelic){shiftRelic=false;if(!typing(e.target))active()}
    if(e.code==='Space'&&jumpInput==='keyboard'){e.preventDefault();release('keyboard')}
    if(e.code==='KeyR')resetHold=0;
  });
  function hold(id:string,start:()=>void,end:()=>void,cancel:()=>void=end){
    const e=$(id);if(!e)return;
    let pointer=-1;
    e.addEventListener('pointerdown',ev=>{if(ev.button!==0||pointer>=0)return;ev.preventDefault();pointer=ev.pointerId;launchGuide.input('touch');e.setPointerCapture(pointer);start()});
    e.addEventListener('pointerup',ev=>{
      if(ev.pointerId!==pointer)return;
      pointer=-1;
      if(id==='touch-charge'){
        const r=e.getBoundingClientRect(),slop=12;
        if(ev.clientX<r.left-slop||ev.clientX>r.right+slop||ev.clientY<r.top-slop||ev.clientY>r.bottom+slop){cancel();return}
      }
      end();
    });
    for(const name of ['pointercancel','lostpointercapture'])e.addEventListener(name,ev=>{
      if((ev as PointerEvent).pointerId===pointer){pointer=-1;cancel()}
    });
  }
  const setTouchAim=(direction:number)=>{
    aiming=direction;steerDirection=direction;nextSteer=aimRepeatDelay;steerSteps=0;
    if(direction)moveAim(direction);
  };
  hold('touch-left',()=>setTouchAim(-1),()=>{if(aiming<0)setTouchAim(0)});
  hold('touch-right',()=>setTouchAim(1),()=>{if(aiming>0)setTouchAim(0)});
  hold('touch-charge',()=>prepare('touch'),()=>release('touch'),()=>{
    if(jumpInput==='touch'){jumpInput=null;startedKey=false;charge=0;heldSeconds=0}
  });
  for(const [id,run] of [
    ['touch-left',()=>moveAim(-1)],['touch-right',()=>moveAim(1)],['touch-charge',()=>{prepare('button');release('button')}]
  ] as const){
    $(id)?.addEventListener('click',event=>{if(event.detail===0)run()});
  }
  ui('touch-active',active);

  function buildSockets(){
    const names:string[]=Array.from(slots);
    const container=$('sockets');if(!container)return;
    container.replaceChildren(...names.map(slot=>{
      const equipped=eco.equipped.find(r=>eco.getSlot(r.id)===slot);
      const cell=txt('span',equipped?equipped.name.split(' ').map(w=>w[0]).slice(0,2).join(''):String(slot).slice(0,1).toUpperCase());
      cell.dataset.slot=String(slot).toLowerCase();
      cell.title=equipped?titleCase(slot)+': '+equipped.name:titleCase(slot)+' socket empty';
      cell.setAttribute('aria-label',cell.title);
      if(equipped){cell.className='filled';cell.replaceChildren(relicIcon(equipped.id));if(equipped.active)cell.dataset.relic=equipped.id}
      return cell;
    }));
    set('socket-count',eco.equipped.length+'/4');
    set('synergy',eco.synergies.map(s=>s.name).join(' · '));
    visible('synergy',eco.synergies.length>0);
  }
  const altarPanel=dialog('altar-dialog');
  const showAltarScroll=()=>visible('altar-scroll-cue',altarPanel.open&&altarPanel.scrollHeight-altarPanel.clientHeight-altarPanel.scrollTop>7);
  altarPanel.addEventListener('scroll',showAltarScroll,{passive:true});
  window.addEventListener('resize',showAltarScroll);
  function focusAltar(){
    const reroll=$<HTMLButtonElement>('reroll');
    const next=!reroll?.disabled?reroll:document.querySelector<HTMLButtonElement>('#offers button:not(:disabled),#altar-dialog footer button[data-close]');
    next?.focus({preventScroll:true});
  }
  function paintAltar(){
    set('altar-spite',eco.spite.toString());
    $('offers')?.replaceChildren(...eco.offers.map(r=>{
      const e=txt('button','','offer');e.type='button';
      const label=txt('strong','');label.append(relicIcon(r.id),document.createTextNode(r.name));
      e.append(label,txt('small',titleCase(r.slot)+' · Tier '+r.tier),txt('b',eco.price(r)+' SP'),
        txt('span','+ '+r.up,'power'),txt('span','− '+r.down,'curse'));
      const synergy=eco.previewSynergy(r.id);if(synergy)e.append(txt('em','Synergy · '+synergy.name));
      const cost=eco.price(r);
      e.dataset.cost=String(cost);
      e.disabled=!eco.canBuy(r.id);
      if(e.disabled)e.append(txt('small',eco.equipped.length>=4?'All mounts full':cost>eco.spite?'Need '+Math.ceil(cost-eco.spite)+' more Spite':'Mount occupied','offer-state'));
      else e.append(txt('small','Ready to mount','offer-state'));
      e.addEventListener('click',()=>{if(eco.buy(r.id)){foley.altar();set('altar-note',r.name+' equipped.');buildSockets();paintAltar();focusAltar()}});
      return e;
    }));
    const items=eco.equipped.map(r=>{
      const b=txt('button',r.name+' · Scrap +'+eco.refund(r.id)+' SP','scrap');
      b.dataset.refund=String(eco.refund(r.id));
      b.addEventListener('click',()=>{if(eco.jettison(r.id)){set('altar-note',r.name+' scrapped.');buildSockets();paintAltar();focusAltar()}});
      return b;
    });
    $('equipped')?.replaceChildren(...(items.length?items:[txt('p','All four sockets are empty.')]));
    const reroll=$<HTMLButtonElement>('reroll');
    if(reroll){reroll.disabled=eco.spite<eco.rerollCost||eco.equipped.length>=4;reroll.textContent='Reroll · '+eco.rerollCost+' SP'}
    requestAnimationFrame(showAltarScroll);
  }
  function openAltar(){
    if(!canPlay()||!physics.player().safe)return;
    paintAltar();set('altar-note','');showDialog('altar-dialog');
  }
  ui('altar-open',openAltar);
  ui('reroll',()=>{if(eco.reroll()){foley.altar();set('altar-note','New offerings revealed.');paintAltar();focusAltar()}});

  function identityReset(feedback=true){
    eco=new RunEconomy(seed,platforms);recorder.clear();replay=null;illustrationReplayFrame=undefined;
    naraImpact.reset();replayImpact.reset();
    won=false;started=false;elapsed=0;summitTime=0;ticks=0;acc=0;
    lastMilestone=0;stopTime=0;aim=.27;aimedFrom=-1;aimedX=0;aimedTo=-1;quickPower=defaultTapPower;steered=false;manualHintShown=false;collected.clear();lastGate=undefined;gateCooldown=0;lastStorm='';
    traceCount=0;traceAt=0;lastTrace=-1;
    launchGuide.reset();Object.assign(previous,physics.player());buildSockets();hud(physics.player());
    clearTimeout(toastTimer);receiptUntil=0;visible('toast',false);
    if(feedback){showToast('Back at Base Camp. No Spite awarded.');canvas.focus({preventScroll:true})}
  }
  function reportPanel(){
    const area=$('result-stats');
    const metrics=txt('dl','','report-metrics');
    for(const [label,value] of [
      ['Peak altitude',Math.floor(eco.peak)+' m'],['Worst drop',eco.worst.toFixed(1)+' m'],['Run time',fmtTime(elapsed)]
    ]){
      const item=txt('div','');
      item.append(txt('dt',label),txt('dd',value));metrics.append(item);
    }
    const plots:Node[]=[];
    if(traceCount>1){
      const ns='http://www.w3.org/2000/svg';
      const plot=document.createElementNS(ns,'svg');
      plot.setAttribute('class','report-plot');plot.setAttribute('viewBox','0 0 320 68');
      plot.setAttribute('aria-hidden','true');
      const line=document.createElementNS(ns,'path');
      let d='';
      for(let i=0;i<traceCount;i++){
        const n=(traceAt-traceCount+i+trace.length)%trace.length;
        d+=(i===0?'M':'L')+(4+312*i/(traceCount-1)).toFixed(1)+' '+(64-59*trace[n]/Math.max(10,eco.peak)).toFixed(1)+' ';
      }
      line.setAttribute('d',d);line.setAttribute('fill','none');line.setAttribute('stroke','currentColor');
      line.setAttribute('stroke-width','2.2');plot.append(line);
      const chart=txt('figure','','report-chart');
      chart.append(txt('figcaption','Recent altitude · up to 15 min'),plot);plots.push(chart);
    }
    const build=txt('div','','report-build');
    build.append(txt('strong',eco.total+' Spite earned'),
      txt('p',eco.equipped.map(r=>r.name).join(' · ')||'No relics equipped'));
    area.replaceChildren(metrics,...plots,build);
    $('result-status')?.replaceChildren();
  }
  function summary(){
    set('result-title',won?'The Crown is yours.':custom?'Shared-tower report':'Daily ascent report');
    reportPanel();
    showDialog('summit-dialog');
  }
  ui('summary',summary);
  function shareText(){return `SPITEFALL / ${seed}\nPeak ${Math.floor(eco.peak)} m · Worst fall ${eco.worst.toFixed(1)} m · ${fmtTime(elapsed)}\n${eco.equipped.map(r=>r.name).join(' · ')||'No relics equipped'}`}
  ui('share-copy',()=>{
    const summary=shareText();
    const fallback=()=>{const e=$('result-status');const field=txt('textarea',summary);field.readOnly=true;field.setAttribute('aria-label','Run summary; select to copy');e?.replaceChildren(field);field.focus();field.select()};
    if(navigator.clipboard)void navigator.clipboard.writeText(summary).then(()=>set('result-status','Run summary copied.')).catch(fallback);
    else fallback();
  });
  ui('share-png',()=>{
    const art=document.createElement('canvas');art.width=1080;art.height=1350;
    const ctx=art.getContext('2d');if(!ctx)return;
    const bg=ctx.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,'#342722');bg.addColorStop(1,'#121619');
    ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
    ctx.strokeStyle='#766451';ctx.lineWidth=2;ctx.strokeRect(50,50,980,1250);
    ctx.fillStyle='#ff9b63';ctx.fillRect(72,77,7,1194);
    ctx.font='700 105px system-ui';ctx.fillText('SPITEFALL',104,210);
    ctx.font='26px monospace';ctx.fillStyle='#e8dac5';ctx.fillText((custom?'CUSTOM SEED':'DAILY ASCENT')+' / '+seed,110,270);
    ctx.font='700 178px system-ui';ctx.fillText(Math.floor(eco.peak)+' m',98,490);
    ctx.font='28px monospace';ctx.fillText('PEAK ALTITUDE',110,546);
    ctx.strokeStyle='#6e5a4b';ctx.lineWidth=2;
    for(let i=0;i<5;i++){const y=645+i*75;ctx.beginPath();ctx.moveTo(110,y);ctx.lineTo(961,y);ctx.stroke()}
    ctx.strokeStyle='#ff9b63';ctx.lineWidth=5;ctx.lineJoin='round';ctx.beginPath();
    for(let k=0;k<traceCount;k++){
      const index=(traceAt-traceCount+k+trace.length)%trace.length;
      const x=110+850*k/Math.max(1,traceCount-1),y=945-300*trace[index]/Math.max(10,eco.peak);
      if(k===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
    ctx.font='28px system-ui';ctx.fillText('Worst fall '+eco.worst.toFixed(1)+' m  /  Spite earned '+eco.total,110,1035);
    ctx.fillText('Time '+fmtTime(elapsed),110,1085);
    ctx.font='22px system-ui';
    ctx.fillText((eco.equipped.map(r=>r.name).join('  /  ')||'No relics equipped').slice(0,83),110,1145);
    art.toBlob(b=>{if(b)downloadBlob(b,'spitefall-'+seed+'.png')},'image/png');
  });
  function replayEnd(){
    const length=replay?.length??0;
    return length/60+(illustrationReplayFrame?replayImpact.tail(illustrationReplayFrame,length,reduced()):0);
  }
  function replayControls(){
    const end=replayEnd();
    const progress=$<HTMLProgressElement>('replay-progress');
    if(progress)progress.value=end?elapsedReplay/end:0;
    const btn=$<HTMLButtonElement>('replay-play');
    if(btn){
      btn.disabled=exporter?.state==='recording';
      const label=replayRunning?'Pause replay':elapsedReplay>=end?'Replay again':'Play replay';
      if(btn.textContent!==label)btn.textContent=label;
    }
    set('replay-elapsed',fmtTime(elapsedReplay)+' / '+fmtTime(end));
  }
  function exitReplay(){
    exportSequence++;
    if(exporter?.state==='recording')exporter.stop();
    if(replaying)canvas.inert=false;
    exporter=null;replaying=false;replayRunning=false;elapsedReplay=0;replayOpener=null;visible('replay',false);
    const b=$<HTMLButtonElement>('save-clip');if(b){b.disabled=false;b.textContent='Save clip (.webm)'}
    renderTime=0;scheduleFrame();
  }
  function viewReplay(opener:HTMLElement){
    if(!replay?.length||!canPlay())return;
    resetInput();replayOpener=opener;canvas.inert=true;elapsedReplay=0;replaying=true;replayRunning=true;visible('replay',true);
    replayControls();renderTime=0;scheduleFrame();$('replay-exit')?.focus();
  }
  ui('replay-open',()=>viewReplay($('replay-open')));
  function closeReplayFromInput(){
    const opener=replayOpener??canvas;
    exitReplay();
    visible('replay-open',!!replay?.length);
    opener.focus({preventScroll:true});
  }
  ui('replay-exit',closeReplayFromInput);
  ui('replay-play',()=>{
    if(!replaying||!replay?.length||exporter?.state==='recording')return;
    if(elapsedReplay>=replayEnd())elapsedReplay=0;
    replayRunning=!replayRunning;replayControls();renderTime=0;scheduleFrame();
  });
  ui('save-clip',()=>{
    if(!replaying||exporter?.state==='recording')return;
    const b=$<HTMLButtonElement>('save-clip');
    const id=++exportSequence;
    exporter=capture(canvas,blob=>{
      if(id!==exportSequence)return;
      downloadBlob(blob,'spitefall-fall-'+seed+'.webm');
      if(b){b.disabled=false;b.textContent='Save clip (.webm)'}
      replayControls();
    });
    if(!exporter){if(b)b.textContent='WebM unavailable';return}
    elapsedReplay=0;replayRunning=true;
    if(b){b.disabled=true;b.textContent='Recording…'}
    replayControls();renderTime=0;scheduleFrame();
  });

  function hud(p:ReturnType<typeof physics.player>){
    set('altitude',Math.max(0,Math.floor(p.y)).toString().padStart(3,'0'));
    set('best',Math.floor(best).toString().padStart(3,'0'));
    set('time',fmtTime(elapsed));set('spite',eco.spite.toString());
    const biome=world.biomeFor(p.y);
    set('stage-index',String(biome+1).padStart(2,'0'));
    set('biome',['The Foundry Shaft','The Frozen Spillway','The Glass Crucible','The Crown Spire'][biome]??'The Foundry Shaft');
    const altar=$<HTMLButtonElement>('altar-open');
    if(altar){altar.disabled=!p.safe||won;altar.dataset.state=p.safe?'ready':'locked';altar.classList.toggle('affordable',p.safe&&eco.offers.some(r=>eco.canBuy(r.id)))}
    for(const e of $('sockets')?.querySelectorAll<HTMLElement>('[data-relic]')??[]){
      const id=e.dataset.relic!;
      const available=eco.charges(id);
      const cooldown=eco.cooldown(id);
      e.classList.toggle('ready',available>0);
      e.classList.toggle('cooling',available<=0);
      const equipped=eco.equipped.find(r=>r.id===id);
      const duration=equipped?.modifiers.cooldownSeconds;
      e.style.setProperty('--cool',(cooldown>0&&typeof duration==='number'?clamp(cooldown/duration,0,1)*100:available>0?0:100)+'%');
      const label=(equipped?.name??id)+(cooldown>0?' · '+Math.ceil(cooldown)+'s cooldown':available>0?' · '+available+' charge ready':' · Used this jump');
      if(e.title!==label){e.title=label;e.setAttribute('aria-label',label)}
    }
    const activeButton=$<HTMLButtonElement>('touch-active');
    if(activeButton){
      const ready=(!p.grounded||eco.canCeilingLaunch)&&!!(eco.anchor||eco.isGliding||eco.canBrake||eco.equipped.some(r=>r.active&&eco.charges(r.id)>0));
      activeButton.disabled=!ready;activeButton.dataset.ready=String(ready);
      const name=eco.anchor?'Release tether':eco.isGliding?'Fold wings':'Use active relic';
      if(activeButton.getAttribute('aria-label')!==name)activeButton.setAttribute('aria-label',name);
    }
    const jump=$<HTMLButtonElement>('touch-charge');
    if(jump)jump.disabled=!(startedKey||p.canLaunch||eco.canCeilingLaunch);
    const hud=$('hud');
    refreshAim(p);
    const support=platforms[p.platformIndex];
    if(!manualHintShown&&started&&support&&support.y>=starterAssistHeight&&p.settled){
      manualHintShown=showToast('Aim with arrows. Hold Jump or Space for power.',3.2);
    }
    launchGuide.update(support?.id==='camp'?'camp':support&&support.y>1?'ledge':'air',p.grounded&&p.canLaunch,p.settled);
    const falling=!p.grounded&&p.vy< -4&&eco.drop>=4;
    const flight=p.canLaunch?'ready':falling?'falling':p.grounded?'settling':'airborne';
    if(hud.dataset.flight!==flight)hud.dataset.flight=flight;
    set('run-state',flight==='ready'?'Ready':flight==='settling'?'Recovering':flight==='falling'?'Falling':'Airborne');
    visible('drop',eco.drop>=cfg.spiteEconomy.minDropMetersForSpite&&!replaying);
    set('drop',Math.floor(eco.drop)+' m fall');
    visible('replay-open',!!replay?.length&&!replaying);
  }
  function paintCharge(){
    const p=physics.player(),h=$('hud');
    const status=charge>1?'overcharge':charge>0?'charging':p.canLaunch?'ready':'locked';
    if(h.dataset.launch!==status)h.dataset.launch=status;
    set('charge-message',charge>1?'Overcharged':charge>=.98?'Release':charge>0?'Release to jump':'Jump charge');
    const meter=$<HTMLProgressElement>('charge');
    if(meter){meter.value=clamp(charge,0,1);meter.classList.toggle('overcharge',charge>1)}
  }

  const canSim=canPlay;
  function update(dt:number){
    const p0=physics.player();
    const mods=eco.mods(p0.surface,charge);
    const intent=aiming+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    if(!intent){steerDirection=0;nextSteer=0;steerSteps=0}
    else{
      const direction=Math.sign(intent);
      if(steerDirection!==direction){steerDirection=direction;nextSteer=aimRepeatDelay;steerSteps=0}
      nextSteer-=dt;
      while(nextSteer<=0){moveAim(direction,aimRepeatScale(++steerSteps,aimMode==='manual'));nextSteer+=aimRepeatInterval}
    }
    if(startedKey){
      charge=chargeRatio();
    }
    if(keys.has('KeyR')){
      resetHold+=dt;
      if(resetHold>=1.2){keys.delete('KeyR');doReset();return}
    }
    if(started){
      elapsed+=dt;
      if(elapsed-lastTrace>=.5){trace[traceAt]=Math.max(0,p0.y);traceAt=(traceAt+1)%trace.length;traceCount=Math.min(trace.length,traceCount+1);lastTrace=elapsed}
    }
    if(stopTime>0){stopTime-=dt;return}
    acc+=dt*(mods.timeScale||1);
    while(acc+1e-9>=step){
      acc-=step;
      Object.assign(previous,physics.player());
      const t=ticks*step;
      const weather=climate(weathers[world.biomeFor(previous.y)]??'',t,previous);
      const m=eco.mods(previous.surface,charge);
      physics.step({...m,gravity:(m.gravity??1)*weather.gravity,frost:weather.grip,resonance:weather.glass});
      if(weather.dx||weather.dy)physics.kick(weather.dx*step*(m.wind??1),weather.dy*step);
      const gate=world.gates.find(g=>Math.abs(g.y-previous.y)<4);
      if(gateCooldown>0)gateCooldown-=step;
      if(gate){
        const at=gatePosition(gate,t);
        if(lastGate!==gate.id){lastGate=gate.id;showToast(gate.name.toUpperCase(),2.5)}
        if(gateCooldown<=0&&Math.abs(at.x-previous.x)<1.1&&Math.abs(at.y-previous.y-.45)<.9&&Math.abs(previous.vy)>1){
          physics.kick(Math.sign(previous.x-at.x||1)*4*(m.knockback??1),-1.25*(m.knockback??1),2*(m.knockback??1));
          gateCooldown=.75;
        }
      }
      if(weather.warning&&weather.label!==lastStorm&&showToast(weather.label+' incoming',2.1))lastStorm=weather.label;
      else if(!weather.warning)lastStorm='';
      const p=physics.player();
      if(++ticks%2===0)recorder.push(p,charge);
      naraImpact.observe(p,ticks*step,charge);
      const outcome=eco.tick(p,step,charge);
      applyEffect(outcome);
      if(p.impact>2.2){
        foley.impact(p.impact,p.surface);
        if(p.impact>=cfg.camera.heavyImpactSpeedThreshold&&!reduced())stopTime=cfg.camera.heavyImpactHitStopSeconds;
      }
      if(outcome&&outcome.drop>=cfg.spiteEconomy.minDropMetersForSpite){
        if(outcome.earned>0){
          showToast('+'+outcome.earned+' SPITE · '+outcome.drop.toFixed(0)+' M FALL',3.8,true);
          foley.bank();
        }else showToast('This altitude band is depleted.');
        if(outcome.drop>=cfg.replay.minFallMetersForClipPrompt){
          replay=recorder.snapshot();illustrationReplayFrame=replay.sample.bind(replay);
          replayImpact.reset();
        }
      }
      const platform=platforms[p.platformIndex??-1];
      const grab=eco.has('greed_magnet')?6:1;
      const shard=platform?.shard&&!collected.has(platform.id)?platform:shards.find(s=>
        !collected.has(s.id)&&Math.abs(s.y-p.y)<grab+1&&Math.hypot(s.x-p.x,s.y+.65-p.y)<grab);
      if(shard?.shard){
        collected.add(shard.id);eco.spite+=shard.shard;showToast('Golden Shard · +'+shard.shard+' SPITE');foley.altar();
      }
      const milestone=Math.floor(p.y/50);
      if(milestone>lastMilestone&&milestone<10){
        lastMilestone=milestone;showToast(milestone*50+' M · LANDMARK',2.7);
      }
      if(p.grounded&&p.y>=499.75&&Math.abs(p.vy)<.35&&Math.abs(p.vx)<.35)summitTime+=step;else summitTime=0;
      if(summitTime>=2){won=true;foley.bank();summary();break}
    }
    if(eco.peak>=best+1){best=eco.peak;updateBest(seed,best)}
  }
  function doReset(){
    if(resetting)return;
    resetting=true;resetInput();
    for(const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))d.close();
    exitReplay();
    void createPhysics(platforms).then(next=>{
      physics.dispose();physics=next;identityReset(!menuPaused);
      if(menuPaused)shell.showTitle('Back at Base Camp. Your best altitude stays.');
    }).catch(()=>showToast('Could not reset. Your run is still here.',4)).finally(()=>{resetting=false;renderTime=0;scheduleFrame()});
  }
  ui('reset',()=>showDialog('reset-dialog'));
  ui('restart',()=>{if(won)doReset();else showDialog('reset-dialog')});
  ui('confirm-reset',doReset);
  function frame(now:number){
    raf=0;
    if(menuPaused||document.hidden)return;
    const frameDt=Math.max(0,(now-(renderTime||now))/1000);
    const dt=Math.min(cfg.simulation.maxFrameDt,frameDt);
    renderTime=now;
    if(canSim())update(dt);
    let includeCharge=charge;
    const p=physics.player();
    let pose:Pose=p;
    if(replaying&&replay?.length){
      const end=replayEnd();
      if(replayRunning)elapsedReplay=Math.min(end,elapsedReplay+(document.hidden?0:Math.min(.75,frameDt)));
      const clip=replay.sample(elapsedReplay*60);
      pose=clip;includeCharge=clip.charge;
      if(elapsedReplay>=end){
        replayRunning=false;
        if(exporter?.state==='recording')exporter.stop();
      }
      replayControls();
    }else{
      const a=clamp(acc/step,0,1);
      const angle=Math.atan2(Math.sin(p.rot-previous.rot),Math.cos(p.rot-previous.rot));
      pose={...p,x:previous.x+(p.x-previous.x)*a,y:previous.y+(p.y-previous.y)*a,rot:previous.rot+angle*a};
    }
    if(!replaying)refreshAim(p);
    const mods=eco.mods(p.surface,includeCharge);
    const closeGate=world.gates.find(g=>Math.abs(g.y-pose.y)<18);
    const weather=climate(weathers[world.biomeFor(p.y)]??'',ticks*step,p);
    const reduce=reduced(), replayFrame=replaying&&replay?.length?illustrationReplayFrame:undefined;
    const impactPose=replayFrame&&replay?replayImpact.sample(pose,elapsedReplay,includeCharge,reduce,replayFrame,replay.length):
      naraImpact.sample(p,ticks*step,includeCharge,reduce);
    const reboundPose=replayFrame&&replay?replayImpact.rebound(pose,elapsedReplay,includeCharge,reduce,replayFrame,replay.length):
      naraImpact.rebound(p,ticks*step,includeCharge,reduce);
    const idlePreview=(!impactPose||aiming!==0)&&!replaying&&p.grounded&&p.canLaunch&&!includeCharge&&!drag&&(p.y<starterAssistHeight||steered);
    const previewPower=idlePreview?quickPower:includeCharge;
    const ledge=!replaying&&p.grounded?platforms[p.platformIndex]:undefined;
    const edgeOffset=ledge?p.x-ledge.x:0;
    const supportEdge=ledge&&ledge.w>0?Math.sign(edgeOffset)*clamp((Math.abs(edgeOffset)/(ledge.w*.5)-.55)/.4,0,1):0;
    renderer.render(pose,{hidden:physics.hidden,breaking:physics.breaking,collected,gate:closeGate?gatePosition(closeGate,ticks*step):undefined,tilt:mods.tilt,gravity:24*weather.gravity*(mods.gravity??1),previewSpeed:(5.5+12*Math.min(1,previewPower))*(mods.speed??1)*(previewPower>1?1.1:1),charge:includeCharge,aim:replaying?0:aim,replay:replaying,clock:replaying?elapsedReplay:ticks*step,supportEdge,illustrationReplayFrame:replayFrame,naraImpact:impactPose,naraRebound:reboundPose,previewHint:idlePreview,preview:!replaying&&p.grounded&&(idlePreview||includeCharge>0)&&!mods.hideTrajectory,reduce,quality:prefs.quality,relics:Array.from(slots,s=>eco.equipped.find(r=>eco.getSlot(r.id)===s)?.id??null),dt});
    foley.update(p.vy,charge,!canSim());
    paintCharge();
    const moving=canSim()||(replaying&&replayRunning);
    if(now>statsTick||!moving){hud(p);statsTick=now+100}
    if(moving)scheduleFrame();
    else renderTime=0;
  }

  function seedHud(){
    set('seed',seed);
    const seedLabel=document.querySelector('.seed-label');if(seedLabel)seedLabel.textContent=custom?'Seed ':'Daily ';
  }
  seedHud();buildSockets();hud(physics.player());
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();shell.graphicsLost()});
  function pause(){
    if(replaying)exitReplay();
    menuPaused=true;resetInput();
    stopFrames();
    if(eco.peak>best){best=eco.peak;updateBest(seed,best)}
  }
  function resume(){
    menuPaused=false;
    resetInput();renderTime=0;statsTick=0;
    scheduleFrame();
    if(won)summary();
  }
  async function replace(next:RunSeed){
    pause();
    if(next.value!==seed){
      const nextPlatforms=world.generateTower(next.value);
      const nextPhysics=await createPhysics(nextPlatforms);
      let nextRenderer:ReturnType<typeof createVisual>|undefined;
      try{
        nextRenderer=createVisual(canvas,nextPlatforms);
        nextRenderer.render(nextPhysics.player(),{charge:0,aim:.27,preview:false,reduce:reduced(),quality:prefs.quality,relics:[],dt:0});
      }catch(e){nextRenderer?.dispose();nextPhysics.dispose();throw e}
      renderer.dispose();physics.dispose();
      renderer=nextRenderer;physics=nextPhysics;platforms=nextPlatforms;
      seed=next.value;shards=platforms.filter(p=>p.shard);
      weathers=[0,1,2,3].map(b=>world.weatherFor(seed,b));
    }else{
      const fresh=await createPhysics(platforms);
      physics.dispose();physics=fresh;
    }
    custom=next.kind==='custom';best=bestFor(seed);
    seedHud();identityReset(false);
  }
  const report={
    get state(){const p=physics.player();return {mode:mode(),ticks,elapsed,player:{...p},peak:eco.peak,spite:eco.spite,seed,won,replayFrames:replay?.length??0,canAltar:p.safe,charge,aim,quickPower,aimedTo,equipped:eco.equipped.map(r=>r.id),settled:p.settled}},
    get stats(){return {...renderer.stats(),fixedDt:step}}
  };
  Object.defineProperty(window,'__spitefall',{value:report});
  if(import.meta.env.VITE_SPITEFALL_QA==='1')Object.defineProperty(window,'__spitefallQA',{value:{
    placeAt(x:number,y:number){
      physics.reset(x,y);naraImpact.reset();Object.assign(previous,physics.player());eco.resetFall(y);acc=0;started=true;
    },
    advance(seconds:number){
      for(let i=0,n=Math.min(3600,Math.max(0,Math.round(seconds/step)));i<n&&canSim();i++)update(step);
      hud(physics.player());
    }
  }});
  return {pause,resume,replace,clearInput:resetInput,syncPrefs(){foley.setMuted(prefs.mute);scheduleFrame()},
    snapshot(){return {altitude:physics.player().y,peak:eco.peak,seed,elapsed,won}}};
}
mountShell(boot);

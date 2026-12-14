import './cover.css';
import {relicIcon} from './relicArt';
import {createFoley} from './foley';
import {FallRecorder, FallClip, capture, downloadBlob, type Pose} from './replay';
import {climate,gatePosition} from './climate';
import cfg from './data/physics-constants.json';

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const set=(id:string,v:string)=>{const e=$(id);if(e&&e.textContent!==v)e.textContent=v};
const visible=(id:string,show:boolean)=>{const e=$(id);if(e)e.hidden=!show};
const ctrl=cfg.launchControls, step=cfg.simulation.fixedDt;
const maxAngle=ctrl.maxAimAngleFromVerticalDeg*Math.PI/180;
const clamp=(s:number,l:number,h:number)=>Math.min(h,Math.max(l,s));
const titleCase=(v:string)=>v.replace(/_/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
const ui=(id:string,fn:()=>void)=>$(id)?.addEventListener('click',fn);
const read=<T>(key:string,otherwise:T):T=>{try{const v=localStorage.getItem(key);return v?JSON.parse(v) as T:otherwise}catch{return otherwise}};
const save=(key:string,value:unknown)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};
const fmtTime=(n:number)=>Math.floor(n/60).toString().padStart(2,'0')+':'+Math.floor(n%60).toString().padStart(2,'0');
function txt<K extends keyof HTMLElementTagNameMap>(tag:K,text:string,cls?:string){
  const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;
}

async function boot(){
  const canvas=$<HTMLCanvasElement>('shaft');
  if(!canvas)throw new Error('Missing game canvas');
  const [world,{createPhysics},{createVisual},{RunEconomy,slots}]=await Promise.all([
    import('./tower'),import('./physics'),import('./visual'),import('./relics')
  ]);
  const custom=new URLSearchParams(location.search).get('seed');
  const seed=custom&&/^[a-zA-Z0-9_-]{1,40}$/.test(custom)?custom:world.dailySeed();
  const weathers=[0,1,2,3].map(b=>world.weatherFor(seed,b));
  const platforms=world.generateTower(seed);
  let physics=await createPhysics(platforms);
  let visual:ReturnType<typeof createVisual>;
  try{visual=createVisual(canvas,platforms)}catch(e){physics.dispose();throw e}
  let eco=new RunEconomy(seed,platforms);
  const foley=createFoley();
  const recorder=new FallRecorder();
  let replay:FallClip|null=null,replaying=false,elapsedReplay=0,exporter:MediaRecorder|null=null;
  let won=false,started=false,elapsed=0,stopTime=0,summitTime=0,ticks=0,acc=0;
  let startedKey=false,chargeStart=0,heldSeconds=0,aim=.27,charge=0,aiming=0,resetHold=0;
  let drag:{id:number,x:number,y:number}|null=null;
  let lastMilestone=0,toastUntil=0,statsTick=0,lastGate: string|undefined, gateCooldown=0,lastStorm='';
  const collected=new Set<string>();
  const shards=platforms.filter(p=>p.shard);
  const trace=new Float32Array(1800);
  let traceCount=0,traceAt=0,lastTrace=-1;
  const keys=new Set<string>();
  const bestKey='spitefall:best:'+seed;
  const defaults={reduce:false,mute:false,forward:false,quality:'balanced'};
  const raw=read('spitefall:settings',defaults);
  const prefs={
    reduce:raw?.reduce===true,mute:raw?.mute===true,forward:raw?.forward===true,
    quality:['low','balanced','native'].includes(raw?.quality)?raw.quality:'balanced'
  };
  const osReduce=matchMedia('(prefers-reduced-motion: reduce)');
  const reduced=()=>prefs.reduce||osReduce.matches;
  let best=Math.max(0,Number(read(bestKey,0))||0);
  const previous={...physics.player()};
  let renderTime=0;
  const mode=()=>replaying?'replay':won?'summit':document.querySelector('dialog[open]')?'paused':'playing';
  const showToast=(line:string,seconds=2.8)=>{set('toast',line);visible('toast',true);toastUntil=performance.now()+seconds*1000};
  function applySettings(){
    save('spitefall:settings',prefs);
    foley.setMuted(prefs.mute);
    $('mute')?.setAttribute('aria-pressed',String(prefs.mute));
    for(const [id,value] of [['reduce',prefs.reduce],['sound-off',prefs.mute],['aim-forward',prefs.forward]] as const){
      const item=$<HTMLInputElement>(id);if(item)item.checked=value;
    }
    const quality=$<HTMLSelectElement>('quality');if(quality)quality.value=prefs.quality;
    document.documentElement.classList.toggle('reduced',reduced());
  }
  function resetInput(){
    const activeDrag=drag;drag=null;
    if(activeDrag&&canvas.hasPointerCapture(activeDrag.id))canvas.releasePointerCapture(activeDrag.id);
    keys.clear();aiming=0;startedKey=false;chargeStart=0;heldSeconds=0;resetHold=0;charge=0;
  }
  const dialog=(id:string)=>$<HTMLDialogElement>(id);
  function showDialog(id:string){
    const el=dialog(id);
    if(!el||el.open)return;
    if(replaying)exitReplay();
    for(const old of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))old.close();
    resetInput();el.showModal();
  }
  document.querySelectorAll<HTMLDialogElement>('dialog').forEach(d=>{
    d.addEventListener('cancel',resetInput);
    d.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>d.close()));
  });
  function canPlay(){return !won&&!replaying&&!document.querySelector('dialog[open]')&&!document.hidden}
  function launch(){
    if(!canPlay()||charge<=0)return;
    const p=physics.player();
    const mods=eco.mods(p.surface,charge);
    const useCharge=Math.max(charge,mods.minCharge??ctrl.minChargeRatio,mods.freeCharge?1:0);
    if(physics.launch(aim+mods.wobble,useCharge,{...mods,ceiling:eco.canCeilingLaunch})){
      started=true;
      eco.launched(useCharge,useCharge>1);
      foley.launch(Math.min(useCharge,1));
      visible('hint',false);
    }
  }
  function applyEffect(e:ReturnType<typeof eco.trigger>){
    if(!e)return;
    if(e.warp){
      physics.reset(e.warp.x,e.warp.y);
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
  function prepare(){
    if(!canPlay()||!(physics.player().canLaunch||eco.canCeilingLaunch)||drag||startedKey)return;
    foley.unlock();startedKey=true;chargeStart=performance.now();heldSeconds=0;charge=ctrl.minChargeRatio;
  }
  function chargeRatio(){
    heldSeconds=Math.max(0,(performance.now()-chargeStart)/1000);
    const m=eco.mods(physics.player().surface,charge);
    return heldSeconds>=ctrl.overchargeStartSeconds?1.1:m.freeCharge?1:clamp(heldSeconds/(m.chargeTime||ctrl.fullChargeSeconds),.15,1);
  }
  function release(){
    if(!startedKey)return;
    charge=chargeRatio();startedKey=false;launch();charge=0;heldSeconds=0;chargeStart=0;
  }
  function dragMove(event:PointerEvent){
    if(event.pointerId!==drag?.id)return;
    const sx=event.clientX-drag.x,sy=event.clientY-drag.y,d=prefs.forward?1:-1;
    if(Math.hypot(sx,sy)<8){charge=0;return}
    aim=clamp(Math.atan2(d*sx,-d*sy),-maxAngle,maxAngle);
    charge=clamp(Math.hypot(sx,sy)/Math.min(145,Math.max(110,innerHeight*.26)),.15,1);
  }
  canvas.addEventListener('pointerdown',event=>{
    if(!canPlay()||drag||startedKey||!(physics.player().canLaunch||eco.canCeilingLaunch)||event.button!==0)return;
    event.preventDefault();foley.unlock();canvas.focus({preventScroll:true});
    drag={id:event.pointerId,x:event.clientX,y:event.clientY};charge=0;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove',dragMove);
  canvas.addEventListener('pointerup',event=>{
    if(event.pointerId!==drag?.id)return;
    dragMove(event);drag=null;launch();charge=0;
    if(canvas.hasPointerCapture(event.pointerId))canvas.releasePointerCapture(event.pointerId);
  });
  for(const event of ['lostpointercapture','pointercancel'])canvas.addEventListener(event,e=>{
    if((e as PointerEvent).pointerId===drag?.id){drag=null;charge=0}
  });
  canvas.addEventListener('contextmenu',e=>e.preventDefault());
  canvas.addEventListener('pointerdown',e=>{if(e.button===2){e.preventDefault();active()}});
  window.addEventListener('blur',resetInput);
  document.addEventListener('visibilitychange',resetInput);
  window.addEventListener('pointerdown',foley.unlock,{once:true});
  window.addEventListener('keydown',foley.unlock,{once:true});
  const typing=(t:EventTarget|null)=>t instanceof HTMLElement&&t.matches('button,input,select,textarea,a,summary,[contenteditable]');
  const aimKeys=new Set(['KeyA','KeyD','ArrowLeft','ArrowRight']);
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(replaying&&e.code==='Escape'){e.preventDefault();exitReplay();return}
    if(!canPlay()||typing(e.target))return;
    if(e.code==='Tab'&&!e.shiftKey&&physics.player().safe){
      e.preventDefault();openAltar();return;
    }
    if(aimKeys.has(e.code)||['Space','KeyE','ShiftLeft','KeyR'].includes(e.code))e.preventDefault();
    keys.add(e.code);
    if(e.repeat)return;
    if(e.code==='Space')prepare();
    if(e.code==='KeyE'||e.code==='ShiftLeft')active();
    if(e.code==='KeyV')viewReplay();
  });
  window.addEventListener('keyup',e=>{
    keys.delete(e.code);
    if(e.code==='Space'&&startedKey){e.preventDefault();release()}
    if(e.code==='KeyR')resetHold=0;
  });
  function hold(id:string,start:()=>void,end:()=>void,cancel:()=>void=end){
    const e=$(id);if(!e)return;
    let pointer=-1;
    e.addEventListener('pointerdown',ev=>{if(ev.button!==0||pointer>=0)return;ev.preventDefault();pointer=ev.pointerId;e.setPointerCapture(pointer);start()});
    e.addEventListener('pointerup',ev=>{if(ev.pointerId!==pointer)return;pointer=-1;end()});
    for(const name of ['pointercancel','lostpointercapture'])e.addEventListener(name,ev=>{
      if((ev as PointerEvent).pointerId===pointer){pointer=-1;cancel()}
    });
  }
  hold('touch-left',()=>{aiming=-1},()=>{aiming=0});
  hold('touch-right',()=>{aiming=1},()=>{aiming=0});
  hold('touch-charge',prepare,release,()=>{startedKey=false;charge=0;heldSeconds=0});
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
    set('synergy',eco.synergies.map(s=>s.name).join(' · '));
    visible('synergy',eco.synergies.length>0);
  }
  function paintAltar(){
    set('altar-spite',eco.spite.toString());
    $('offers')?.replaceChildren(...eco.offers.map(r=>{
      const e=txt('button','','offer');e.type='button';
      const label=txt('strong','');label.append(relicIcon(r.id),document.createTextNode(r.name));
      e.append(label,txt('small',titleCase(r.slot)+' · Tier '+r.tier),txt('b',eco.price(r)+' SP'),
        txt('span','+ '+r.up,'power'),txt('span','− '+r.down,'curse'));
      const synergy=eco.previewSynergy(r.id);if(synergy)e.append(txt('em','Synergy · '+synergy.name));
      e.dataset.cost=String(eco.price(r));
      e.disabled=!eco.canBuy(r.id);
      e.addEventListener('click',()=>{if(eco.buy(r.id)){foley.altar();set('altar-note',r.name+' equipped.');buildSockets();paintAltar();$('reroll')?.focus()}});
      return e;
    }));
    const items=eco.equipped.map(r=>{
      const b=txt('button',r.name+' · Scrap +'+eco.refund(r.id)+' SP','scrap');
      b.dataset.refund=String(eco.refund(r.id));
      b.addEventListener('click',()=>{if(eco.jettison(r.id)){set('altar-note',r.name+' scrapped.');buildSockets();paintAltar();$('reroll')?.focus()}});
      return b;
    });
    $('equipped')?.replaceChildren(...(items.length?items:[txt('p','All four sockets are empty.')]));
    const reroll=$<HTMLButtonElement>('reroll');
    if(reroll){reroll.disabled=eco.spite<eco.rerollCost||eco.equipped.length>=4;reroll.textContent='Reroll · '+eco.rerollCost+' SP'}
  }
  function openAltar(){
    if(!canPlay()||!physics.player().safe)return;
    paintAltar();set('altar-note','Trade your Spite for a relic. Every gift has a cost.');showDialog('altar-dialog');
  }
  ui('altar-open',openAltar);
  ui('reroll',()=>{if(eco.reroll()){foley.altar();set('altar-note','New offerings revealed.');paintAltar()}});
  ui('settings',()=>showDialog('settings-dialog'));
  ui('help',()=>showDialog('help-dialog'));
  ui('mute',()=>{prefs.mute=!prefs.mute;applySettings();foley.unlock()});
  for(const [id,key] of [['reduce','reduce'],['sound-off','mute'],['aim-forward','forward']] as const){
    $<HTMLInputElement>(id)?.addEventListener('change',e=>{prefs[key]=(e.target as HTMLInputElement).checked;applySettings();foley.unlock()});
  }
  $<HTMLSelectElement>('quality')?.addEventListener('change',e=>{prefs.quality=(e.target as HTMLSelectElement).value;applySettings()});

  function identityReset(){
    eco=new RunEconomy(seed,platforms);recorder.clear();replay=null;
    won=false;started=false;elapsed=0;summitTime=0;ticks=0;acc=0;
    lastMilestone=0;stopTime=0;aim=.27;collected.clear();lastGate=undefined;gateCooldown=0;lastStorm='';
    traceCount=0;traceAt=0;lastTrace=-1;
    Object.assign(previous,physics.player());visible('hint',true);buildSockets();showToast('Back at Base Camp. No Spite awarded.');
    canvas.focus({preventScroll:true});
  }
  function summary(){
    set('result-title',won?'The Crown is yours.':'Daily ascent');
    set('result-stats',`${Math.floor(eco.peak)} m peak · ${eco.worst.toFixed(1)} m worst fall · ${fmtTime(elapsed)}`);
    showDialog('summit-dialog');
  }
  ui('summary',summary);
  function shareText(){return `SPITEFALL / ${seed}\nPeak ${Math.floor(eco.peak)} m · Worst fall ${eco.worst.toFixed(1)} m · ${fmtTime(elapsed)}\n${eco.equipped.map(r=>r.name).join(' · ')||'No relics equipped'}`}
  ui('share-copy',()=>{
    const summary=shareText();
    const fallback=()=>{const e=$('result-stats');const field=txt('textarea',summary);field.readOnly=true;field.setAttribute('aria-label','Run summary; select to copy');e?.replaceChildren(field);field.focus();field.select()};
    if(navigator.clipboard)void navigator.clipboard.writeText(summary).then(()=>set('result-stats','Run summary copied.')).catch(fallback);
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
  function exitReplay(){
    if(exporter?.state==='recording')exporter.stop();
    exporter=null;replaying=false;elapsedReplay=0;visible('replay',false);
    const b=$<HTMLButtonElement>('save-clip');if(b){b.disabled=false;b.textContent='Save WebM'}
  }
  function viewReplay(){
    if(!replay?.length||!canPlay())return;
    resetInput();elapsedReplay=0;replaying=true;visible('replay',true);
    $('replay-exit')?.focus();
  }
  ui('replay-open',viewReplay);
  ui('replay-exit',()=>{exitReplay();$('replay-open')?.focus()});
  ui('save-clip',()=>{
    if(!replaying||exporter?.state==='recording')return;
    const b=$<HTMLButtonElement>('save-clip');
    exporter=capture(canvas,blob=>{downloadBlob(blob,'spitefall-fall-'+seed+'.webm');if(b){b.disabled=false;b.textContent='Save WebM'}});
    if(!exporter){if(b)b.textContent='WebM unavailable';return}
    elapsedReplay=0;
    if(b){b.disabled=true;b.textContent='Recording…'}
  });

  function hud(p:ReturnType<typeof physics.player>){
    set('altitude',Math.max(0,Math.floor(p.y)).toString().padStart(3,'0'));
    set('best',Math.floor(best).toString().padStart(3,'0'));
    set('time',fmtTime(elapsed));set('spite',eco.spite.toString());
    const biome=world.biomeFor(p.y);
    set('biome',['The Foundry Shaft','The Frozen Spillway','The Glass Crucible','The Crown Spire'][biome]??'The Foundry Shaft');
    const altar=$<HTMLButtonElement>('altar-open');
    if(altar){altar.disabled=!p.safe||won;altar.classList.toggle('affordable',p.safe&&eco.offers.some(r=>eco.canBuy(r.id)))}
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
    if(activeButton)activeButton.disabled=!eco.canBrake&&!eco.equipped.some(r=>r.active);
    const meter=$<HTMLProgressElement>('charge');
    if(meter){meter.value=clamp(charge,0,1);meter.classList.toggle('overcharge',charge>1)}
    visible('drop',eco.drop>=cfg.spiteEconomy.minDropMetersForSpite&&!replaying);
    set('drop',Math.floor(eco.drop)+' m fall');
    visible('replay-open',!!replay?.length&&!replaying);
  }

  let resetting=false;
  const canSim=()=>canPlay()&&!resetting;
  function update(dt:number){
    const p0=physics.player();
    const mods=eco.mods(p0.surface,charge);
    const intent=aiming+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0);
    if(!drag&&intent)aim=clamp(aim+intent*1.76*dt,-maxAngle,maxAngle);
    if(startedKey){
      charge=chargeRatio();
      if(charge>1)aim=clamp(aim+Math.sin(heldSeconds*35)*.001,-maxAngle,maxAngle);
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
      if(weather.warning&&weather.label!==lastStorm){lastStorm=weather.label;showToast(weather.label+' incoming',2.1)}
      else if(!weather.warning)lastStorm='';
      const p=physics.player();
      if(++ticks%2===0)recorder.push(p,charge);
      const outcome=eco.tick(p,step,charge);
      applyEffect(outcome);
      if(p.impact>2.2){
        foley.impact(p.impact,p.surface);
        if(p.impact>=cfg.camera.heavyImpactSpeedThreshold&&!reduced())stopTime=cfg.camera.heavyImpactHitStopSeconds;
      }
      if(outcome&&outcome.drop>=cfg.spiteEconomy.minDropMetersForSpite){
        if(outcome.earned>0){
          showToast('+'+outcome.earned+' SPITE · '+outcome.drop.toFixed(0)+' M FALL',3.8);
          foley.bank();
        }else showToast('This altitude band is depleted.');
        if(outcome.drop>=cfg.replay.minFallMetersForClipPrompt)replay=recorder.snapshot();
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
    if(eco.peak>=best+1){best=eco.peak;save(bestKey,best)}
  }
  function doReset(){
    if(resetting)return;
    resetting=true;resetInput();
    for(const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]'))d.close();
    exitReplay();
    void createPhysics(platforms).then(next=>{
      physics.dispose();physics=next;identityReset();
    }).catch(()=>showToast('Could not reset. Your run is still here.',4)).finally(()=>{resetting=false});
  }
  ui('reset',()=>showDialog('reset-dialog'));
  ui('restart',()=>{if(won)doReset();else showDialog('reset-dialog')});
  ui('confirm-reset',doReset);
  function frame(now:number){
    const frameDt=Math.max(0,(now-(renderTime||now))/1000);
    const dt=Math.min(cfg.simulation.maxFrameDt,frameDt);
    renderTime=now;
    if(canSim())update(dt);
    let includeCharge=charge;
    const p=physics.player();
    let pose:Pose=p;
    if(replaying&&replay?.length){
      const end=replay.length/60;
      elapsedReplay=Math.min(end,elapsedReplay+(document.hidden?0:Math.min(.75,frameDt)));
      const clip=replay.sample(elapsedReplay*60);
      pose=clip;includeCharge=clip.charge;
      const progress=$<HTMLProgressElement>('replay-progress');if(progress)progress.value=elapsedReplay/end;
      if(elapsedReplay>=end&&exporter?.state==='recording')exporter.stop();
    }else{
      const a=clamp(acc/step,0,1);
      const angle=Math.atan2(Math.sin(p.rot-previous.rot),Math.cos(p.rot-previous.rot));
      pose={...p,x:previous.x+(p.x-previous.x)*a,y:previous.y+(p.y-previous.y)*a,rot:previous.rot+angle*a};
    }
    const mods=eco.mods(p.surface,includeCharge);
    const closeGate=world.gates.find(g=>Math.abs(g.y-pose.y)<18);
    const weather=climate(weathers[world.biomeFor(p.y)]??'',ticks*step,p);
    visual.render(pose,{hidden:physics.hidden,breaking:physics.breaking,collected,gate:closeGate?gatePosition(closeGate,ticks*step):undefined,tilt:mods.tilt,gravity:24*weather.gravity*(mods.gravity??1),previewSpeed:(5.5+12*Math.min(1,includeCharge))*(mods.speed??1)*(includeCharge>1?1.1:1),charge:includeCharge,aim,preview:!replaying&&p.grounded&&includeCharge>0&&!mods.hideTrajectory,reduce:reduced(),quality:prefs.quality,relics:Array.from(slots,s=>eco.equipped.find(r=>eco.getSlot(r.id)===s)?.id??null),dt});
    foley.update(p.vy,charge,!canSim());
    if(now>statsTick){hud(p);statsTick=now+100}
    if(toastUntil&&now>=toastUntil){visible('toast',false);toastUntil=0}
    requestAnimationFrame(frame);
  }

  set('seed',seed);
  const seedLabel=document.querySelector('.seed-label');if(seedLabel)seedLabel.textContent=custom?'Seed ':'Daily ';
  applySettings();buildSockets();hud(physics.player());
  const initial=physics.player();
  visual.render(initial,{charge:0,aim,preview:false,reduce:reduced(),quality:prefs.quality,relics:[],dt:0});
  visible('boot',false);
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();resetInput();visible('boot',true);set('boot-status','Graphics connection lost. Reload to restart.');visible('retry',true)});
  const report={
    get state(){const p=physics.player();return {mode:mode(),player:{...p},peak:eco.peak,spite:eco.spite,seed,won,replayFrames:replay?.length??0,canAltar:p.safe,charge,equipped:eco.equipped.map(r=>r.id),settled:p.settled}},
    get stats(){return {...visual.stats(),fixedDt:step}}
  };
  Object.defineProperty(window,'__spitefall',{value:report});
  if(import.meta.env.VITE_SPITEFALL_QA==='1')Object.defineProperty(window,'__spitefallQA',{value:{
    placeAt(x:number,y:number){
      physics.reset(x,y);Object.assign(previous,physics.player());eco.resetFall(y);acc=0;started=true;
    },
    advance(seconds:number){
      for(let i=0,n=Math.min(3600,Math.max(0,Math.round(seconds/step)));i<n&&canSim();i++)update(step);
      hud(physics.player());
    }
  }});
  requestAnimationFrame(frame);
}
ui('retry',()=>location.reload());
void boot().catch(e=>{
  console.error(e);
  set('boot-status','Could not open the shaft. Enable WebGL2 and reload.');
  visible('retry',true);
});

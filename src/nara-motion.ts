export type NaraMotionPose = {
  x:number;y:number;vx:number;vy:number;rot:number;grounded:boolean;safe:boolean;impact:number;surface:string;
};
export type NaraMotionOptions = {charge:number;aim:number;reduce:boolean;replay?:boolean;clock?:number;supportEdge?:number};
export type NaraRigPose = {
  pelvisY:number;lean:number;torsoTilt:number;headTilt:number;headYaw:number;headPitch:number;
  shoulderL:number;shoulderR:number;elbowL:number;elbowR:number;
  footLX:number;footRX:number;footLY:number;footRY:number;footLRot:number;footRRot:number;
  kneeBend:number;hairLag:number;harnessSwing:number;blink:number;
  scarfRoot:number;scarfMid:number;scarfTip:number;scarfYaw:number;
};

const sole=-.45,stance=.31,tau=2*Math.PI;
const clamp=(x:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x));
const valid=(x:number)=>Number.isFinite(x)?x:0;
const ease=(q:number)=>{const x=clamp(q);return x*x*(3-2*x)};
const pulse=(t:number,rise:number,end:number)=>ease(t/rise)*(1-ease((t-rise)/(end-rise)));
const makePose=():NaraRigPose=>({
  pelvisY:0,lean:0,torsoTilt:0,headTilt:0,headYaw:0,headPitch:0,
  shoulderL:0,shoulderR:0,elbowL:0,elbowR:0,
  footLX:-stance,footRX:stance,footLY:sole,footRY:sole,footLRot:0,footRRot:0,
  kneeBend:0,hairLag:0,harnessSwing:0,blink:0,scarfRoot:0,scarfMid:0,scarfTip:0,scarfYaw:0
});
const keys=Object.keys(makePose()) as (keyof NaraRigPose)[];
const fastFields=new Set<keyof NaraRigPose>(['footLY','footRY','pelvisY','kneeBend']);
const bootFields=new Set<keyof NaraRigPose>(['footLY','footRY']);
const position=(x:number,limit:number)=>clamp(x,-limit,limit);

function writeTarget(out:NaraRigPose,p:NaraMotionPose,o:NaraMotionOptions,time:number,
                     sinceLift:number,sinceLand:number,impact:number,landingWay:number,scrub:boolean) {
  const speed=valid(p.vx),vertical=valid(p.vy),aim=clamp(valid(o.aim),-1.25,1.25);
  const direction=position(p.grounded&&!scrub?Math.sin(aim)*1.4:speed/6,.98);
  const lead=direction<-.06?-1:1;
  const charge=p.grounded?ease((valid(o.charge)-.08)/.92):0;
  const lookFirst=p.grounded?Math.max(0,ease((valid(o.charge)-.06)/.44)-charge):0;

  if(o.reduce){
    out.pelvisY=p.grounded?-.082*charge:.025;
    out.lean=-direction*(.035+.027*charge);
    out.torsoTilt=0;
    out.headTilt=-.02*direction;
    out.headYaw=.22*direction;
    out.headPitch=0;
    out.shoulderL=p.grounded?-.18-.10*charge:-.31;
    out.shoulderR=p.grounded?.23+.10*charge:.33;
    out.elbowL=.26+.19*charge;
    out.elbowR=-.35-.19*charge;
    out.footLX=-stance-.022*charge;
    out.footRX=stance+.022*charge;
    out.footLY=p.grounded?sole:-.31;
    out.footRY=p.grounded?sole:-.30;
    out.footLRot=out.footRRot=0;
    out.kneeBend=p.grounded?.12+.28*charge:.36;
    out.hairLag=out.harnessSwing=out.blink=0;
    out.scarfRoot=out.scarfMid=out.scarfTip=out.scarfYaw=0;
    return;
  }

  const breath=Math.sin(time*1.82+.34);
  const sway=Math.sin(time*1.14-.58);
  const blinkClock=(time+(scrub?1.03:1.73))%4.67;
  out.blink=blinkClock<.14?Math.sin(Math.PI*blinkClock/.14)**2:0;

  if(p.grounded){
    const impactPose=scrub?impact*.68:impact*pulse(sinceLand,.072,.30);
    const settleLift=scrub?0:impact*.040*pulse(sinceLand-.112,.105,.338);
    const armSettle=scrub?impact*.46:impact*pulse(sinceLand-.023,.08,.36);
    const landingSide=scrub?direction:landingWay;
    const edge=scrub?0:position(valid(o.supportEdge??(p.safe?0:speed/3.8)),1)*(1-charge*.84)*(1-impactPose);
    const rim=Math.abs(edge);
    const feetHold=scrub?0:1-ease((sinceLand-.13)/.20);
    const skating=p.surface==='ice';
    const stride=ease((Math.abs(speed)-.42)/2.65)*(1-charge)*(1-feetHold*.82)*(skating?.24:1);
    const phase=time*tau*2.32+.27;
    const gait=Math.sin(phase);
    const breathe=(1-charge)*(1-impactPose)*(.010*breath+.006*sway);
    const drive=direction*(.14*charge+.083*impactPose)+position(speed/8,.2)*stride;
    const leadReach=.038*charge+.056*impactPose;
    const rightArm=.05+.15*charge+.10*impactPose;
    const leftArm=.03+.21*charge+.12*impactPose;
    out.pelvisY=-.018+breathe-.239*charge-.248*impactPose+settleLift+.028*stride*Math.abs(gait)-.045*rim;
    out.lean=-drive+.036*sway*(1-charge)*(1-impactPose)+.17*edge;
    out.torsoTilt=-.06*direction*charge-.13*landingSide*impactPose+.022*breath*(1-charge)+.06*edge;
    out.headTilt=.054*direction*charge+.036*sway-.081*impactPose-.064*edge;
    out.headYaw=(.35+.19*lookFirst)*direction+.075*(1-charge)+.17*edge;
    out.headPitch=-.15*charge+.22*impactPose+.025*breath-.12*lookFirst+.19*rim;
    out.shoulderL=-.17-leftArm-.15*armSettle-.11*direction*charge-.26*stride*gait-.24*rim;
    out.shoulderR=.19+rightArm+.16*armSettle-.09*direction*charge-.26*stride*gait+.25*rim;
    out.elbowL=.29+.57*charge+.32*impactPose+.14*armSettle+.06*breath+.14*rim;
    out.elbowR=-.42-.43*charge-.35*impactPose-.16*armSettle+.06*sway-.16*rim;
    const footing=.044*charge+.056*impactPose;
    out.footLX=-stance-footing+.043*stride*gait+(lead<0?-leadReach:leadReach*.48);
    out.footRX=stance+footing-.043*stride*gait+(lead>0?leadReach:-leadReach*.48);
    out.footLY=sole+.095*stride*Math.max(0,gait);
    out.footRY=sole+.095*stride*Math.max(0,-gait);
    out.footLRot=-.16*stride*gait+.042*impactPose;
    out.footRRot=.16*stride*gait-.035*impactPose;
    out.kneeBend=clamp(.15+.59*charge+.55*impactPose+.16*stride);
    out.hairLag=position(-.038*sway+.16*impactPose*lead-.08*direction*charge,.21);
    out.harnessSwing=position(.027*breath-.17*impactPose*lead+.071*stride*gait,.23);
    const clothTime=time*2.38;
    const clothFlow=ease(Math.abs(speed)/5);
    const dampWind=1-.52*charge;
    const rebuff=scrub?0:impact*pulse(sinceLand-.056,.10,.33);
    const tipRebuff=scrub?0:impact*pulse(sinceLand-.088,.117,.38);
    out.scarfRoot=position(.057*Math.sin(clothTime)*dampWind+.13*charge-.19*impactPose+.14*rebuff-.16*clothFlow,.55);
    out.scarfMid=position(.109*Math.sin(clothTime-.67)*dampWind+.055*charge-.27*impactPose+.18*rebuff-.09*clothFlow,.52);
    out.scarfTip=position(.156*Math.sin(clothTime-1.24)*dampWind+.026*charge-.30*impactPose+.36*tipRebuff-.06*clothFlow,.62);
    out.scarfYaw=position(.057*Math.sin(clothTime-.38)+.12*rim+.18*ease(-speed/6),.42);
    return;
  }

  const lift=scrub?ease((vertical-9.8)/6.5):1-ease(sinceLift/.205);
  const push=scrub?lift*.65:pulse(sinceLift,.043,.18);
  const sweep=scrub?lift*.70:pulse(sinceLift-.018,.069,.23);
  const toeLag=scrub?lift*.60:pulse(sinceLift-.036,.070,.26);
  const rise=ease(vertical/10.5);
  const drop=ease((-vertical-1.8)/11.2);
  const brace=ease((-vertical-5)/8.5);
  const apex=1-ease(Math.abs(vertical)/5.1);
  const curl=clamp(.20+.54*(1-rise)-.20*drop+.10*apex);
  const footLead=.125+.105*curl+.07*lift;
  const legAngle=.13+.17*curl-.08*drop;
  const spread=.024+.069*drop;
  const center=.053*direction*(1-.5*lift);
  const trail=sole+.27*curl-.055*lift-.042*drop-.040*toeLag-.049*brace;
  const drive=direction*(.101+.145*lift-.034*drop);
  out.pelvisY=.014+.084*lift+.046*push+.059*curl-.028*drop;
  out.lean=-drive+.038*lead*drop;
  out.torsoTilt=-.085*lead*lift-.081*direction+.064*lead*drop;
  out.headTilt=.031*direction+.35*drive-.071*drop;
  out.headYaw=.38*direction+.046;
  out.headPitch=-.21*rise+.26*drop+.12*brace;
  out.shoulderL=-.23-.27*curl-.27*drop-.18*lift*lead-.19*sweep*lead-.10*brace;
  out.shoulderR=.22+.21*curl+.33*drop-.20*lift*lead-.16*sweep*lead+.08*brace;
  out.elbowL=.45+.43*curl+.21*lift-.14*drop+.12*brace;
  out.elbowR=-.50-.41*curl+.14*lift+.08*drop-.14*brace;
  out.footLX=-stance-spread+center-.034*lift*lead;
  out.footRX=stance+spread+center-.058*lift*lead;
  out.footLY=trail+(lead<0?footLead:0);
  out.footRY=trail+(lead>0?footLead:0);
  out.footLRot=lead<0?-legAngle:.122+.21*lift+.13*toeLag-.10*drop;
  out.footRRot=lead>0?legAngle:-.107-.24*lift-.15*toeLag+.11*drop;
  out.kneeBend=clamp(.19+.82*curl-.23*lift+.11*drop);
  const flutter=Math.sin(time*7.5)*(1-rise)*.035;
  out.hairLag=position(.18*direction*lift-.13*lead*drop+flutter,.23);
  out.harnessSwing=position(-.22*direction*lift+.17*lead*drop-flutter*.8,.26);
  const driftRight=ease(speed/6),driftLeft=ease(-speed/6);
  out.scarfRoot=position(.19*rise+.17*push-.48*drop-.16*driftRight+.12*driftLeft,.55);
  out.scarfMid=position(.16*rise+.20*sweep-.30*drop-.09*driftRight+flutter,.52);
  out.scarfTip=position(.13*rise+.30*toeLag-.21*drop+.079*apex+Math.sin(time*10-1.2)*(.04+.04*drop),.62);
  out.scarfYaw=position(.07*rise+.18*driftLeft+.09*brace+.038*Math.sin(time*7.1),.42);
}

export function createNaraMotion(){
  const displayed=makePose(),target=makePose(),sampled=makePose();
  let primed=false,wasGrounded=false,lastClock:number|undefined;
  let phase=0,sinceLift=Infinity,sinceLand=Infinity,lastVy=0,approachSpeed=0,approachWay=0,landPower=0,landWay=0;
  function reset(){
    primed=false;wasGrounded=false;lastClock=undefined;
    phase=0;sinceLift=Infinity;sinceLand=Infinity;lastVy=0;approachSpeed=0;approachWay=0;landPower=0;landWay=0;
  }
  function step(p:NaraMotionPose,o:NaraMotionOptions,dt:number):Readonly<NaraRigPose>{
    const hasClock=typeof o.clock==='number'&&Number.isFinite(o.clock);
    const clock=hasClock?Math.max(0,o.clock!):undefined;
    if(o.replay){
      const force=ease((Math.max(0,valid(p.impact))-1.5)/15);
      writeTarget(sampled,p,o,clock??0,Infinity,Infinity,force,0,true);
      return sampled;
    }

    if(clock!==undefined&&lastClock!==undefined&&clock<lastClock)reset();
    const elapsed=clamp(clock!==undefined&&lastClock!==undefined?clock-lastClock:valid(dt),0,.12);
    if(clock!==undefined)lastClock=clock;
    else lastClock=undefined;
    phase=clock??phase+elapsed;
    sinceLift+=elapsed;
    sinceLand+=elapsed;
    if(primed&&wasGrounded&&!p.grounded){
      approachSpeed=0;
      approachWay=0;
      if(p.vy>2.0){sinceLift=0;sinceLand=Infinity;}
    }
    if(!p.grounded){
      approachSpeed=Math.max(approachSpeed*Math.exp(-5.6*elapsed),valid(p.impact),-valid(p.vy));
      if(Math.abs(p.vx)>.28)approachWay=position(valid(p.vx)/4.8,1);
    }
    if(primed&&!wasGrounded&&p.grounded){
      sinceLand=0;
      sinceLift=Infinity;
      landPower=ease((Math.max(approachSpeed,valid(p.impact),-lastVy)-1.5)/15);
      landWay=approachWay;
      approachSpeed=0;
      approachWay=0;
    }
    if(!p.grounded&&p.vy<=2.0)sinceLift=Infinity;
    writeTarget(target,p,o,phase,sinceLift,sinceLand,landPower,landWay,false);
    if(!primed||o.reduce){
      for(const k of keys)displayed[k]=target[k];
    }else{
      const easeBody=1-Math.exp(-19*elapsed);
      const easeShift=1-Math.exp(-32*elapsed);
      const easeSole=p.grounded?1-Math.exp(-55*elapsed):easeShift;
      const easeCloth=1-Math.exp(-11*elapsed);
      for(const k of keys){
        const amount=k==='scarfTip'?easeCloth:k==='scarfRoot'?easeShift:bootFields.has(k)?easeSole:fastFields.has(k)?easeShift:easeBody;
        displayed[k]+=(target[k]-displayed[k])*amount;
      }
    }
    primed=true;
    wasGrounded=p.grounded;
    lastVy=valid(p.vy);
    return displayed;
  }
  return {step,reset};
}

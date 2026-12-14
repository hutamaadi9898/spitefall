export type NaraMotionPose = {
  x:number;y:number;vx:number;vy:number;rot:number;grounded:boolean;safe:boolean;impact:number;surface:string;
};
export type NaraMotionOptions = {charge:number;aim:number;reduce:boolean;replay?:boolean;clock?:number};
export type NaraRigPose = {
  pelvisY:number;lean:number;torsoTilt:number;headTilt:number;headYaw:number;headPitch:number;
  shoulderL:number;shoulderR:number;elbowL:number;elbowR:number;
  footLX:number;footRX:number;footLY:number;footRY:number;footLRot:number;footRRot:number;
  kneeBend:number;hairLag:number;harnessSwing:number;blink:number;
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
  kneeBend:0,hairLag:0,harnessSwing:0,blink:0
});
const keys=Object.keys(makePose()) as (keyof NaraRigPose)[];
const fastFields=new Set<keyof NaraRigPose>(['footLY','footRY','pelvisY','kneeBend']);
const bootFields=new Set<keyof NaraRigPose>(['footLY','footRY']);
const position=(x:number,limit:number)=>clamp(x,-limit,limit);

function writeTarget(out:NaraRigPose,p:NaraMotionPose,o:NaraMotionOptions,time:number,
                     sinceLift:number,sinceLand:number,impact:number,scrub:boolean) {
  const speed=valid(p.vx),vertical=valid(p.vy),aim=clamp(valid(o.aim),-1.25,1.25);
  const direction=position(p.grounded&&!scrub?Math.sin(aim)*1.4:speed/6,.98);
  const lead=direction<-.06?-1:1;
  const charge=p.grounded?ease((valid(o.charge)-.08)/.92):0;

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
    return;
  }

  const breath=Math.sin(time*1.82+.34);
  const sway=Math.sin(time*1.14-.58);
  const blinkClock=(time+(scrub?1.03:1.73))%4.67;
  out.blink=blinkClock<.14?Math.sin(Math.PI*blinkClock/.14)**2:0;

  if(p.grounded){
    const impactPose=scrub?impact*.68:impact*pulse(sinceLand,.072,.30);
    const settleLift=scrub?0:impact*.040*pulse(sinceLand-.112,.105,.338);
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
    out.pelvisY=-.018+breathe-.239*charge-.248*impactPose+settleLift+.028*stride*Math.abs(gait);
    out.lean=-drive+.036*sway*(1-charge)*(1-impactPose);
    out.torsoTilt=-.06*direction*charge-.08*lead*impactPose+.022*breath*(1-charge);
    out.headTilt=.054*direction*charge+.036*sway-.081*impactPose;
    out.headYaw=.35*direction+.075*(1-charge);
    out.headPitch=-.15*charge+.22*impactPose+.025*breath;
    out.shoulderL=-.17-leftArm-.11*direction*charge-.26*stride*gait;
    out.shoulderR=.19+rightArm-.09*direction*charge-.26*stride*gait;
    out.elbowL=.29+.57*charge+.43*impactPose+.06*breath;
    out.elbowR=-.42-.43*charge-.51*impactPose+.06*sway;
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
    return;
  }

  const lift=scrub?ease((vertical-9.8)/6.5):1-ease(sinceLift/.205);
  const rise=ease(vertical/10.5);
  const drop=ease((-vertical-1.8)/11.2);
  const curl=clamp(.20+.54*(1-rise)-.20*drop);
  const footLead=.125+.105*curl+.07*lift;
  const legAngle=.13+.17*curl-.08*drop;
  const spread=.024+.069*drop;
  const center=.053*direction*(1-.5*lift);
  const trail=sole+.27*curl-.055*lift-.042*drop;
  const drive=direction*(.101+.145*lift-.034*drop);
  out.pelvisY=.014+.084*lift+.059*curl-.028*drop;
  out.lean=-drive+.038*lead*drop;
  out.torsoTilt=-.085*lead*lift-.081*direction+.064*lead*drop;
  out.headTilt=.031*direction+.35*drive-.071*drop;
  out.headYaw=.38*direction+.046;
  out.headPitch=-.21*rise+.33*drop;
  out.shoulderL=-.23-.27*curl-.27*drop-.18*lift*lead;
  out.shoulderR=.22+.21*curl+.33*drop-.20*lift*lead;
  out.elbowL=.45+.43*curl+.21*lift-.14*drop;
  out.elbowR=-.50-.41*curl+.14*lift+.08*drop;
  out.footLX=-stance-spread+center-.034*lift*lead;
  out.footRX=stance+spread+center-.058*lift*lead;
  out.footLY=trail+(lead<0?footLead:0);
  out.footRY=trail+(lead>0?footLead:0);
  out.footLRot=lead<0?-legAngle:.122+.21*lift-.10*drop;
  out.footRRot=lead>0?legAngle:-.107-.24*lift+.11*drop;
  out.kneeBend=clamp(.19+.82*curl-.23*lift+.11*drop);
  const flutter=Math.sin(time*7.5)*(1-rise)*.035;
  out.hairLag=position(.18*direction*lift-.13*lead*drop+flutter,.23);
  out.harnessSwing=position(-.22*direction*lift+.17*lead*drop-flutter*.8,.26);
}

export function createNaraMotion(){
  const displayed=makePose(),target=makePose(),sampled=makePose();
  let primed=false,wasGrounded=false,lastClock:number|undefined;
  let phase=0,sinceLift=Infinity,sinceLand=Infinity,lastVy=0,approachSpeed=0,landPower=0;
  function reset(){
    primed=false;wasGrounded=false;lastClock=undefined;
    phase=0;sinceLift=Infinity;sinceLand=Infinity;lastVy=0;approachSpeed=0;landPower=0;
  }
  function step(p:NaraMotionPose,o:NaraMotionOptions,dt:number):Readonly<NaraRigPose>{
    const hasClock=typeof o.clock==='number'&&Number.isFinite(o.clock);
    const clock=hasClock?Math.max(0,o.clock!):undefined;
    if(o.replay){
      const force=ease((Math.max(0,valid(p.impact))-1.5)/15);
      writeTarget(sampled,p,o,clock??0,Infinity,Infinity,force,true);
      return sampled;
    }

    if(clock!==undefined&&lastClock!==undefined&&clock<lastClock)reset();
    const elapsed=clamp(clock!==undefined&&lastClock!==undefined?clock-lastClock:valid(dt),0,.12);
    if(clock!==undefined)lastClock=clock;
    else lastClock=undefined;
    phase=clock??phase+elapsed;
    sinceLift+=elapsed;
    sinceLand+=elapsed;
    if(primed&&wasGrounded&&!p.grounded&&p.vy>2.0){
      sinceLift=0;
      sinceLand=Infinity;
      approachSpeed=0;
    }
    if(!p.grounded)approachSpeed=Math.max(approachSpeed*Math.exp(-5.6*elapsed),valid(p.impact),-valid(p.vy));
    if(primed&&!wasGrounded&&p.grounded){
      sinceLand=0;
      sinceLift=Infinity;
      landPower=ease((Math.max(approachSpeed,valid(p.impact),-lastVy)-1.5)/15);
      approachSpeed=0;
    }
    if(!p.grounded&&p.vy<=2.0)sinceLift=Infinity;
    writeTarget(target,p,o,phase,sinceLift,sinceLand,landPower,false);
    if(!primed||o.reduce){
      for(const k of keys)displayed[k]=target[k];
    }else{
      const easeBody=1-Math.exp(-19*elapsed);
      const easeShift=1-Math.exp(-32*elapsed);
      const easeSole=p.grounded?1-Math.exp(-55*elapsed):easeShift;
      for(const k of keys){
        const amount=bootFields.has(k)?easeSole:fastFields.has(k)?easeShift:easeBody;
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

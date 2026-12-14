import {describe,expect,it} from 'vitest';
import {createNaraMotion,type NaraMotionOptions,type NaraMotionPose,type NaraRigPose} from '../src/nara-motion';

const camp:NaraMotionPose={x:0,y:0,vx:0,vy:0,rot:0,grounded:true,safe:true,impact:0,surface:'concrete'};
const controls:NaraMotionOptions={charge:0,aim:.22,reduce:false};
const tick=1/120;
const copy=(src:Readonly<NaraRigPose>)=>({...src});
const run=(motion:ReturnType<typeof createNaraMotion>,p:NaraMotionPose,o:NaraMotionOptions,count:number)=>{
  let frame=motion.step(p,o,tick);
  for(let i=1;i<count;i++)frame=motion.step(p,o,tick);
  return copy(frame);
};

describe('Nara visual rig motion',()=>{
  it('shifts weight at rest while both soles stay planted',()=>{
    const motion=createNaraMotion();
    const first=copy(motion.step(camp,controls,tick));
    const breath=Array.from({length:840},()=>copy(motion.step(camp,controls,tick)));
    const last=breath.at(-1)!;
    expect(first.footLY).toBeCloseTo(-.45,9);
    expect(last.footRY).toBeCloseTo(-.45,9);
    expect(first.footLX).toBeLessThan(0);
    expect(first.footRX).toBeGreaterThan(0);
    expect(Math.max(...breath.map(p=>p.pelvisY))-Math.min(...breath.map(p=>p.pelvisY))).toBeGreaterThan(.019);
    expect(last.shoulderL+last.shoulderR).not.toBeCloseTo(0,2);
  });

  it('shows full charge with planted soles, weight on bent knees, and aim-side lean',()=>{
    const motion=createNaraMotion();
    const initial=copy(motion.step(camp,controls,tick));
    const charged=run(motion,camp,{...controls,aim:.65,charge:1},68);
    expect(charged.pelvisY).toBeLessThan(initial.pelvisY-.20);
    expect(charged.lean).toBeLessThan(-.08);
    expect(charged.kneeBend).toBeGreaterThan(.65);
    expect(charged.footLX).toBeLessThan(-.31);
    expect(charged.footLY).toBeCloseTo(-.45,9);
    expect(charged.footRY).toBeCloseTo(-.45,9);
    expect(charged.headYaw).toBeGreaterThan(initial.headYaw);
  });

  it('extends out of anticipation and leaves the trailing sole behind on takeoff',()=>{
    const motion=createNaraMotion();
    const charged=run(motion,camp,{...controls,aim:.65,charge:1},60);
    const release=run(motion,{...camp,grounded:false,safe:false,vx:5.1,vy:16},controls,13);
    expect(release.pelvisY).toBeGreaterThan(charged.pelvisY+.30);
    expect(release.footRY-release.footLY).toBeGreaterThan(.16);
    expect(release.footLRot-release.footRRot).toBeGreaterThan(.06);
  });

  it('supports relaxed extension, stronger asymmetrical tuck, and braced descent',()=>{
    const motion=createNaraMotion();
    const opts={...controls,replay:true,clock:2.1};
    const flying={...camp,grounded:false,safe:false,vx:5,vy:15};
    const rising=copy(motion.step(flying,opts,tick));
    const apex=copy(motion.step({...flying,vy:0},opts,tick));
    const descent=copy(motion.step({...flying,vy:-14},opts,tick));
    expect(apex.footRY-rising.footRY).toBeGreaterThan(.17);
    expect(apex.footRY-apex.footLY).toBeGreaterThan(.18);
    expect(descent.shoulderR).toBeGreaterThan(rising.shoulderR+.16);
    expect(descent.headPitch).toBeGreaterThan(rising.headPitch+.35);
  });

  it('absorbs a harder landing more than a gentle one, then recovers on the ground',()=>{
    const rig=(fall:number)=>{
      const m=createNaraMotion();
      run(m,{...camp,grounded:false,safe:false,vy:-fall,vx:3},controls,30);
      const solid={...camp,impact:fall};
      const absorb=run(m,solid,controls,13);
      const recovered=run(m,camp,controls,70);
      return {absorb,recovered};
    };
    const heavy=rig(16),light=rig(5);
    expect(heavy.absorb.pelvisY).toBeLessThan(light.absorb.pelvisY-.11);
    expect(heavy.absorb.pelvisY).toBeLessThan(-.17);
    expect(heavy.recovered.pelvisY).toBeGreaterThan(-.052);
    expect(heavy.recovered.footRY).toBeCloseTo(-.45,5);
    expect(heavy.recovered.footLY).toBeCloseTo(-.45,5);
  });

  it('retains the landing cue when a real collision has already bounced before grounded is sampled',()=>{
    const m=createNaraMotion();
    for(const vy of [-10.16,-10.55,1.11,.71]){
      m.step({...camp,grounded:false,safe:false,vy},controls,1/60);
    }
    m.step({...camp,vy:.31},controls,1/60);
    const solid=run(m,camp,controls,14);
    expect(solid.pelvisY).toBeLessThan(-.086);
    expect(solid.footLY).toBeCloseTo(-.45,2);
    expect(solid.footRY).toBeCloseTo(-.45,2);
  });

  it('clears the incoming bias before a later purely vertical drop',()=>{
    const m=createNaraMotion();
    const fall={...camp,grounded:false,safe:false,vy:-15};
    run(m,{...fall,vx:-4.8},controls,11);
    const angled=run(m,{...camp,impact:16},controls,13);
    expect(angled.torsoTilt).toBeGreaterThan(.07);
    run(m,camp,controls,55);
    run(m,fall,controls,11);
    const vertical=run(m,{...camp,impact:16},controls,13);
    expect(Math.abs(vertical.torsoTilt)).toBeLessThan(.035);
    expect(vertical.pelvisY).toBeLessThan(-.17);
  });

  it('uses visible staggered support on fast grounded translation, but not a run on ice',()=>{
    const track=(surface:string)=>{
      const m=createNaraMotion();
      let greatest=0;
      for(let i=0;i<120;i++){
        const {footLY,footRY}=m.step({...camp,vx:4.5,safe:false,surface},controls,tick);
        greatest=Math.max(greatest,Math.abs(footLY-footRY));
      }
      return greatest;
    };
    expect(track('steel')).toBeGreaterThan(.074);
    expect(track('ice')).toBeLessThan(.025);
  });

  it('leans inward and scans down at the actual support edge without levitating the soles',()=>{
    const sample=(supportEdge:number)=>run(createNaraMotion(),camp,{...controls,supportEdge},70);
    const center=sample(0),left=sample(-.92),right=sample(.92);
    expect(right.lean-center.lean).toBeGreaterThan(.14);
    expect(left.lean-center.lean).toBeLessThan(-.14);
    expect(right.headPitch-center.headPitch).toBeGreaterThan(.16);
    expect(right.shoulderR-left.shoulderL).toBeGreaterThan(.72);
    expect(right.footLY).toBeCloseTo(-.45,9);
    expect(left.footRY).toBeCloseTo(-.45,9);
  });

  it('carries the scarf from a downwash kick into a fall lift, with distinct root/mid/tip angles',()=>{
    const m=createNaraMotion();
    const airborne={...camp,grounded:false,safe:false,vx:5.1,vy:16};
    run(m,camp,{...controls,charge:1,aim:.5},57);
    const early=run(m,airborne,controls,7);
    const late=run(m,airborne,controls,11);
    const crest=run(m,{...airborne,vy:.3},controls,24);
    const falling=run(m,{...airborne,vy:-15},controls,40);
    expect(late.scarfTip).toBeGreaterThan(early.scarfTip+.12);
    expect(falling.scarfRoot).toBeLessThan(crest.scarfRoot-.27);
    expect(falling.scarfRoot).toBeLessThan(falling.scarfMid-.18);
    expect(falling.scarfTip).toBeGreaterThan(falling.scarfMid+.06);
  });

  it('samples replay deterministically after rewind, forward scrub, or different live poses',()=>{
    const pose={...camp,y:11.4,grounded:false,safe:false,vy:-9,vx:-4.1};
    const o={...controls,clock:3.675,replay:true};
    const a=createNaraMotion();
    run(a,camp,{...controls,aim:-1,charge:1},72);
    const expected=copy(a.step(pose,o,tick));
    a.step({...pose,vy:15},{...o,clock:1.6},.083);
    a.step({...camp,impact:20},{...o,clock:7.1},.001);
    expect(a.step(pose,o,.05)).toEqual(expected);
    expect(createNaraMotion().step(pose,o,.08)).toEqual(expected);
  });

  it('never reads live aim for replay, including stationary and reduced-motion frames',()=>{
    const motion=createNaraMotion();
    for(const reduce of [false,true]){
      for(const recorded of [camp,{...camp,vx:-3.4},{...camp,grounded:false,vy:-12,vx:4}]){
        const replay={...controls,reduce,replay:true,clock:2.2,charge:.62};
        const expected=copy(motion.step(recorded,{...replay,aim:.98,supportEdge:.97},tick));
        motion.step(camp,{...controls,aim:-.91},tick);
        expect(motion.step(recorded,{...replay,aim:-.98,supportEdge:-.97},.07)).toEqual(expected);
      }
    }
  });

  it('honors reduced motion, retains the charge cue, and clears live state on restart',()=>{
    const reduced={...controls,reduce:true};
    const a=createNaraMotion();
    run(a,{...camp,grounded:false,vy:12,vx:5},controls,42);
    const before=copy(a.step(camp,{...reduced,clock:4},tick));
    const after=copy(a.step(camp,{...reduced,clock:6.65},.08));
    expect(after).toEqual(before);
    expect(after.hairLag).toBe(0);
    expect(after.harnessSwing).toBe(0);
    expect(after.blink).toBe(0);
    expect([after.scarfRoot,after.scarfMid,after.scarfTip,after.scarfYaw]).toEqual([0,0,0,0]);
    expect(a.step(camp,{...reduced,charge:1},tick).pelvisY).toBeLessThan(before.pelvisY-.06);
    a.reset();
    expect(a.step(camp,controls,tick)).toEqual(createNaraMotion().step(camp,controls,tick));
  });

  it('does not alter gameplay inputs and keeps all posing channels finite and bounded',()=>{
    const motion=createNaraMotion();
    const p=Object.freeze({...camp,grounded:false,y:125,vx:100,vy:-70,impact:52});
    const o=Object.freeze({...controls,aim:99,charge:2});
    for(const dt of [tick,0,-1,Infinity,NaN,.05]){
      const visual=motion.step(p,o,dt);
      expect(Object.values(visual).every(v=>Number.isFinite(v)&&Math.abs(v)<2)).toBe(true);
    }
    expect(p.y).toBe(125);
    expect(p.vy).toBe(-70);
    expect(o.charge).toBe(2);
  });
});

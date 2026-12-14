export function createFoley(){
  let context:AudioContext|undefined, master:GainNode|undefined, wind:OscillatorNode|undefined, windLevel:GainNode|undefined;
  let muted=false;
  let lastImpact=-10;
  function unlock(){
    if(muted||!window.AudioContext)return;
    if(!context){
      context=new AudioContext();
      master=context.createGain();
      master.gain.value=.42;
      master.connect(context.destination);
      wind=context.createOscillator();
      wind.type='triangle';
      wind.frequency.value=53;
      windLevel=context.createGain();
      windLevel.gain.value=0;
      wind.connect(windLevel).connect(master);
      wind.start();
    }
    if(context.state==='suspended')void context.resume().catch(()=>{});
  }
  function tone(freq:number,volume:number,span:number,delay:number=0,type:OscillatorType='sine',end=freq){
    if(muted||!context||!master||context.state!=='running')return;
    const t=context.currentTime+delay;
    const o=context.createOscillator(), gain=context.createGain();
    o.type=type; o.frequency.setValueAtTime(freq,t); o.frequency.exponentialRampToValueAtTime(end,t+span);
    gain.gain.setValueAtTime(.001,t);
    gain.gain.exponentialRampToValueAtTime(Math.max(volume,.002),t+.007);
    gain.gain.exponentialRampToValueAtTime(.001,t+span);
    o.connect(gain).connect(master);
    o.start(t);o.stop(t+span+.01);
    o.onended=()=>{o.disconnect();gain.disconnect()};
  }
  return {
    unlock,
    setMuted(value:boolean){muted=value;if(master&&context)master.gain.setTargetAtTime(value?0:.42,context.currentTime,.035)},
    launch(ratio:number){tone(110+150*ratio,.22,.23,0,'triangle',55);tone(454,.054,.11,.02,'sine',211);tone(82,.033,.075,0,'square',45)},
    impact(speed:number,surface:string){
      if(!context||speed<2.2||context.currentTime-lastImpact<.075)return;
      lastImpact=context.currentTime;
      const amp=Math.min(.34,speed*.014);
      const f=surface==='glass'?715:surface==='steel'?330:170;
      tone(f,amp,.22,0,'triangle',f*.74);tone(f*2.13,amp*.32,surface==='glass'?.31:.15);
      tone(63,amp*.55,.13,0,'sine',38);
    },
    bank(){tone(158,.22,.5);tone(236,.15,.56,.06);tone(316,.12,.72,.13)},
    altar(){tone(252,.09,.24);tone(379,.10,.28,.05)},
    update(vy:number,charge:number,paused:boolean){
      if(!context||!wind||!windLevel)return;
      const t=context.currentTime;
      const air=paused?0:Math.min(.105,Math.max(0,(-vy-7)*.008));
      windLevel.gain.setTargetAtTime(air+(paused?0:charge*.008),t,.07);
      wind.frequency.setTargetAtTime(48+Math.abs(vy)*2+charge*67,t,.09);
    }
  };
}

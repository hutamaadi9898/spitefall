const names:Record<string,string>={
 crosswind_gusts:'Crosswind Gusts',flash_frost:'Flash Frost',low_g_surge:'Low-G Surge',quake_pulses:'Quake Pulses',
 updraft_vents:'Updraft Vents',shatter_resonance:'Shatter Resonance'
};
type Climate={label:string,warning:boolean,active:boolean,gravity:number,grip:number,glass:number,dx:number,dy:number};
type WeatherPose={x:number,y:number,grounded:boolean};
export function climate(id:string,t:number,p:WeatherPose):Climate{
  const c={label:names[id]??'',warning:false,active:false,gravity:1,grip:1,glass:1,dx:0,dy:0};
  const stage=(period:number,l:number,n:number)=>{const s=t%period;c.warning=s>=l-2&&s<l;c.active=s>=l&&s<l+n;return c.active};
  switch(id){
    case 'crosswind_gusts':if(stage(14,6,4))c.dx=(Math.floor(t/14)%2===0?1:-1)*2.35;break;
    case 'flash_frost':if(stage(18,12,6))c.grip=.16;break;
    case 'low_g_surge':if(stage(28,12,10))c.gravity=.75;break;
    case 'quake_pulses':if(stage(19,10,1.5)&&p.grounded)c.dx=Math.sin(t*23)*2.5;break;
    case 'updraft_vents':if(stage(13,4,5)&&Math.abs(p.x)>7.5&&!p.grounded)c.dy=7;break;
    case 'shatter_resonance':if(stage(16,2,10))c.glass=.65;break;
  }
  return c;
}
export const gatePosition=(gate:{id:string,y:number,name:string},time:number)=>{
  const x=Math.sin(time*(gate.id==='bellfry_apex'?2.6:1.63))* (gate.id==='bellfry_apex'?4.5:6.7);
  const y=gate.y+(gate.id==='swinging_crucible'?Math.abs(Math.sin(time*1.63)):0);
  return {x,y,name:gate.name};
};

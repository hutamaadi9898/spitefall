type InputMethod='pointer'|'keyboard'|'touch';
type Support='camp'|'ledge'|'air';

export function createLaunchGuide(hud:HTMLElement,card:HTMLElement){
  let complete=false;
  let leftCamp=false;
  let actualInput=false;
  const coarse=matchMedia('(pointer: coarse)');
  const choose=(method:InputMethod)=>{
    if(hud.dataset.input!==method)hud.dataset.input=method;
  };
  const defaultInput=()=>choose(coarse.matches?'touch':'pointer');
  defaultInput();
  coarse.addEventListener('change',()=>{if(!actualInput)defaultInput()});
  return {
    input(method:InputMethod){actualInput=true;choose(method)},
    launched(onCamp:boolean){
      if(!complete&&onCamp)leftCamp=true;
      card.hidden=true;
    },
    update(support:Support,ready:boolean,settled:boolean){
      if(support==='ledge'&&settled)complete=true;
      const hidden=complete||support!=='camp'||!ready||(leftCamp&&!settled);
      if(card.hidden!==hidden)card.hidden=hidden;
    },
    reset(){complete=false;leftCamp=false}
  };
}

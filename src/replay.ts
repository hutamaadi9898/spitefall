export type Pose={x:number,y:number,vx:number,vy:number,rot:number,grounded:boolean,safe:boolean,impact:number,surface:string};
const S=8,N=600;
export class FallRecorder{
  private data=new Float32Array(N*S);
  private cursor=0;
  private count=0;
  clear(){this.cursor=0;this.count=0}
  push(p:Pose,charge:number){
    const i=this.cursor*S;
    this.data[i]=p.x;this.data[i+1]=p.y;this.data[i+2]=p.vx;this.data[i+3]=p.vy;
    this.data[i+4]=p.rot;this.data[i+5]=Number(p.grounded);this.data[i+6]=p.impact;this.data[i+7]=charge;
    this.cursor=(this.cursor+1)%N;this.count=Math.min(N,this.count+1);
  }
  snapshot(){
    const out=new Float32Array(this.count*S);
    const start=(this.cursor-this.count+N)%N;
    for(let n=0;n<this.count;n++){const k=((n+start)%N)*S;out.set(this.data.subarray(k,k+S),n*S)}
    return new FallClip(out);
  }
}
export class FallClip{
  constructor(private data:Float32Array){}
  get length(){return this.data.length/S}
  sample(index:number):Pose&{charge:number}{
    if(!this.length)throw new RangeError('Empty fall recording');
    const i=Math.max(0,Math.min(index|0,this.length-1))*S;
    return {x:this.data[i],y:this.data[i+1],vx:this.data[i+2],vy:this.data[i+3],rot:this.data[i+4],
      grounded:!!this.data[i+5],safe:false,impact:this.data[i+6],surface:'concrete',charge:this.data[i+7]};
  }
}
export function downloadBlob(blob:Blob,name:string){
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=name;a.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function capture(canvas:HTMLCanvasElement,onSaved:(blob:Blob)=>void){
  if(typeof MediaRecorder==='undefined'||!canvas.captureStream)return null;
  const mime=['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(v=>MediaRecorder.isTypeSupported(v));
  if(!mime)return null;
  const stream=canvas.captureStream(30);
  try{
    const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2200000});
    const chunks:Blob[]=[];
    const clean=()=>stream.getTracks().forEach(t=>t.stop());
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onstop=()=>{clean();if(chunks.length)onSaved(new Blob(chunks,{type:'video/webm'}))};
    recorder.onerror=clean;
    recorder.start();
    return recorder;
  }catch{stream.getTracks().forEach(t=>t.stop());return null}
}

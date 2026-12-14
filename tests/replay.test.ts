import {expect,test} from 'vitest';
import {FallRecorder} from '../src/replay';
function pose(y:number){return {x:2,y,vx:0,vy:-20,rot:1,grounded:false,safe:false,impact:12,surface:'steel'}}
test('last ten seconds are ordered and remain stable while simulation records',()=>{
  const r=new FallRecorder();
  for(let i=0;i<720;i++)r.push(pose(i),.5);
  const clip=r.snapshot();
  expect(clip.length).toBe(600);
  expect(clip.sample(0)).toMatchObject({y:120,impact:12,charge:.5});
  expect(clip.sample(599).y).toBe(719);
  r.clear();r.push(pose(8),0);
  expect(r.snapshot().sample(0).y).toBe(8);
  expect(clip.sample(0).y).toBe(120);
});

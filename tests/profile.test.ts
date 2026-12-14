import {describe,expect,test} from 'vitest';
import {bestFor,customRun,dailyRun,readPrefs,records,savePrefs,selectedRun,updateBest} from '../src/profile';

function fake(){
  const map=new Map<string,string>();
  return {get length(){return map.size},key(i:number){return Array.from(map.keys())[i]??null},
    getItem(k:string){return map.get(k)??null},setItem(k:string,v:string){map.set(k,v)}};
}
describe('Spitefall local pilot profile',()=>{
  test('UTC rollover is stable and a valid shared seed overrides today',()=>{
    const before=new Date('2026-12-14T23:59:59Z');
    expect(dailyRun(before).value).toBe('2026-12-14');
    expect(dailyRun(new Date(+before+1000)).value).toBe('2026-12-15');
    expect(selectedRun('?seed=Workshop_06',before)).toEqual({value:'Workshop_06',kind:'custom'});
    expect(selectedRun('?seed=%3Cscript%3E',before)).toEqual(dailyRun(before));
    expect(customRun('  a-7  ')).toEqual({value:'a-7',kind:'custom'});
    expect(customRun('x'.repeat(41))).toBeNull();
  });
  test('prior seed records survive new runs, corrupt entries and lower peaks',()=>{
    const s=fake();
    updateBest('2026-12-14',90.5,s);
    updateBest('2026-12-14',31,s);
    updateBest('Workshop_06',500.1,s);
    s.setItem('spitefall:best:bad-json','broken');
    s.setItem('spitefall:best:bad-num','"10000"');
    expect(bestFor('2026-12-14',s)).toBe(90.5);
    expect(records(s)).toMatchObject([{seed:'Workshop_06',isDaily:false},{seed:'2026-12-14',isDaily:true}]);
  });
  test('settings persist independently from the active run and are type safe',()=>{
    const s=fake();
    s.setItem('spitefall:settings','{"mute":true,"reduce":"true","quality":"oops","forward":false}');
    expect(readPrefs(s)).toEqual({mute:true,reduce:false,forward:false,quality:'balanced'});
    savePrefs({mute:false,reduce:true,forward:true,quality:'low'},s);
    expect(readPrefs(s)).toEqual({mute:false,reduce:true,forward:true,quality:'low'});
  });
});

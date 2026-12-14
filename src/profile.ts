export type RunSeed = { value:string; kind:'daily'|'custom' };
export type ProfilePrefs = { reduce:boolean; mute:boolean; forward:boolean; quality:'low'|'balanced'|'native' };
type ProfileStore = Pick<Storage,'getItem'|'setItem'|'key'|'length'>;
const pattern = /^[a-zA-Z0-9_-]{1,40}$/;
const prefix = 'spitefall:best:';
const settingsKey = 'spitefall:settings';
const fallback:ProfilePrefs = {reduce:false,mute:false,forward:false,quality:'balanced'};

function local():ProfileStore|undefined {try{return globalThis.localStorage}catch{return undefined}}
function get(store:ProfileStore|undefined,key:string):unknown {
  try{const value=store?.getItem(key);return value==null?undefined:JSON.parse(value)}catch{return undefined}
}
function put(store:ProfileStore|undefined,key:string,value:unknown) {
  try{store?.setItem(key,JSON.stringify(value))}catch{}
}
export function dailyRun(now=new Date()):RunSeed {
  return {kind:'daily',value:now.toISOString().slice(0,10)};
}
export function customRun(input:string):RunSeed|null {
  const value=input.trim();
  return pattern.test(value)?{kind:'custom',value}:null;
}
export function selectedRun(search:string,now=new Date()):RunSeed {
  const value=new URLSearchParams(search).get('seed');
  return (value&&customRun(value))||dailyRun(now);
}
export function bestFor(seed:string,store=local()) {
  const value=get(store,prefix+seed);
  return typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(1000,value)):0;
}
export function updateBest(seed:string,peak:number,store=local()) {
  const prior=bestFor(seed,store);
  if(pattern.test(seed)&&Number.isFinite(peak)&&peak>prior)put(store,prefix+seed,Math.min(1000,peak));
}
export function records(store=local(),max=12) {
  const seen=new Set<string>();
  const rows:{seed:string;peak:number;isDaily:boolean}[]=[];
  try{
    for(let i=0;i<Math.min(2000,store?.length??0);i++){
      const key=store?.key(i);
      if(!key?.startsWith(prefix))continue;
      const seed=key.slice(prefix.length);
      if(!pattern.test(seed)||seen.has(seed))continue;
      const peak=bestFor(seed,store);
      if(peak>0){seen.add(seed);rows.push({seed,peak,isDaily:/^\d{4}-\d{2}-\d{2}$/.test(seed)})}
    }
  }catch{}
  return rows.sort((a,b)=>Math.floor(b.peak)-Math.floor(a.peak)||b.seed.localeCompare(a.seed)).slice(0,max);
}
export function readPrefs(store=local()):ProfilePrefs {
  const value=get(store,settingsKey);
  if(!value||typeof value!=='object')return {...fallback};
  const v=value as Partial<ProfilePrefs>;
  return {reduce:v.reduce===true,mute:v.mute===true,forward:v.forward===true,
    quality:v.quality==='low'||v.quality==='native'?v.quality:'balanced'};
}
export const savePrefs=(prefs:ProfilePrefs,store=local())=>put(store,settingsKey,prefs);

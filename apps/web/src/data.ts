export type Packet<T> = { value:T|null; fetched_at:string|null; cached:boolean; stale:boolean };
export type Space = { source:string; kp:Packet<Record<string,unknown>>; plasma:Packet<Record<string,unknown>>; mag:Packet<Record<string,unknown>> };
export type Weather = Packet<{ current:Record<string,unknown>; hourly:Record<string,unknown[]> }> & {source:string};
export type Update = Packet<{tag_name:string;name:string;published_at:string;html_url:string}> & {source:string};
export type PlaceResult = { id:number;name:string;latitude:number;longitude:number;elevation?:number;country?:string;admin1?:string };
export async function query<T>(url:string, signal?:AbortSignal):Promise<T> {
  const res=await fetch(url,{signal,headers:{Accept:'application/json'}});
  if(!res.ok) throw new Error('Datenquelle nicht erreichbar ('+res.status+')');
  return res.json() as Promise<T>;
}
export function number(value:unknown):number|null { if(typeof value!=='number'&&typeof value!=='string')return null; if(typeof value==='string'&&!value.trim())return null; const n=Number(value); return Number.isFinite(n)?n:null; }
export function isFresh(packet:Packet<unknown>|null|undefined, minutes:number, observed?:unknown):boolean {
  if(!packet||packet.stale||!packet.value||!packet.fetched_at)return false;
  const age=Date.now()-Date.parse(packet.fetched_at);
  if(!Number.isFinite(age)||age< -60000||age>minutes*60000)return false;
  if(typeof observed==='string') { const date=observed.trim().replace(' ','T'); const utc=/Z$|[+-]\d\d:\d\d$/.test(date)?date:date+'Z'; const obsAge=Date.now()-Date.parse(utc); if(!Number.isFinite(obsAge)||obsAge< -300000||obsAge>minutes*60000)return false; }
  return true;
}

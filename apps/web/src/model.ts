export type Place = { id: string; name: string; lat: number; lon: number; elevation: number };
export type Equipment = { id: string; name: string; aperture: number; focal: number; eyepiece: number; sensorWidth: number; sensorHeight: number };
export type Meteor = { id: string; at: string; magnitude: string; shower: string; invalid: boolean };
export type Session = { id: string; name: string; place: Place; started: string; ended: string | null; pausedAt: string | null; pausedMs: number; events: Meteor[]; notes: string };
export type Alert = { id: string; kind: 'kp' | 'cloud'; threshold: number; enabled: boolean; fired: string | null };
export type Observation = { id: string; at: string; target: string; note: string; place: Place };
export type State = { version: 1; name: string; night: boolean; workspaces: string[]; workspace: string; places: Place[]; activePlace: string; equipment: Equipment[]; sessions: Session[]; alerts: Alert[]; observations: Observation[]; favorites: string[] };
export const uid = () => globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
export const initial: State = { version: 1, name: '', night: false, workspaces: ['Beobachtung'], workspace: 'Beobachtung', places: [], activePlace: '', equipment: [], sessions: [], alerts: [], observations: [], favorites: [] };
const key = 'astrohub.alpha.v1';
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const iso = (v: unknown): v is string => str(v) && Number.isFinite(Date.parse(v));
const nullableDate = (v: unknown) => v === null || iso(v);
const arr = (v: unknown, pred: (x: unknown) => boolean) => Array.isArray(v) && v.every(pred);
export function validPlace(v: unknown): v is Place {
  return obj(v) && str(v.id) && str(v.name) && v.name.trim().length > 0 && num(v.lat) && Math.abs(v.lat) <= 90 && num(v.lon) && Math.abs(v.lon) <= 180 && num(v.elevation) && v.elevation >= -500 && v.elevation <= 10000;
}
function validMeteor(v: unknown) { return obj(v) && str(v.id) && iso(v.at) && str(v.magnitude) && str(v.shower) && typeof v.invalid === 'boolean'; }
function validSession(v: unknown) { return obj(v) && str(v.id) && str(v.name) && validPlace(v.place) && iso(v.started) && nullableDate(v.ended) && nullableDate(v.pausedAt) && num(v.pausedMs) && v.pausedMs >= 0 && arr(v.events, validMeteor) && str(v.notes); }
function validEquipment(v: unknown) { return obj(v) && str(v.id) && str(v.name) && ['aperture','focal','eyepiece','sensorWidth','sensorHeight'].every(k => num(v[k]) && (v[k] as number) > 0); }
function validAlert(v: unknown) { return obj(v) && str(v.id) && (v.kind === 'kp' || v.kind === 'cloud') && num(v.threshold) && v.threshold >= 0 && v.threshold <= (v.kind === 'kp' ? 9 : 100) && typeof v.enabled === 'boolean' && nullableDate(v.fired); }
function validObservation(v: unknown) { return obj(v) && str(v.id) && iso(v.at) && str(v.target) && str(v.note) && validPlace(v.place); }
export function validState(v: unknown): v is State {
  return obj(v) && v.version === 1 && str(v.name) && typeof v.night === 'boolean' && arr(v.workspaces, str) && (v.workspaces as string[]).length > 0 && str(v.workspace) && (v.workspaces as string[]).includes(v.workspace) && arr(v.places, validPlace) && str(v.activePlace) && (!v.activePlace || (v.places as Place[]).some(p=>p.id===v.activePlace)) && arr(v.equipment, validEquipment) && arr(v.sessions, validSession) && arr(v.alerts, validAlert) && arr(v.observations, validObservation) && arr(v.favorites, str);
}
export function load(): State { const raw = localStorage.getItem(key); if (!raw) {
    const legacy = localStorage.getItem('astrohub.profile');
    if (!legacy) return initial;
    const old: unknown = JSON.parse(legacy);
    if (!obj(old)) throw new Error('Ungültiges bisheriges Profil');
    const names = str(old.workspace) && old.workspace.trim() ? [old.workspace] : initial.workspaces;
    const loc = obj(old.location) ? old.location : {};
    const place: Place = {id:'legacy-location',name:String(loc.place??''),lat:loc.latitude!==''&&loc.latitude!=null?Number(loc.latitude):NaN,lon:loc.longitude!==''&&loc.longitude!=null?Number(loc.longitude):NaN,elevation:0};
    return {...initial,night:localStorage.getItem('astrohub.theme')==='night',workspaces:names,workspace:names[0],places:validPlace(place)?[place]:[],activePlace:validPlace(place)?place.id:''};
  } const parsed: unknown = JSON.parse(raw); if (!validState(parsed)) throw new Error('Lokaler Datenbestand ungültig. Bitte nicht überschreiben; Sicherung prüfen.'); return parsed; }
export function persist(v: State) { localStorage.setItem(key, JSON.stringify(v)); }
export function download(name: string, content: string, type: string) { const url = URL.createObjectURL(new Blob([content], { type })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(()=>URL.revokeObjectURL(url), 1000); }
export function csvCell(v: unknown) { let text = String(v ?? ''); if (typeof v !== 'number' && !/^-?\d+(\.\d+)?$/.test(text) && /^[\s]*[=+\-@\t\r]/.test(text)) text = "'" + text; return '"' + text.replaceAll('"', '""') + '"'; }
export function sessionCsv(s: Session) {
  const header = ['session_id','session_name','site','latitude','longitude','elevation_m','session_started_utc','session_ended_utc','paused_ms','event_id','event_utc','magnitude','shower','valid'];
  const prefix = [s.id,s.name,s.place.name,s.place.lat,s.place.lon,s.place.elevation,s.started,s.ended,s.pausedMs];
  const rows = s.events.length ? s.events.map(e=>[...prefix,e.id,e.at,e.magnitude,e.shower,!e.invalid]) : [[...prefix,'','','','','']];
  return [header,...rows].map(r=>r.map(csvCell).join(',')).join('\r\n');
}
export function elapsed(s: Session, now: number) { return Math.max(0, (Date.parse(s.ended ?? s.pausedAt ?? new Date(now).toISOString()) - Date.parse(s.started) - s.pausedMs)/1000); }

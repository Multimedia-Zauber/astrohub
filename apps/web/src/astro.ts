import { Body, Observer, Equator, Horizon, SearchRiseSet, SearchAltitude, MoonPhase, Illumination, Spherical, VectorFromSphere, RotateVector, Rotation_EQJ_EQD, SphereFromVector } from 'astronomy-engine';
import type { Place, Equipment } from './model';
export type Target = { id: string; name: string; type: string; ra: number; dec: number; alt: number; az: number; mag: number | null };
const catalog: [string,string,string,number,number,number][] = [
  ['M31','Andromedagalaxie','Galaxie',10.6847,41.269,3.4], ['M42','Orionnebel','Nebel',83.822,-5.391,4], ['M45','Plejaden','Sternhaufen',56.75,24.117,1.6], ['M13','Herkuleshaufen','Sternhaufen',250.423,36.461,5.8], ['M57','Ringnebel','Nebel',283.396,33.03,8.8], ['M81','Bodes Galaxie','Galaxie',148.888,69.065,6.9], ['M82','Zigarrengalaxie','Galaxie',148.968,69.68,8.4], ['M51','Whirlpool-Galaxie','Galaxie',202.469,47.195,8.4], ['M27','Hantelnebel','Nebel',299.901,22.721,7.4], ['M44','Praesepe','Sternhaufen',130.1,19.667,3.7], ['M8','Lagunennebel','Nebel',270.925,-24.38,6], ['M104','Sombrerogalaxie','Galaxie',189.998,-11.623,8], ['Sirius','Sirius','Stern',101.287,-16.716,-1.46], ['Vega','Wega','Stern',279.235,38.784,0.03], ['Polaris','Polarstern','Stern',37.955,89.264,1.98], ['Betelgeuse','Beteigeuze','Stern',88.793,7.407,0.5], ['Albireo','Albireo','Doppelstern',292.68,27.96,3.1], ['M1','Krebsnebel','Nebel',83.633,22.014,8.4]
];
const bodies: [Body,string][] = [[Body.Sun,'Sonne'],[Body.Moon,'Mond'],[Body.Mercury,'Merkur'],[Body.Venus,'Venus'],[Body.Mars,'Mars'],[Body.Jupiter,'Jupiter'],[Body.Saturn,'Saturn'],[Body.Uranus,'Uranus'],[Body.Neptune,'Neptun']];
const observer = (p: Place) => new Observer(p.lat,p.lon,p.elevation);
export function sky(p: Place, when: Date): Target[] {
  const obs = observer(p);
  const moving: Target[] = bodies.map(([body,name])=>{
    const eq=Equator(body,when,obs,true,true); const hor=Horizon(when,obs,eq.ra,eq.dec,'normal');
    return { id:body,name,type:body===Body.Sun?'Sonne':body===Body.Moon?'Mond':'Planet',ra:eq.ra*15,dec:eq.dec,alt:hor.altitude,az:hor.azimuth,mag:Illumination(body,when).mag };
  });
  const fixed: Target[] = catalog.map(([id,name,type,ra,dec,mag])=>{
    const eq=SphereFromVector(RotateVector(Rotation_EQJ_EQD(when),VectorFromSphere(new Spherical(dec,ra,1),when)));
    const hor=Horizon(when,obs,eq.lon/15,eq.lat,'normal');
    return {id,name,type,ra:eq.lon,dec:eq.lat,alt:hor.altitude,az:hor.azimuth,mag};
  });
  return [...moving,...fixed];
}
export function conditions(p: Place, when: Date) {
  const obs=observer(p); const rows=sky(p,when);
  return { sun:rows[0], moon:rows[1], phase:MoonPhase(when), illumination:Illumination(Body.Moon,when).phase_fraction*100,
    sunset:SearchRiseSet(Body.Sun,obs,-1,when,2)?.date ?? null, sunrise:SearchRiseSet(Body.Sun,obs,1,when,2)?.date ?? null,
    darkStart:SearchAltitude(Body.Sun,obs,-1,when,2,-18)?.date ?? null, darkEnd:SearchAltitude(Body.Sun,obs,1,when,2,-18)?.date ?? null };
}
export function optics(e: Equipment) { const fov=(size: number)=>2*Math.atan(size/(2*e.focal))*180/Math.PI; return { magnification:e.focal/e.eyepiece, exitPupil:e.aperture*e.eyepiece/e.focal, ratio:e.focal/e.aperture, width:fov(e.sensorWidth),height:fov(e.sensorHeight) }; }

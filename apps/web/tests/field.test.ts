import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sky, conditions, optics } from '../src/astro.ts';
import { validPlace, validState, initial, sessionCsv, elapsed } from '../src/model.ts';
import { isFresh, number } from '../src/data.ts';

const site = {id:'test',name:'Test',lat:0,lon:0,elevation:0};
test('Equinox Sun is near the zenith at Greenwich local noon',()=>{
  const sun = sky(site,new Date('2026-03-20T12:00:00Z')).find(x=>x.id==='Sun')!;
  assert.ok(sun.alt>85&&sun.alt<=90);
});
test('Catalog and planets yield finite sky coordinates',()=>{
  const targets=sky({...site,lat:46.85,lon:7.25},new Date('2026-12-21T22:00:00Z'));
  assert.equal(targets.length,27);
  for(const t of targets){assert.ok(Number.isFinite(t.ra)&&Number.isFinite(t.dec));assert.ok(t.alt>=-90&&t.alt<=90);assert.ok(t.az>=0&&t.az<=360);}
  const c=conditions(site,new Date('2026-03-20T12:00:00Z'));
  assert.ok(c.darkStart&&c.darkEnd&&c.sunrise&&c.sunset);
});
test('Ideal optics calculations',()=>{
  const o=optics({id:'e',name:'e',aperture:150,focal:750,eyepiece:25,sensorWidth:23.5,sensorHeight:15.6});
  assert.equal(o.magnification,30);assert.equal(o.exitPupil,5);assert.equal(o.ratio,5);assert.ok(o.width>o.height);
});
test('Backup and coordinate validation',()=>{
  assert.ok(validState(initial));assert.ok(!validPlace({...site,lat:91}));assert.ok(!validState({...initial,activePlace:'missing'}));
});
test('Meteor export retains UTC, signed numeric coordinates and neutralizes formula fields',()=>{
  const s={id:'s',name:'=HYPERLINK(1)',place:{...site,lat:-20},started:'2026-01-01T00:00:00.000Z',ended:'2026-01-01T00:02:00.000Z',pausedAt:null,pausedMs:30000,notes:'',events:[{id:'e',at:'2026-01-01T00:01:00.123Z',magnitude:'-2',shower:'GEM',invalid:false}]};
  const csv=sessionCsv(s);assert.ok(csv.includes("'=HYPERLINK(1)"));assert.ok(csv.includes('"-20"'));assert.ok(csv.includes('"-2"'));assert.ok(csv.includes(s.events[0].at));assert.equal(elapsed(s,0),90);
});
test('Freshness uses actual observed time, never missing numeric data',()=>{
  const packet={fetched_at:new Date().toISOString(),value:{kp:5},cached:false,stale:false};
  assert.equal(number(''),null);assert.equal(number('6.3'),6.3);assert.ok(isFresh(packet,5,new Date().toISOString()));assert.ok(!isFresh(packet,5,'2020-01-01T00:00:00Z'));assert.ok(!isFresh({...packet,stale:true},5));
});

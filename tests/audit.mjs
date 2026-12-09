import assert from 'node:assert/strict';
import {parseTables, fetchSheet} from '../web/js/data.js';
import {complete, flagsOf, stagnation, xiaomiS400} from '../web/js/calc.js';

const head = ['Data','Masa','ID','Tętno','250 kHz','50 kHz'];
const row = (id, high = 463) => parseTables([head,['01.01.2025',80,id,65,high,511]],[]).measurements[0];
assert.equal(row('').profile, 'unknown');
assert.equal(row('legacy').profile, 'unknown');
assert.equal(row('s400-2-123').profile, 'unknown');
assert.equal(parseTables([[...head,'Wyklucz z analiz'],['01.01.2025',80,'s400-1-123',65,460,510,true]],[]).measurements[0].excludedInBase,true);
assert.equal(parseTables([head.slice(0,5),['01.01.2025',80,'s400-1-123',65,460]],[]).measurements[0].z50,null);
const mine = row('s400-1-123');
assert.equal(mine.profile,'Ja');
assert.deepEqual([mine.z50,mine.z250],[511,463]);
assert.equal(complete(mine),true);
const partial = row('s400-1-123','');
assert.equal(complete(partial),false);
assert.ok(flagsOf(partial,'Ja').includes('brak 250 kHz'));
const day = d => ({date:new Date(2026,0,d),kg:80});
assert.equal(stagnation([day(1),day(31)]),null);
assert.equal(stagnation(Array.from({length:11},(_,i)=>day(i+1))).days,11);
assert.deepEqual(xiaomiS400({kg:80,z50:500,z250:450,heightCm:180,age:30,sex:'m'}),
  {fatPct:21.8,muscleKg:59.2,waterPct:56.6});
globalThis.fetch = async (url,opt) => {
  assert.equal(url.search,'');
  assert.equal(opt.method,'POST');
  assert.deepEqual(JSON.parse(opt.body),{action:'read',token:'example'});
  return Response.json({ok:true});
};
await fetchSheet('https://script.google.com/macros/s/test/exec','example');
await assert.rejects(fetchSheet('https://example.org','example'));
console.log('OK: profile, BIA, stagnacja, transport odczytu');

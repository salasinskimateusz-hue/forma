import assert from 'node:assert/strict';
import {fromScriptJson,fetchSheet,parseTables} from '../web/js/data.js';
import {reviewCard,reviewDialog,manualPayload} from '../web/js/review.js';
const at='2025-03-16T08:13:28Z', id='s400-0-1742112808-750';
const now=new Date('2025-03-17T14:00:00Z');
const snapshot=fromScriptJson({reviewVersion:1,pomiary:{headers:['Data','Masa','ID'],rows:[]},
  pending:[{at,id,kg:75},{at,id:'bad',kg:74},{at:'',id,kg:66}]});
assert.equal(snapshot.pending.length,1);
assert.equal(parseTables(snapshot.table,[]).measurements.length,0);
assert.match(reviewCard(snapshot.pending),/75,0/);
assert.match(reviewDialog('claim',snapshot.pending[0]),/Przypisz/);
assert.equal(reviewCard([]),'');
assert.match(reviewDialog('manual',null,now),/15:00/);
const input={day:'2025-03-16',clock:'07:38',kg:'73,1'};
assert.deepEqual(manualPayload(input,now),{action:'manual',at:'2025-03-16 07:38',tenths:731,bpm:0,low:0,high:0});
assert.equal(manualPayload({...input,low:'415,2'},now).low,4152);
for(const change of [{day:'2029-01-01'},{kg:''},{kg:'151'},{kg:'72.34'},{kg:'-2'},{bpm:'1,2'},{low:'NaN'}])
  assert.throws(()=>manualPayload({...input,...change},now));
globalThis.fetch=async (url,opt)=>{
  assert.equal(url.search,'');
  assert.equal(opt.method,'POST');
  assert.deepEqual(JSON.parse(opt.body),{action:'dismiss',id,token:'example'});
  return {ok:true,json:async()=>({ok:true})};
};
assert.ok((await fetchSheet('https://script.google.com/macros/s/demo/exec','example',{action:'dismiss',id})).ok);
console.log('OK: pending, owner isolation, time zone, validation, optional values and decision transport');

import assert from 'node:assert/strict';
import {explore,lineSeries,measures} from '../web/js/explore.js';
const g=(date,kg,waist)=>({date,kg,waist});
const girths=[g('2025-01-03',80,88),g('2025-01-10',81,89)];
const daily=[{date:new Date(2025,0,10),kg:80.5}];
assert.deepEqual(lineSeries(measures(girths,daily),'kg').map(p=>p.v),[80,80.5]);
assert.deepEqual(lineSeries(measures(girths,daily),'waist').map(p=>p.v),[88,89]);
const d=(date)=>({date,sets:3,routines:['A'],lifts:{'Test':[[50,9],[50,10],[55,6]]}});
const raw={girths,training:[d('2025-01-03'),d('2025-01-05'),d('2025-01-10')]};
const html=explore(raw,daily,[],{exercise:'Test',load:50},+new Date(2025,0,1),+new Date(2025,0,11));
assert.ok(html.includes('3 dni treningowych · 9 serii'));
assert.ok(html.includes('<td>2</td><td>6</td>')); // (3,10] Jan
assert.ok(!html.includes('NaN'));
assert.ok(html.includes('50,0 kg'));
console.log('OK: wspólne daty, obciążenie i treningi pomiędzy pomiarami');

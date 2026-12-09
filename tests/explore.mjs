import assert from 'node:assert/strict';
import { explore, lineSeries, measures } from '../web/js/explore.js';
import { calendarDate, trainingVolume } from '../web/js/volume.js';
import { dayKey } from '../web/js/util.js';

const at = date => +calendarDate(date);
const g = (date,kg,waist) => ({date,kg,waist});
const girths = [g('2025-01-03',80,88),g('2025-01-10',81,89),{date:'2025-01-11',hip:90}];
const daily = [{date: new Date(2025,0,10), kg:80.5}];
assert.deepEqual(lineSeries(measures(girths,daily),'kg').map(p=>p.v),[80,80.5]);
assert.deepEqual(lineSeries(measures(girths,daily),'waist').map(p=>p.v),[88,89]);
assert.equal(dayKey(calendarDate('2025-01-02T23:00:00Z')),'2025-01-03');
assert.equal(dayKey(calendarDate('2025-06-02T22:00:00Z')),'2025-06-03');

const d = date => ({date,sets:5,lifts:{'Test':[[50,9],[50,10],[55,6],[0,20]]}});
const training = ['2025-01-03','2025-01-05','2025-01-10'].map(d);
const volume = trainingVolume(training,at('2025-01-01'),at('2025-01-16'));
assert.equal(volume.unit,'week');
assert.deepEqual(volume.buckets.map(b=>[b.kg,b.counted,b.sets,b.days,b.partial]),[
  [2560,6,10,2,true],[1280,3,5,1,false],[0,0,0,0,true],
]);
assert.equal(trainingVolume(training,at('2025-01-04'),at('2025-01-06')).buckets[1].kg,1280);
assert.equal(trainingVolume(training,at('2024-12-01'),at('2025-05-01')).buckets[1].kg,3840);
assert.equal(trainingVolume(training,at('2020-01-01'),at('2025-05-01')).unit,'year');
const raw = {girths,training};
const html = explore(raw,daily,[],{measure:'hip',compare:'kg'},at('2025-01-01'),at('2025-01-16'));
assert.ok(html.includes('Objętość treningowa') && html.includes('Powtórzenia w ćwiczeniu'));
assert.ok(html.includes('Treningi między pomiarami · dni: 2 · serie: 10'));
assert.ok(html.includes('11.01.2025') && html.includes('90,0 cm'));
assert.ok(html.includes('zmianę procentową'));
assert.ok(!html.includes('NaN') && !html.includes(' dat</summary>'));
const short = explore(raw,[],[],{},at('2025-01-09'),at('2025-01-16'));
assert.ok(short.includes('03.01.2025') && short.includes('+1,0 cm'));
const m = {ts:new Date(2025,0,10,8),valid:true,fatPct:22,muscleKg:57,waterPct:51};
const onlyScale = explore({},[],[m,{...m,valid:false,muscleKg:999}],{},at('2025-01-01'),at('2025-01-16'));
assert.ok(onlyScale.includes('57,0 kg') && !onlyScale.includes('999'));
console.log('OK: tonaż, tygodnie, granice okresów, daty Warszawy, S400, talia i obwody.');

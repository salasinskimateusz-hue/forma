import assert from 'node:assert/strict';
import { measurementHistory, measurementsView, monthStartKey } from '../web/js/measurements.js';
const date = d => new Date(d+'T00:00:00');
const now=date('2025-03-31');
assert.equal(monthStartKey(now,1),'2025-02-28');
assert.equal(monthStartKey(date('2024-03-31'),1),'2024-02-29');
const girths = [{date:'2025-01-01',kg:74,hip:96}, {date:'2025-02-27T23:00:00Z',kg:73,hip:95}, {date:'2025-03-31',kg:71,hip:94}];
const daily = [{date:now,kg:70}];
const before = new Date(+now+6*3600000), after = new Date(+before+60000);
const rows=measurementHistory(girths,daily,[{ts:after,valid:true,fatPct:22,muscleKg:54,waterPct:51},
  {ts:before,valid:true,fatPct:21}, {ts:before,valid:false,waterPct:2}],175);
assert.deepEqual(rows.map(r=>r.kg),[74,73,70]);
assert.deepEqual([rows.at(-1).fatPct,rows.at(-1).muscleKg,rows.at(-1).waterPct],[21,54,51]);
assert.equal(rows.at(-1).bmi,70/1.75**2);
const view = (ui, extra={})=>measurementsView({rows,ui,now,height:175,...extra});
const html=view({},{goalKg:65});
assert.ok(html.includes('Cel · 65,0 kg') && html.includes('−4,0 kg') && !html.includes('NaN'));
assert.ok(!view({bodyMetric:'hip'},{goalKg:65}).includes('goal-key'));
const feb=view({bodyMetric:'hip',bodyPeriod:'custom',bodyFrom:'2025-02-28',bodyTo:'2025-02-28'});
assert.ok(feb.includes('Jeden pomiar') && feb.includes('95,0 cm') && feb.includes('<td>—</td>'));
assert.equal((feb.match(/<time /g)||[]).length,1);
assert.ok(view({bodyPeriod:'custom',bodyFrom:'2025-02-01',bodyTo:'2025-02-02'}).includes('Brak pomiarów'));
assert.ok(view({bodyMetric:'fatPct'}).includes('Zmiana (p.p.)'));
assert.ok(view({bodyMetric:'kg'},{weightFactor:2.20462,weightUnit:'lb'}).includes('−8,8 lb'));
assert.ok(!view({}).includes('goal-key'));
assert.ok(view({bodyPeriod:'1'}).includes('−3,0 kg'));
console.log('OK: źródła i profil, BMI, zgodność dnia, końce miesięcy, jednostki, cel, zmiany i zakres własny.');

const sameDay=[{ts:before,kg:70,valid:true},{ts:after,kg:70.3,valid:true},{ts:after,kg:99,valid:false}];
const detailed=measurementHistory(girths,daily,sameDay,175);
const observations=measurementsView({rows:detailed,ui:{bodyPeriod:'all',bodyAxis:'order'},now,height:175});
assert.equal((observations.match(/<time /g)||[]).length,4);
assert.match(observations,/06:01/);
assert.match(observations,/06:00/);
assert.doesNotMatch(observations,/99,0/);
const sparse=[{date:'2024-02-01',arm:32},{date:'2024-04-04',arm:33},{date:'2025-03-31',arm:32.5}];
for (const bodyAxis of ['time','order']) {
  const chart=measurementsView({rows:sparse,ui:{bodyPeriod:'all',bodyMetric:'arm',bodyAxis},now});
  const path=chart.match(/class="measurement-result" d="([^"]+)"/)[1];
  assert.deepEqual(path.match(/[ML]/g),['M','L','L']);
  assert.equal((chart.match(/class="measurement-end"/g)||[]).length,3);
  assert.doesNotMatch(chart,/Przerwa w linii/);
}

const custom={bodyPeriod:'custom',bodyFrom:'2024-07-01',bodyTo:'2025-03-15'};
const timeView=view(custom);
assert.match(timeView,/aria-label="Masa ciała · 01\.07\.2024 – 15\.03\.2025"/);
assert.match(timeView,/>01\.07\.24<\/text>/);
assert.match(timeView,/>15\.03\.25<\/text>/);
assert.equal((timeView.match(/<time /g)||[]).length,2);
const draftView=view({...custom,dateDraft:{from:'2025-02-01',to:''}});
assert.match(draftView,/name="from" required value="2025-02-01"/);
assert.match(draftView,/name="to" required value=""/);
assert.match(draftView,/Zakres · 01\.07\.2024 – 15\.03\.2025/);
assert.equal((draftView.match(/<time /g)||[]).length,2);
const orderView=view({...custom,bodyAxis:'order'});
assert.match(orderView,/Zakres · 01\.07\.2024 – 15\.03\.2025/);
assert.doesNotMatch(orderView,/>01\.07\.24<\/text>/);
const lastMinute=new Date(2025,2,31,23,59,59,999);
const withinDay=measurementsView({rows:measurementHistory([],[],[{ts:lastMinute,kg:70,valid:true}],175),
  ui:{bodyPeriod:'custom',bodyFrom:'2025-03-31',bodyTo:'2025-03-31'},now,height:175});
assert.match(withinDay,/>23:59<\/text>/);
assert.match(withinDay,/Jeden pomiar/);

import assert from 'node:assert/strict';
import {estimateMax,weekNumber,trainingLog,weekHistory,nextTraining,muscleGroup} from '../web/js/training.js';
import {trainingFromRows} from '../web/js/data.js';
import {progressView,exerciseView} from '../web/js/progress.js';

const now=new Date(2026,0,8,12), exercise='Wiosłowanie <A>';
const rows=[['Date','Routine','Exercise','Weight','Reps','Note'],
  ['2025-12-29','A',exercise,20,5],['2025-12-29','A',exercise,30,3,'rozgrzewka'],
  ['2026-01-03','A',exercise,20,5],['05.01.2026','A',exercise,20,8],
  ['05.01.2026','A',exercise,20,8],['05.01.2026','A','Podciąganie',0,12],
  ['05.01.2026','A','Deska','',''],['2026-01-20','A','Nowsze',100,1]];
const source=trainingFromRows(rows);
const log=trainingLog(source,{},now), ex=log.exercises.get(exercise);
assert.equal(weekNumber(new Date(2025,11,29)),1);
assert.deepEqual([estimateMax(100,1),estimateMax(100,10),estimateMax(100,11),estimateMax(0,8)],[100,133.3,null,null]);
assert.equal(muscleGroup(exercise),'Plecy');
assert.equal(muscleGroup('Nieznane'),'Inne');
const stats=weekHistory(log,8,now), week=stats.buckets.at(-1);
assert.deepEqual([week.days,week.kg,week.work,week.unassigned,week.groups.get('Plecy')],[1,320,3,1,3]);
assert.equal(stats.previousToDate,100);
assert.equal(stats.mean,200);
assert.equal(log.days[0].warm,1);
assert.ok(log.records.every(r=>r.key==='2026-01-05'));
assert.deepEqual(log.records.map(r=>r.metric).sort(),['reps','rm','tonnage']);
const id=ex.sessions.at(-1).sets[0].id;
const updated=trainingLog(source,{[exercise]:{setTypes:{[id]:true},group:'Barki'}},now);
assert.equal(updated.days.at(-1).kg,160);
assert.equal(updated.days.at(-1).groups.get('Barki'),1);
assert.equal(trainingLog(source,{[exercise]:{setTypes:{[ex.sessions[0].sets[1].id]:false}}},now).days[0].kg,190);
assert.equal(nextTraining(ex).next,20);
assert.equal(nextTraining(ex,{sets:2,reps:8,step:2.5}).next,22.5);
assert.equal(nextTraining(ex,{sets:3,reps:8,step:2.5}).next,20);
const render={log,now,ui:{},formatWeight:v=>v+' kg',bodyLink:''};
const overview=progressView(render), detail=exerciseView({...render,name:exercise,plan:{}});
assert.ok(overview.includes('work-week') && overview.includes('Wiosłowanie &lt;A&gt;'));
assert.ok(detail.includes('data-act="exercisePoint"') && detail.includes('Cel i partia ćwiczenia'));
assert.ok(!detail.includes(exercise) && !detail.includes('NaN'));
assert.equal(weekHistory(trainingLog([],{},now),8,now).mean,null);
console.log('OK: tygodnie ISO, tonaż, rozgrzewki, XLSX, rekordy, serie na partie, cele i widoki.');

const {volumePeriods, volumeChart, exerciseSeries, exerciseChart, numericAxis, massText}=await import('../web/js/training-charts.js');
const periods=volumePeriods(log,8,now);
assert.equal(periods.periods.at(-2).value,200);
assert.equal(periods.periods.at(-1).change,null);
assert.equal(periods.sameDays,220);
assert.match(volumeChart(log,8,now,null,1,'kg'),/<strong>200 <small>kg/);
assert.match(volumeChart(log,8,now,'2026-01-05',1,'kg'),/<strong>320 <small>kg/);
assert.match(volumeChart(log,8,now,'2026-01-05',1,'kg'),/W toku · Dni treningowe/);
const monthly=volumePeriods(log,52,now).periods;
assert.equal(monthly.length,12);
assert.equal(monthly.at(-1).elapsed,8);
assert.equal(monthly.at(-1).value,(100+320)*7/8);
assert.equal(monthly.at(-2).elapsed,3);
assert.equal(monthly.at(-2).value,100*7/3);
assert.equal(monthly.at(-3).value,null);
const day=(date,kg)=>({date:new Date(date+'T00:00:00'),kg,groups:new Map(),work:1,warm:0,unassigned:0});
const leap=volumePeriods({days:[day('2024-01-01',31),day('2024-02-29',58)]},52,new Date(2024,2,1)).periods;
assert.deepEqual(leap.slice(-3).map(p=>p.value),[7,14,0]);
assert.equal(leap.at(-2).change,100);
assert.equal(leap.at(-1).change,null);
const weekly=volumePeriods({days:[day('2025-12-01',80),day('2025-12-29',200)]},26,now).periods;
assert.equal(weekly.length,26);
assert.equal(weekly.at(-2).moving,50);
assert.equal(weekly.at(-1).moving,null);
const rm=exerciseSeries(ex,'rm',52,now), work=exerciseSeries(ex,'tonnage',52,now);
assert.deepEqual(work.map(p=>p.value),[100,420]);
assert.equal(rm[1].bestDate.getDate(),5);
assert.equal(exerciseSeries(ex,'tonnage',26,now).length,2);
assert.equal(exerciseSeries(ex,'tonnage',8,now).length,3);
assert.deepEqual(numericAxis([60.2,65.9]).ticks,[60,62,64,66]);
for(const values of [[100],[2.5,2.5],[0],[0,0.1],[12,4000]]) {
  const scale=numericAxis(values);
  assert.ok(scale.lo<=Math.min(...values) && scale.hi>=Math.max(...values) && scale.hi>scale.lo);
}
assert.equal(massText(1888), '1\u00a0888');
assert.equal(massText(2112.9,true),'2\u00a0113');
assert.ok(!exerciseChart(ex,'rm',8,now,null,1,'kg').includes('class="point-info"'));
assert.match(exerciseChart(ex,'tonnage',8,now,'2025-12-29',2,'lb'),/<strong>200 <small>lb/);
console.log('OK: wybór okresu i punktu, zamknięte tygodnie, średnia krocząca, miesiące kalendarzowe, agregacje, skala i jednostki.');

const closed=exerciseChart(ex,'tonnage',52,now,null,1,'kg','total',log.days[0].date);
assert.match(closed,/<strong>100 <small>kg/);
assert.match(closed,/exercise-bar partial/);
const partial=exerciseChart(ex,'tonnage',52,now,'2026-01-01',1,'kg','total',log.days[0].date);
assert.match(partial,/<strong>420 <small>kg/);
assert.doesNotMatch(partial,/exercise-change|exercise-curve/);
const perDay=exerciseChart(ex,'tonnage',52,now,null,1,'kg','session');
assert.match(perDay,/<strong>320 <small>kg/);
assert.match(perDay,/względem 03\.01\.2026/);
assert.doesNotMatch(perDay,/w 12 mies/);
const timer=trainingLog(trainingFromRows([['Date','Exercise','Weight','Reps','Duration'],['2026-01-05','Marsz','','',25],['2026-01-05','Marsz','','',35]]),{},now);
const timed=exerciseView({...render,log:timer,name:'Marsz',ui:{metric:'tonnage',weeks:52},plan:{}});
assert.match(timed,/<strong>60 <small>s/);
assert.match(timed,/25 s/);
assert.doesNotMatch(timed,/1RM|Brak wyniku|Następny trening|NaN/);
const cached=exerciseView({...render,name:'Deska',plan:{}});
assert.match(cached,/Źródło potwierdza dni wykonania/);

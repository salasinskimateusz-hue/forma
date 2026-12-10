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

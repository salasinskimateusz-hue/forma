import { dayKey, daysBetween, startOfDay } from './util.js';
import { calendarDate } from './volume.js';

export const groups = ['Klatka','Plecy','Nogi','Barki','Ramiona','Brzuch'];
const normalize = s => String(s || '').toLowerCase().replaceAll('ł','l').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const primaryMuscles = [
  ['Brzuch', /pallof|plank|deska|spieci|allahy|brzusz|dead bug|unoszenie nog w zwisie/],
  ['Barki', /odwrotne rozpiet|unoszenie (rami|hant|sztangiel).* (bok|w bok|przod)|do brody|wyciskanie.*(nad glow|bark|zolnier)|overhead press|face pull/],
  ['Ramiona', /uginanie (ramion|mlotk|w podporze)|uginanie.*(sztang|hant)|modlitewnik|prostowanie (ramion|przedramion)|francuski|pompki (diament|.*szwedzk)|biceps|triceps/],
  ['Plecy', /wioslo|sciaganie (drazka|uchwytu)|podciaganie|lat pulldown|pull.up/],
  ['Nogi', /przysiad|wykrok|suwnic|uginanie nog|prostowanie nog|wspiecia na palce|rumunski|martwy ciag|hip thrust|nordyckie|leg press|squat/],
  ['Klatka', /rozpiet|wyciskanie.*(lawce|lezac|skos)|pompki klasyczne|bench press|chest press/],
];
export function muscleGroup(name, custom) {
  if (groups.includes(custom)) return custom;
  if (custom === 'Inne') return 'Inne';
  return primaryMuscles.find(([,pattern])=>pattern.test(normalize(name)))?.[0] || 'Inne';
}
export const shiftDay = (d,n) => new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
export const monday = d => shiftDay(d,-((d.getDay()+6)%7));
export function weekNumber(date) {
  const thursday=shiftDay(monday(date),3);
  return 1+Math.floor(daysBetween(monday(new Date(thursday.getFullYear(),0,4)),monday(date))/7);
}
export function estimateMax(weight,reps) {
  if (!(weight>0) || !Number.isInteger(reps) || reps<1 || reps>10) return null;
  return Math.round((reps===1 ? weight : weight*(1+reps/30))*10)/10;
}

const highest = (sets,score) => sets.reduce((best,s)=>!best || score(s)>score(best)?s:best,null);
const noteWarmup = s => /^(rozgrzewk\w*|warm[ -]?up)$/i.test(normalize(s).trim());
const cleanNum = v => typeof v==='number' && Number.isFinite(v);

// The live endpoint supplies one group per training day. Keep unmatched sets visible in coverage.
export function trainingLog(days, settings={}, now=new Date()) {
  const exercises=new Map(), byDay=[], records=[];
  const dates=[...days].filter(d=>calendarDate(d.date)).sort((a,b)=>calendarDate(a.date)-calendarDate(b.date));
  for (const raw of dates) {
    const date=calendarDate(raw.date);
    if(date>startOfDay(now)) continue;
    const key=dayKey(date);
    const day={date,key,kg:0,work:0,listed:0,warm:0,unassigned:0,groups:new Map()};
    const names=new Set([...(raw.exercises||[]),...Object.keys(raw.lifts||{}),...Object.keys(raw.durations||{})]);
    for(const name of names) {
      if(!name) continue;
      const config=Object.hasOwn(settings,name)?settings[name]:{};
      let ex=exercises.get(name);
      if(!ex) {
        ex={name,group:muscleGroup(name,config?.group),sessions:[],best:{},repRecords:new Map()};
        exercises.set(name,ex);
      }
      const occurrence=new Map();
      const sets=(Object.hasOwn(raw.lifts||{},name)?raw.lifts[name]:[]).flatMap(pair=>{
        const [kg,reps,kind]=pair;
        if(!cleanNum(kg)||kg<0||!Number.isInteger(reps)||reps<1) return [];
        const stamp=kg+'x'+reps, count=(occurrence.get(stamp)||0)+1;
        occurrence.set(stamp,count);
        const id=key+'/'+stamp+'/'+count;
        const warm=config?.setTypes?.[id] ?? (kind===true || noteWarmup(kind));
        return [{kg,reps,id,warm}];
      });
      const work=sets.filter(s=>!s.warm);
      const heavy=highest(work,s=>s.kg);
      const maxima=work.map(s=>estimateMax(s.kg,s.reps)).filter(v=>v!=null);
      const tonnage=work.reduce((sum,s)=>sum+s.kg*s.reps,0);
      const times=Object.hasOwn(raw.durations||{},name)?raw.durations[name].filter(v=>cleanNum(v)&&v>0):[];
      const session={date,key,sets,work,heavy,times,seconds:times.reduce((a,b)=>a+b,0)||null,
        reps:work.reduce((a,b)=>a+b.reps,0)||null,days:1,rm:maxima.length?Math.max(...maxima):null,
        load:heavy?.kg>0?heavy.kg:null,tonnage:tonnage>0?tonnage:null,prs:[]};
      day.listed+=sets.length;
      day.warm+=sets.length-work.length;
      day.work+=work.length;
      day.kg+=tonnage;
      day.groups.set(ex.group,(day.groups.get(ex.group)||0)+work.length);
      for(const metric of ['rm','load','tonnage']) {
        const value=session[metric];
        if(value==null) continue;
        const old=ex.best[metric];
        if(old && value<=old.value) continue;
        ex.best[metric]={value,key,heavy};
        if(old) session.prs.push({name,metric,key,value,gain:value-old.value});
      }
      const atLoad=new Map();
      for(const s of work) atLoad.set(s.kg,Math.max(atLoad.get(s.kg)||0,s.reps));
      for(const [kg,reps] of atLoad) {
        const prior=ex.repRecords.get(kg);
        if(prior && prior.reps>=reps) continue;
        ex.repRecords.set(kg,{kg,reps,key});
        if(prior) session.prs.push({name,metric:'reps',key,kg,value:reps,gain:reps-prior.reps});
      }
      records.push(...session.prs);
      ex.sessions.push(session);
    }
    day.unassigned=Math.max(0,(raw.sets||0)-day.listed);
    byDay.push(day);
  }
  return {days:byDay,exercises,records:records.reverse()};
}

export function weekHistory(log, count, now=new Date()) {
  const start=monday(now);
  const buckets=Array.from({length:count},(_,i)=>{
    const date=shiftDay(start,7*(i-count+1));
    return {date,key:dayKey(date),end:shiftDay(date,6),week:weekNumber(date),kg:0,days:0,
      work:0,warm:0,unassigned:0,groups:new Map()};
  });
  const first=buckets[0].date;
  let previousToDate=0,previousDays=0;
  for(const d of log.days) {
    const i=Math.floor(daysBetween(first,d.date)/7);
    if(i<0 || i>=count) continue;
    const w=buckets[i];
    w.kg+=d.kg; w.days++; w.work+=d.work; w.warm+=d.warm; w.unassigned+=d.unassigned;
    for(const [g,n] of d.groups) w.groups.set(g,(w.groups.get(g)||0)+n);
    if(i===count-2 && d.date<=shiftDay(now,-7)) {previousToDate+=d.kg;previousDays++;}
  }
  const complete=buckets.slice(0,-1).filter(w=>log.days.length && w.date>=log.days[0].date);
  return {buckets,previousToDate,previousDays,mean:complete.length?complete.reduce((s,w)=>s+w.kg,0)/complete.length:null};
}

export function nextTraining(ex,plan={}) {
  const last=ex.sessions.filter(s=>s.work.length).at(-1);
  if(!last) return null;
  const load=last.heavy.kg;
  const top=last.work.filter(s=>s.kg===load);
  const configured=Number.isInteger(plan.sets)&&plan.sets>0&&Number.isInteger(plan.reps)&&plan.reps>0;
  const sets=configured?plan.sets:top.length;
  const reps=configured?plan.reps:Math.max(...top.map(s=>s.reps));
  const step=Number.isFinite(plan.step)&&plan.step>0?plan.step:ex.group==='Nogi'?2.5:1;
  const completed=configured && load>0 && top.length>=sets && top.every(s=>s.reps>=reps);
  return {load,sets,reps,step,configured,completed,key:last.key,next:completed?load+step:load};
}

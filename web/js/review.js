import { esc, fmt } from './util.js';

const zone = 'Europe/Warsaw';
const stamp = new Intl.DateTimeFormat('pl-PL', {timeZone:zone, day:'numeric', month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
const parts = new Intl.DateTimeFormat('sv-SE', {timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});

export function reviewCard(pending) {
  if (!pending.length) return '';
  const [first, ...rest] = [...pending].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  const item = r => `<div class="review-item">
    <span class="fs14 muted">${esc(stamp.format(new Date(r.at)))}</span>
    <strong class="review-weight">${fmt(r.kg)} <small>kg</small></strong>
    <div class="btnrow">
      <button type="button" class="btn filled" data-act="claim" data-id="${esc(r.id)}">To mój pomiar</button>
      <button type="button" class="btn outline" data-act="dismiss" data-id="${esc(r.id)}">Pomiń</button>
    </div></div>`;
  return `<section class="card review-card"><h2 class="h-card">Do potwierdzenia</h2>
    <p class="muted fs14">Waga nie rozpoznała profilu. Tylko potwierdzone wyniki trafią do Twoich statystyk.</p>
    ${item(first)}${rest.length ? `<details data-keep="pending"><summary>Pozostałe pomiary (${rest.length})</summary>${rest.map(item).join('')}</details>` : ''}</section>`;
}

export const addButton = '<button type="button" class="text-btn" data-act="manual" aria-label="Dodaj pomiar">+ Dodaj</button>';

export function reviewDialog(action, row, now=new Date()) {
  const manual = action === 'manual', claim = action === 'claim';
  const [day,clock] = parts.format(now).split(' ');
  const quantity = (name,title,placeholder,required=false) =>
    `<label class="field">${title}<input type="text" name="${name}" inputmode="decimal" maxlength="7" placeholder="${placeholder}" autocomplete="off" ${required?'required':''}></label>`;
  const fields = manual ? `<p class="muted fs14">Wpisz czas ważenia w Polsce.</p>
    <div class="review-date">
      <label class="field">Data<input name="day" type="date" min="2024-01-01" max="${day}" value="${day}" required></label>
      <label class="field">Godzina<input name="clock" type="time" value="${clock}" required></label>
    </div>
    ${quantity('kg','Masa ciała (kg)','np. 80,5',true)}
    <details><summary>Dodatkowe odczyty</summary>
      ${quantity('bpm','Tętno (ud./min)','Opcjonalnie')}
      ${quantity('low','Impedancja 50 kHz (Ω)','Opcjonalnie')}
      ${quantity('high','Impedancja 250 kHz (Ω)','Opcjonalnie')}
    </details>` : `<div class="review-weight">${fmt(row.kg)} <small>kg</small></div>
    <p>${esc(stamp.format(new Date(row.at)))}</p>
    <p class="muted fs14">${claim ? 'Ten wynik trafi do Twojej historii z datą ważenia. Uwzględnią go też wykresy i mentor.' :
      'Wynik zniknie z listy oczekujących i pozostanie poza Twoją historią.'}</p>`;
  return `<form class="dlg review-dlg" data-form="review" data-action="${action}" data-id="${esc(row?.id || '')}">
    <h2 class="fs20" id="review-title">${manual ? 'Dodaj pomiar' : claim ? 'Przypisać pomiar do Ciebie?' : 'Pominąć pomiar?'}</h2>
    ${fields}
    <p class="fs14" role="alert" hidden></p>
    <div class="btnrow end"><button type="button" class="text-btn" data-act="cancelReview">Anuluj</button>
    <button class="btn filled" type="submit">${manual?'Zapisz':claim?'Przypisz':'Pomiń'}</button></div>
  </form>`;
}

export function manualPayload(values, now=new Date()) {
  function amount(name,max,scale=10) {
    const text=String(values[name] || '').trim().replace(',','.');
    if (!text && name!=='kg') return 0;
    if (!(scale===1?/^\d+$/:/^\d+(?:\.\d)?$/).test(text) || Number(text)<=0 || Number(text)>max)
      throw new Error(({kg:'Podaj masę od 0,1 do 150 kg, z dokładnością do 0,1 kg.',bpm:'Podaj tętno w zakresie 1–250 lub zostaw puste pole.'})[name] || 'Podaj impedancję do 1638,2 Ω z dokładnością do 0,1 Ω lub zostaw puste pole.');
    return Math.round(Number(text)*scale);
  }
  const at = values.day+' '+values.clock;
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(at) || at<'2024-01-01 00:00' || at>parts.format(now))
    throw new Error('Sprawdź datę i godzinę. Pomiar nie może być z przyszłości.');
  return {action:'manual', at, tenths:amount('kg',150), bpm:amount('bpm',250,1), low:amount('low',1638.2),high:amount('high',1638.2)};
}

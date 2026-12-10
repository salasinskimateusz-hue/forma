/**
 * FORMA — odczyt arkusza dla aplikacji (POST z hasłem).
 * Kod.gs kieruje żądanie odczytu do readForma_. Korzysta ze stałej SHEET_ID z Kod.gs.
 *
 * Aplikacja wysyła token = SHA-256('forma:' + hasło); tu trzymamy tylko SHA-256 tego tokenu.
 * Zmiana hasła: aplikacja › Ustawienia › Zaawansowane › „Pokaż skrót hasła”, wklej poniżej i wdróż nową wersję.
 * Po 30 błędnych próbach w ciągu godziny odczyt jest blokowany na godzinę.
 */
const READ_TOKEN_HASH = 'WKLEJ_TUTAJ_SKROT_Z_APLIKACJI';

function doGet() { return odczytJson_({ok:false, error:'POST_REQUIRED'}); }

function readForma_(token) {
  const valid = typeof token === 'string' && /^[0-9a-f]{64}$/.test(token) &&
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)
      .map(b => (b & 255).toString(16).padStart(2, '0')).join('') === READ_TOKEN_HASH;
  if (!valid) {
    const cache = CacheService.getScriptCache();
    const failures = Number(cache.get('odczyt_bledy') || 0);
    if (failures >= 30) return odczytJson_({ok:false, error:'LOCKED'});
    cache.put('odczyt_bledy', String(failures + 1), 3600);
    return odczytJson_({ok:false, error:'DENIED'});
  }
  const ss = SpreadsheetApp.openById(SHEET_ID);
  const rows = name => ss.getSheetByName(name)?.getDataRange().getValues() || [];
  const [headers,...pomiary] = rows('Pomiary');
  const status = rows('Bramka')[1];
  const girths = rows('Obwody').slice(1).map(r => ({date:r[0], kg:r[2], neck:r[3], chest:r[4], waist:r[5], abdomen:r[6], hip:r[7], thigh:r[8], calf:r[9], arm:r[10], note:r[11]}));
  const training = {};
  for (const [date,,routine,exercise,,weight,reps,seconds] of rows('Serie GymRun').slice(1)) {
    if (!date || !exercise) continue;
    const day = date instanceof Date ? Utilities.formatDate(date,ss.getSpreadsheetTimeZone(),'yyyy-MM-dd') : String(date);
    const group = training[day] || (training[day] = {date:day, sets:0, routines:[], exercises:[], lifts:Object.create(null)});
    group.sets++;
    if (typeof seconds === 'number' && seconds > 0) {
      if (!group.durations) group.durations = Object.create(null);
      if (!group.durations[exercise]) group.durations[exercise] = [];
      group.durations[exercise].push(seconds);
    }
    if (typeof weight === 'number' && weight >= 0 && typeof reps === 'number' && reps > 0) {
      if (!group.lifts[exercise]) group.lifts[exercise]=[];
      group.lifts[exercise].push([weight,reps]);
    }
    if (!group.routines.includes(routine)) group.routines.push(routine);
    if (!group.exercises.includes(exercise)) group.exercises.push(exercise);
  }
  return odczytJson_({ok:true,v:2,generated:new Date(),timeZone:ss.getSpreadsheetTimeZone(),
    pomiary:{headers, rows:pomiary.filter(r => r[0])}, profil:rows('Profil'),
    status:status?.[0] ? {at:status[0],fw:status[1],rssi:status[2]} : null,
    training:Object.values(training).sort((a,b)=>a.date.localeCompare(b.date)), girths});
}
function odczytJson_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/**
 * FORMA — odczyt arkusza dla aplikacji (GET z hasłem).
 * Kod.gs (zapis z ESP32) zostaje bez zmian. Korzysta ze stałej SHEET_ID z Kod.gs.
 *
 * Aplikacja wysyła token = SHA-256('forma:' + hasło); tu trzymamy tylko SHA-256 tego tokenu.
 * Zmiana hasła: aplikacja › Ustawienia › Zaawansowane › „Pokaż skrót hasła”, wklej poniżej i wdróż nową wersję.
 * Po 30 błędnych próbach w ciągu godziny odczyt jest blokowany na godzinę.
 */
const READ_TOKEN_HASH = 'WKLEJ_TUTAJ_SKROT_Z_APLIKACJI';

function doGet(e) {
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('odczyt_bledy') || 0);
  if (fails >= 30) return odczytJson_({ ok: false, error: 'LOCKED' });

  const token = e && e.parameter && e.parameter.token;
  const ok = typeof token === 'string' && /^[0-9a-f]{64}$/.test(token) &&
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)
      .map(b => (b & 255).toString(16).padStart(2, '0')).join('') === READ_TOKEN_HASH;
  if (!ok) {
    cache.put('odczyt_bledy', String(fails + 1), 3600);
    return odczytJson_({ ok: false, error: 'DENIED' });
  }

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const pom = ss.getSheetByName('Pomiary').getDataRange().getValues();
  const prof = ss.getSheetByName('Profil');
  return odczytJson_({
    ok: true,
    v: 1,
    generated: new Date().toISOString(),
    timeZone: ss.getSpreadsheetTimeZone(),
    pomiary: { headers: pom[0].map(String), rows: pom.slice(1).filter(r => r[0] !== '' && r[0] !== null) },
    profil: prof ? prof.getDataRange().getValues() : [],
  });
}

function odczytJson_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

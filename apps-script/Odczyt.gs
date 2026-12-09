/**
 * FORMA — odczyt arkusza dla aplikacji (GET).
 * Dodaj ten plik obok Kod.gs w tym samym projekcie Apps Script. Kod.gs (zapis z ESP32) zostaje bez zmian.
 *
 * 1. W aplikacji: Ustawienia › Źródło danych › Apps Script › „Nowy token”, potem „Kopiuj” skrót.
 * 2. Wklej skrót poniżej w READ_TOKEN_HASH (sam token zostaje tylko w aplikacji).
 * 3. Wdróż › Zarządzaj wdrożeniami › edytuj obecne wdrożenie › Wersja: nowa › Wdróż.
 *    Adres …/exec się nie zmienia; wklej go w aplikacji i kliknij „Połącz”.
 *
 * Korzysta ze stałej SHEET_ID zdefiniowanej w Kod.gs.
 */
const READ_TOKEN_HASH = 'WKLEJ_TUTAJ_SKROT_Z_APLIKACJI';

function doGet(e) {
  const token = e && e.parameter && e.parameter.token;
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return odczytJson_({ ok: false, error: 'DENIED' });
  const hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token)
    .map(b => (b & 255).toString(16).padStart(2, '0')).join('');
  if (hash !== READ_TOKEN_HASH) return odczytJson_({ ok: false, error: 'DENIED' });

  const ss = SpreadsheetApp.openById(SHEET_ID);
  const pom = ss.getSheetByName('Pomiary').getDataRange().getValues();
  const headers = pom[0].map(String);
  const rows = pom.slice(1).filter(r => r[0] !== '' && r[0] !== null);
  const prof = ss.getSheetByName('Profil');
  return odczytJson_({
    ok: true,
    v: 1,
    generated: new Date().toISOString(),
    timeZone: ss.getSpreadsheetTimeZone(),
    pomiary: { headers: headers, rows: rows },
    profil: prof ? prof.getDataRange().getValues() : [],
  });
}

function odczytJson_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

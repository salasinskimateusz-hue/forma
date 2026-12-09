// Ustawienia i pamięć podręczna w localStorage (dane zostają na tym urządzeniu).
const K_SET = 'forma.settings.v1';
const K_CACHE = 'forma.cache.v1';
const K_OVR = 'forma.overrides.v1';

/** Wdrożenie Apps Script z Odczyt.gs. Sam adres nic nie zwraca bez hasła, więc może być w kodzie. */
export const SHEET_URL = 'https://script.google.com/macros/s/AKfycbzAWZpvDMamdfr9z5ZPj0XAeWpn8ZEjSuRFjZZWNQ_-UbKMJ7XH_O-Gyqz1RtNI8MWXgQ/exec';

export const DEFAULTS = {
  schema: 2,
  mode: 'script',        // demo | script | file
  scenario: 'normal',    // demo: normal | empty | offline | partial
  sheetUrl: SHEET_URL,
  token: '',             // pochodna hasła (tokenFromPassword), nie samo hasło
  refreshMin: 15,
  unit: 'kg',
  theme: 'system',       // system | light | dark
  profileName: 'Ja',
  goalKg: null,
  startKg: null,
  startDate: '',
  heightCm: null,        // zapas, gdy arkusz nie podaje
  birthDate: '',
  sex: '',
};

const read = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? fb; } catch { return fb; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* pełna pamięć */ } };

export const loadSettings = () => {
  const saved = read(K_SET, {});
  const s = Object.assign({}, DEFAULTS, saved);
  if (!s.sheetUrl) s.sheetUrl = SHEET_URL;
  if (!saved.schema) {            // ustawienia sprzed hasła: zostaw tylko plik, resztę przełącz na arkusz
    if (s.mode !== 'file') s.mode = 'script';
    s.token = '';
    s.schema = 2;
  }
  return s;
};
export const saveSettings = s => write(K_SET, s);
export const loadCache = () => read(K_CACHE, null);
export const saveCache = c => write(K_CACHE, c);
export const clearCache = () => localStorage.removeItem(K_CACHE);
export const loadOverrides = () => read(K_OVR, {});
export const saveOverrides = o => write(K_OVR, o);

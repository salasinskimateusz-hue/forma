// Ustawienia i pamięć podręczna w localStorage (dane zostają na tym urządzeniu).
const K_SET = 'forma.settings.v1';
const K_CACHE = 'forma.cache.v1';
const K_OVR = 'forma.overrides.v1';

export const DEFAULTS = {
  mode: 'demo',          // demo | script | file
  scenario: 'normal',    // demo: normal | empty | offline | partial
  sheetUrl: '',
  token: '',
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

export const loadSettings = () => Object.assign({}, DEFAULTS, read(K_SET, {}));
export const saveSettings = s => write(K_SET, s);
export const loadCache = () => read(K_CACHE, null);
export const saveCache = c => write(K_CACHE, c);
export const clearCache = () => localStorage.removeItem(K_CACHE);
export const loadOverrides = () => read(K_OVR, {});
export const saveOverrides = o => write(K_OVR, o);

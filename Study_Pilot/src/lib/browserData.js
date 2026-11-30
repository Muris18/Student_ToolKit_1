// Lietotāja dati, kas paliek pārlūkā. Vienu datoru var lietot vairāki skolēni (piem., skolā),
// tāpēc cits konts tos nedrīkst redzēt, un izrakstoties tie jāizdzēš.
// Krāsu tēma (sp-theme) un izvēlnes iestatījumi (sp-nav-open) nav konta dati un paliek.

const SIM_PREFIX = 'sp-sim-';
const LOCAL_KEYS = ['sp-focus', 'sp-room-saved'];
const SESSION_KEYS = ['sp-ai-draft'];

// Nepabeigtas eksāmena simulācijas atslēga: katram kontam sava
export const simKey = (userId, docId) => `${SIM_PREFIX}${userId}-${docId}`;

const browser = (name) => { try { return window[name]; } catch (e) { return null; } };

export function clearUserBrowserData(local = browser('localStorage'), session = browser('sessionStorage')) {
  try {
    // Vispirms savāc atslēgas: dzēšot cikla laikā, numerācija nobīdās
    const keys = Array.from({ length: local.length }, (_, i) => local.key(i));
    keys.filter((k) => k && (k.startsWith(SIM_PREFIX) || LOCAL_KEYS.includes(k))).forEach((k) => local.removeItem(k));
  } catch (e) {}
  try { SESSION_KEYS.forEach((k) => session.removeItem(k)); } catch (e) {}
}

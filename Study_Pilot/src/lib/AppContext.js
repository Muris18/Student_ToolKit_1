import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { todayStr } from './helpers';
import { emptyClientData } from './emptyData';
import { clearUserBrowserData, clearStudyDrafts } from './browserData';

// Vecākiem kontiem var trūkt jaunāku datu lauku
const withDefaults = (d) => ({ ...emptyClientData(), ...(d || {}) });

// Klienta stāvoklis: kurš ir pieslēdzies + visi viņa dati.
// Dati glabājas PostgreSQL (src/server/db.js). Sesija ir HttpOnly sīkdatnē (JavaScript to neredz); localStorage glabā tikai norādi "esi pieslēdzies".
const AppContext = createContext(null);
const TOKEN_KEY = 'sp-session';
const LOGOUT_KEY = 'sp-logout'; // signāls pārējām cilnēm: lietotājs izrakstījās (vērtība ir tikai laiks)

const readSession = () => {
  try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch (e) { return null; }
};
const writeSession = (s) => {
  try { s ? localStorage.setItem(TOKEN_KEY, JSON.stringify(s)) : localStorage.removeItem(TOKEN_KEY); } catch (e) {}
};

async function call(path, { method = 'GET', body, token, userId } = {}) {
  const res = await fetch(path, {
    method,
    // Sesija ir HttpOnly sīkdatnē (pārlūks to pievieno pats). Authorization tiek sūtīts tikai vecajai sesijai no localStorage (pārcelšanai uz sīkdatni)
    headers: {
      'Content-Type': 'application/json',
      ...(typeof token === 'string' ? { Authorization: `Bearer ${token}` } : {}),
      ...(userId ? { 'x-sp-user': String(userId) } : {}), // serveris noraida, ja sīkdatne jau pieder citam lietotājam
    },
    credentials: 'same-origin',
    body: body ? JSON.stringify(body) : undefined,
    keepalive: method === 'PUT',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || 'Servera kļūda');
    err.status = res.status;
    err.code = json.code;
    if (typeof json.remaining === 'number') err.remaining = json.remaining;
    // Šī cilne rāda citu lietotāju nekā sesija: pilna pārlāde iztīra atmiņu un ielādē pareizo kontu
    if (json.code === 'USER_MISMATCH') window.location.reload();
    throw err;
  }
  return json;
}

export function AppProvider({ children }) {
  const [status, setStatus] = useState('loading'); // loading | guest | ready
  const [user, setUser] = useState(null);
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState(''); // piem. "serveris restartēts"
  const [saveError, setSaveError] = useState(''); // piem. bezmaksas plāna limits
  const [config, setConfig] = useState({ email: false, payments: false, premiumPrice: '', aiTokensFree: 200000, aiTokensPremium: 1000000 });
  const [aiUsage, setAiUsage] = useState(null); // { used, limit, percent, resetsAt } — šodien izmantotie AI tokeni (josla)
  const tokenRef = useRef(null);
  const saveTimer = useRef(null);
  const pending = useRef(null);
  const versionRef = useRef(0); // datu versija, ko pēdējo reizi apstiprināja serveris
  const saving = useRef(false); // vienlaicīgi ceļā tikai viens saglabāšanas pieprasījums
  const flushRef = useRef(null);
  const userIdRef = useRef(null); // kura lietotāja dati šobrīd ir atmiņā
  const epochRef = useRef(0); // pieaug pie katras pieslēgšanās un atslēgšanās; vecu pieprasījumu atbildes ignorē
  const [dataGen, setDataGen] = useState(0); // datu paaudze: pieaug pēc "Notīrīt datus"
  const dataGenRef = useRef(0);

  // Pieprasījums šīs cilnes lietotāja vārdā
  const authCall = useCallback((path, opts = {}) => call(path, { ...opts, token: tokenRef.current, userId: userIdRef.current }), []);
  const isActiveUser = useCallback((id) => userIdRef.current === id, []);

  // Jauna sesija vai atslēgšanās: nekas no iepriekšējā lietotāja nedrīkst tikt nosūtīts nākamā vārdā
  const resetSaving = useCallback(() => {
    epochRef.current += 1;
    clearTimeout(saveTimer.current);
    pending.current = null;
    saving.current = false;
  }, []);

  const signOutLocal = useCallback((msg = '') => {
    resetSaving();
    userIdRef.current = null;
    tokenRef.current = null;
    writeSession(null);
    setUser(null);
    setData(null);
    setAiUsage(null);
    setNotice(msg);
    setStatus('guest');
  }, [resetSaving]);

  // Sākumā: pārbaudām, vai saglabātā sesija vēl der šim servera palaišanas reizei
  useEffect(() => {
    // s.hint: iepriekš pieslēdzies šajā pārlūkā (sesija ir sīkdatnē); s.token: vecā sesija, ko serveris pārceļ uz sīkdatni
    const s = readSession();
    if (!s?.token && !s?.hint) { setStatus('guest'); return; }
    call('/api/me', { token: s.token })
      .then((r) => {
        tokenRef.current = true;
        userIdRef.current = r.user.id;
        if (s.token) writeSession({ hint: true }); // žetons vairs nav pieejams JavaScript
        setUser(r.user);
        setData(withDefaults(r.data));
        versionRef.current = r.dataVersion ?? 0;
        setStatus('ready');
      })
      .catch((e) => {
        signOutLocal(e.status === 401 ? 'Sesija beigusies. Lūdzu, pieslēdzies vēlreiz.' : '');
      });
  }, [signOutLocal]);

  // Dati tika saglabāti citā ierīcē/cilnē (409 STALE_DATA): ielādē jaunāko versiju no servera.
  // Šīs ierīces nesaglabātās izmaiņas tiek atmestas, un lietotājs par to tiek informēts.
  const reloadLatest = useCallback(async () => {
    pending.current = null;
    clearTimeout(saveTimer.current);
    const epoch = epochRef.current;
    try {
      const r = await authCall('/api/me');
      if (epoch !== epochRef.current) return;
      setUser(r.user);
      setData(withDefaults(r.data));
      versionRef.current = r.dataVersion ?? 0;
      setSaveError('Dati tika atjaunināti citā ierīcē; pārlādēju jaunāko versiju. Pēdējās izmaiņas šajā ierīcē netika saglabātas.');
    } catch (e) {
      if (epoch !== epochRef.current) return;
      if (e.status === 401) signOutLocal('Sesija beigusies. Lūdzu, pieslēdzies vēlreiz.');
      else setSaveError(e.message || 'Izmaiņas neizdevās saglabāt');
    }
  }, [authCall, signOutLocal]);

  // Saglabāšana pa vienam pieprasījumam: nākamais gaida, kamēr iepriekšējais pabeigts un versija atjaunota,
  // tāpēc divi ātri secīgi saglabājumi no vienas cilnes neizraisa viltus konfliktu.
  // force: lapas aizvēršana. Sūta arī tad, ja iepriekšējais vēl ceļā (tā versija tad būs par 1 lielāka).
  const flush = useCallback(({ force = false } = {}) => {
    clearTimeout(saveTimer.current);
    if (!pending.current || !tokenRef.current) return;
    if (saving.current && !force) return; // iepriekšējam beidzoties, nosūtīs atkal (skat. finally)
    const body = { data: pending.current, version: versionRef.current + (force && saving.current ? 1 : 0) };
    pending.current = null;
    saving.current = true;
    const epoch = epochRef.current;
    authCall('/api/me/data', { method: 'PUT', body })
      .then((r) => { if (epoch === epochRef.current) { versionRef.current = r.version; setSaveError(''); } })
      .catch(async (e) => {
        if (epoch !== epochRef.current) return;
        if (e.status === 401) signOutLocal('Sesija beigusies. Lūdzu, pieslēdzies vēlreiz.');
        else if (e.code === 'STALE_DATA') await reloadLatest();
        else setSaveError(e.message || 'Izmaiņas neizdevās saglabāt');
      })
      .finally(() => {
        if (epoch !== epochRef.current) return;
        saving.current = false;
        if (pending.current) flushRef.current?.();
      });
  }, [authCall, signOutLocal, reloadLatest]);
  flushRef.current = flush;

  useEffect(() => {
    const onHide = () => flush({ force: true });
    window.addEventListener('beforeunload', onHide);
    return () => window.removeEventListener('beforeunload', onHide);
  }, [flush]);

  // update((d) => ({ ...d, tasks: [...] })) — maina datus un saglabā serverī
  const ownerId = user?.id;
  const update = useCallback((fn, { activity = true } = {}) => {
    // Novēlota atbilde (piem., AI čats), kas sākta pirms konta maiņas vai "Notīrīt datus",
    // nedrīkst nonākt nākamā lietotāja vai notīrītajos datos
    if (ownerId !== userIdRef.current || dataGen !== dataGenRef.current) return;
    setData((prev) => {
      if (!prev) return prev;
      let next = fn(prev);
      if (activity) {
        const t = todayStr();
        if (!next.activity.includes(t)) next = { ...next, activity: [...next.activity, t].slice(-120) };
      }
      pending.current = next;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(flush, 350);
      return next;
    });
  }, [flush, ownerId, dataGen]);

  const startSession = (r) => {
    resetSaving();
    userIdRef.current = r.user.id;
    tokenRef.current = true;
    writeSession({ hint: true });
    setUser(r.user);
    setData(withDefaults(r.data));
    versionRef.current = r.dataVersion ?? 0;
    setNotice('');
    setStatus('ready');
  };

  const register = async (payload) => startSession(await call('/api/auth/register', { method: 'POST', body: payload }));
  const login = async (email, password) => startSession(await call('/api/auth/login', { method: 'POST', body: { email, password } }));

  // Pēc paša izrakstīšanās vai konta dzēšanas: iztīra pārlūku un paziņo pārējām cilnēm.
  // Ja sesija beidzas pati, to nedara, lai nepabeigtā simulācija paliek.
  const leave = (msg) => {
    signOutLocal(msg);
    clearUserBrowserData();
    try { localStorage.setItem(LOGOUT_KEY, String(Date.now())); } catch (e) {}
  };

  const logout = async () => {
    flush({ force: true });
    try {
      await authCall('/api/auth/logout', { method: 'POST' });
    } catch (e) {
      if (e.code === 'USER_MISMATCH') return; // pieslēdzies cits konts: lapa jau pārlādējas
      // Servera sesija un sīkdatne vēl ir derīgas, tāpēc nedrīkst izlikties, ka lietotājs ir izrakstījies.
      // Logs, nevis lapas paziņojums: "Iziet" ir arī lapās, kur paziņojumu joslas nav.
      window.alert('Izrakstīties neizdevās, tu vēl esi pieslēdzies. Pārbaudi internetu un spied "Iziet" vēlreiz.');
      return;
    }
    leave('');
  };

  // Cita cilne izrakstījās: arī šī atslēdzas un vēlreiz iztīra, ko pati paspēja ierakstīt
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== LOGOUT_KEY || !userIdRef.current) return;
      signOutLocal('');
      clearUserBrowserData();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [signOutLocal]);

  const saveProfile = async (profile) => {
    const r = await authCall('/api/me', { method: 'PATCH', body: { profile } });
    setUser(r.user);
  };

  const deleteAccount = async () => {
    await authCall('/api/me', { method: 'DELETE' });
    leave('Konts dzēsts.');
  };

  // "Notīrīt datus": serveris visu dzēš vienā transakcijā. Ja atbilde pazūd, bet serveris jau notīrīja,
  // nākamā saglabāšana saņem 409 un ielādē tukšos datus.
  const clearData = async () => {
    const epoch = epochRef.current;
    clearTimeout(saveTimer.current); // gaidošās izmaiņas pēc veiksmes atmet, pēc kļūdas nosūta
    let r;
    try {
      r = await authCall('/api/me/clear-data', { method: 'POST' });
    } catch (e) {
      flushRef.current?.();
      throw e;
    }
    if (epoch !== epochRef.current) return; // pa to laiku nomainījies konts
    resetSaving(); // vecas saglabāšanas un to atbildes vairs neņem vērā
    versionRef.current = r.dataVersion;
    dataGenRef.current += 1;
    setDataGen(dataGenRef.current);
    clearStudyDrafts();
    setData(emptyClientData());
    setSaveError('');
  };

  // AI piekrišana (datu nosūtīšana uz DeepSeek): true -> piekrīt, false -> atsauc
  const setAiConsent = async (given) => {
    const r = await authCall('/api/me/ai-consent', { method: given ? 'POST' : 'DELETE' });
    setUser((u) => (u ? { ...u, aiConsentAt: r.aiConsentAt } : u));
  };

  // Lejupielādē visus lietotāja datus JSON failā
  const exportData = async () => {
    flush();
    const r = await authCall('/api/me/export');
    const blob = new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `study-pilot-dati-${r.exportedAt.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // AI tokenu josla: ielādē lietojumu pēc pieslēgšanās un atjauno pēc katra AI izsaukuma (arī tad, ja tas noraidīts limita dēļ)
  const loadAiUsage = useCallback(() => {
    if (!tokenRef.current) return;
    const epoch = epochRef.current;
    authCall('/api/ai/usage').then((r) => { if (epoch === epochRef.current) setAiUsage(r); }).catch(() => {});
  }, [authCall]);
  useEffect(() => { if (status === 'ready') loadAiUsage(); }, [status, loadAiUsage]);

  const AI_PATH = /^\/api\/(ai\/tutor|study\/generate|quiz\/generate|exams\/ai-grade)/;
  const api = useCallback(async (path, opts = {}) => {
    try {
      return await authCall(path, opts);
    } finally {
      if (AI_PATH.test(path)) loadAiUsage();
    }
  }, [authCall, loadAiUsage]);

  // Pārlādē lietotāja stāvokli no servera (pēc e-pasta apstiprināšanas, Premium iegādes u.c.)
  const refreshUser = useCallback(async () => {
    if (!tokenRef.current) return null;
    const epoch = epochRef.current;
    const r = await authCall('/api/me');
    if (epoch !== epochRef.current) return null;
    setUser(r.user);
    return r.user;
  }, [authCall]);

  // Paroles maiņa: serveris izbeidz visas sesijas un iedod jaunu žetonu
  const changePassword = async (current, password) => {
    const r = await authCall('/api/me/password', { method: 'POST', body: { current, password } });
    tokenRef.current = true; // jaunā sesija jau ir sīkdatnē
    setUser(r.user);
  };

  useEffect(() => {
    call('/api/config').then(setConfig).catch(() => {});
  }, []);

  return (
    <AppContext.Provider value={{ status, user, data, notice, saveError, setSaveError, config, aiUsage, update, register, login, logout, saveProfile, deleteAccount, clearData, setAiConsent, exportData, api, refreshUser, changePassword, isActiveUser }}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => useContext(AppContext);

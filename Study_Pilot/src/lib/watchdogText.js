// Watchdog teksta palīgi (bez datubāzes un tīkla, tāpēc testējami).
// Kļūdu teksts var saturēt personas datus (e-pastus, žetonus, ID), tāpēc pirms glabāšanas, sūtīšanas uz Telegram
// vai uz AI tas vienmēr tiek notīrīts.
import crypto from 'crypto';

const RULES = [
  // Lokālā daļa ierobežota (64), lai garš teksts bez @ neradītu kvadrātisku izpildes laiku
  [/[\w.+-]{1,64}@[\w-]{1,63}(\.[\w-]{1,63}){1,8}/g, '<e-pasts>'],
  [/\beyJ[\w-]{8,}\.[\w-]{8,}(\.[\w-]*)?/g, '<jwt>'],
  [/\b\d{6,}:[A-Za-z0-9_-]{30,}\b/g, '<telegram-žetons>'],
  [/\b(cus|sub|evt|pi|cs|in|ch|pm|price|prod|seti|src)_[A-Za-z0-9]{6,}\b/g, '<stripe-id>'],
  [/\bBearer\s+[\w.~+/=-]{8,}/gi, 'Bearer <slepens>'],
  [/\b(sk|pk|rk|whsec)_(live|test)?_?[A-Za-z0-9]{8,}\b/g, '<atslēga>'],
  [/\b(sp_session|session|token|password|parole|api[_-]?key|secret|authorization)(["']?)\s*[=:]\s*["']?[^\s,;&"']+["']?/gi, '$1$2=<slepens>'],
  [/postgres(ql)?:\/\/[^\s'"]+/gi, 'postgres://<savienojums>'],
  [/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>'],
  [/\b[0-9a-f]{32,}\b/gi, '<hash>'],
  [/\b\d{6}-?\d{5}\b/g, '<pers.kods>'],
  [/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi, '<ip>'],
  // Lietotāja ievadītas vērtības datubāzes un JSON kļūdās: invalid input syntax ...: "vērtība", Unexpected token ... "fragments"
  [/((?:syntax|token|JSON|value)[^:"\n]{0,60}):\s*"[^"\n]*"/gi, '$1: "<vērtība>"'],
  // JSON.parse forma: Unexpected token 'h', "hello secr"... is not valid JSON
  [/,?\s*"[^"\n]*"(\.\.\.)?(?= is not valid JSON)/gi, ' "<vērtība>"'],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '<ip>'],
];

export function sanitize(text, max = 1500) {
  // Ievade tiek apcirpta PIRMS izteiksmēm: garš lietotāja teksts nedrīkst bloķēt notikumu cilpu
  let s = String(text ?? '').slice(0, max * 4);
  for (const [re, to] of RULES) s = s.replace(re, to);
  // Ceļi uz mapēm: paliek tikai projekta relatīvā daļa
  s = s.replace(/[A-Za-z]:\\(?:[^\\\s'"()]+\\)*?(src|scripts|node_modules|\.next)\\/g, '$1/').replace(/\/(?:[^/\s'"()]+\/)*?(src|scripts|node_modules|\.next)\//g, '$1/');
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

// Stekā paturam tikai pirmās rindas (kļūdas vieta); tās pašas notīrām
export function cleanStack(stack, lines = 8) {
  if (!stack) return '';
  // Windows ceļu atdalītāji tiek vienādoti, lai tā pati kļūda dotu vienādu pirkstu nospiedumu jebkurā sistēmā
  return sanitize(String(stack).split('\n').slice(0, lines).join('\n'), 1800).replace(/\\/g, '/');
}

// Vienāda kļūda = vienāds pirkstu nospiedums (skaitļi un ID tekstā netiek ņemti vērā)
export function fingerprint(source, message, stack = '') {
  const norm = String(message || '').replace(/\d+/g, '#').replace(/<[^>]+>/g, '').slice(0, 200);
  const frame = (String(stack).split('\n').find((l) => /\bat\b/.test(l) && !/node_modules|node:internal/.test(l)) || '').replace(/[:\d]+\)?$/g, '').trim();
  return crypto.createHash('sha1').update(`${source}|${norm}|${frame}`).digest('hex').slice(0, 16);
}

// Kļūdas, ko nelabo ar kodu (infrastruktūra, konfigurācija, ārēji pakalpojumi): tām fixer netiek palaists
export function isCodeBug(source, message = '') {
  if (!/^(api|server|client)/.test(source) || /^server:(db-pool|uncaughtException)/.test(source)) return false;
  return !/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|ECONNRESET|timeout|Connection terminated|password authentication|too many clients|ENOSPC|out of memory|Insufficient Balance/i.test(message);
}

// Īss skaidrojums, ja AI nav pieejams: cilvēkam saprotams teksts pēc kļūdas veida
export function fallbackExplanation(source, message = '') {
  if (/^health:db/.test(source)) return 'Lietotne nevar sasniegt datubāzi. Lietotāji nevar pieslēgties un saglabāt datus.';
  if (/^health:ai/.test(source)) return 'Ar AI pakalpojumu (DeepSeek) ir problēma: skolotājs, testu ģenerators un darbu vērtēšana var nestrādāt.';
  if (/^health:/.test(source)) return 'Servera pašpārbaude ir atradusi problēmu. Detaļas ir tekstā zemāk.';
  if (/^ai/.test(source)) return 'AI pieprasījums neizdevās. Lietotājs saņēma ziņu, ka skolotājs šobrīd nav pieejams.';
  if (/^billing|stripe/.test(source)) return 'Ar maksājumu sistēmu (Stripe) ir problēma. Premium aktivizēšana var kavēties.';
  if (/^email/.test(source)) return 'E-pasts netika nosūtīts. Lietotājs var nesaņemt apstiprinājuma vai paroles atjaunošanas vēstuli.';
  return 'Lietotnes servera daļā radās negaidīta kļūda. Kāds lietotājs, iespējams, redzēja "Servera kļūda".';
}

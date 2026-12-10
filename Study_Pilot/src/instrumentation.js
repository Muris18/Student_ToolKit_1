// Next.js ielādē šo failu servera startā. Šeit ieslēdzam watchdog un ķeram visas nenoķertās pieprasījumu kļūdas
// (gan Pages API, gan lapas). Klienta un edge vide netiek skarta.
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startWatchdog } = await import('./server/watchdog');
    startWatchdog();
  }
}

// Izsaucas, kad pieprasījuma apstrādē radās neapstrādāta kļūda
export async function onRequestError(err, request, context) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Klienta kļūdas (nederīgs JSON, par lielu pieprasījums) nav servera kļūdas: tās netiek ziņotas
  if (err?.statusCode < 500 || /^(Invalid JSON|Body exceeded|Request body)/i.test(err?.message || '')) return;
  try {
    const { reportError } = await import('./server/watchdog');
    // Avots ir maršruta veidne (piem. /api/rooms/[code]/answer), nevis īstais ceļš: tajā nav ID, istabu kodu vai e-pastu,
    // un atšķirīgu avotu skaits ir ierobežots ar maršrutu skaitu. Ja veidnes nav, ņemam tikai pirmo segmentu.
    const template = String(context?.routePath || '').split('?')[0];
    const raw = template || String(request?.path || '').split('?')[0].split('/').filter(Boolean).slice(0, 2).join('/');
    const segs = raw.split('/').filter(Boolean);
    const isApi = segs[0] === 'api';
    const where = (template ? segs.slice(isApi ? 1 : 0) : segs.slice(isApi ? 1 : 0, isApi ? 2 : 1)).join('/');
    await reportError(`${isApi ? 'api' : 'server'}:${where || 'sakums'}`, err);
  } catch { /* watchdog nekad nedrīkst traucēt pieprasījumu */ }
}

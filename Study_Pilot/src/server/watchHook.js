// Viegls ieejas punkts watchdog ziņošanai no jebkura servera moduļa (db, ai, email, stripe, API apstrādātāji).
// Watchdog pats importē db un ai, tāpēc šeit tas tiek ielādēts tikai pēc pieprasījuma, lai nebūtu cikliskas atkarības.
// Nekad neizmet kļūdu un negaida rezultātu.
export const watchLater = (source, err, opts) => {
  import('./watchdog').then((m) => m.watch(source, err, opts)).catch(() => {});
};

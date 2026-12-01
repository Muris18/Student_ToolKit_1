import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Card from '../../components/Card';
import { useApp } from '../../lib/AppContext';

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const BAR = (pct) => (pct >= 80 ? 'bg-emerald-500' : pct >= 50 ? 'bg-amber-500' : 'bg-rose-500');
const PER_SUBJECT = 3;

// Progress pa tēmām sākumlapā: katrā priekšmetā vājākās izmēģinātās tēmas. Pilnā karte ir lapā "Progress".
export default function TopicProgress() {
  const { user, api, data } = useApp();
  const grade = user.profile.level === 'klase' && user.profile.grade === 9 ? 9 : 12;
  const [subjects, setSubjects] = useState(null);
  const [error, setError] = useState('');
  const attempts = (data.examAttempts || []).length;

  useEffect(() => {
    let alive = true;
    setError('');
    api(`/api/progress/topics?grade=${grade}`)
      .then((r) => { if (alive) setSubjects(r.subjects); })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [api, grade, attempts]);

  const tried = (subjects || []).filter((s) => s.attempted > 0).slice(0, 3);

  return (
    <Card
      title="📊 Progress pa tēmām"
      subtitle={`${grade}. klases eksāmenu uzdevumi, vājākās tēmas pirmās`}
      action={<Link href="/progress" className="inline-flex items-center mobile:min-h-11 text-sm font-semibold text-accent hover:underline">Visas tēmas<span aria-hidden="true">&nbsp;→</span></Link>}
    >
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      {!subjects && !error && <p className="text-sm text-slate-500" role="status">Ielādē…</p>}
      {subjects && tried.length === 0 && (
        <p className="text-sm text-slate-500">
          Vēl nav datu. <Link href="/exams" className="font-semibold text-accent hover:underline">Atrisini kādu eksāmena uzdevumu</Link>, un šeit redzēsi, kuras tēmas jāatkārto.
        </p>
      )}
      <div className="space-y-5">
        {tried.map((s) => (
          <section key={s.subject} aria-label={cap(s.subject)}>
            <h4 className="text-sm font-semibold text-slate-900 mb-2">{cap(s.subject)}</h4>
            <ul className="space-y-3">
              {s.topics.filter((t) => t.attempted > 0).slice(0, PER_SUBJECT).map((t) => (
                <li key={t.name}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="text-slate-700 min-w-0 break-words">{cap(t.name)}</span>
                    <span className="font-semibold text-slate-900 tabular-nums shrink-0">{t.pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-label={`${t.name}: pareizi ${t.pct}% no ${t.attempted}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={t.pct}>
                    <div className={`h-full rounded-full ${BAR(t.pct)}`} style={{ width: `${t.pct}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Card>
  );
}

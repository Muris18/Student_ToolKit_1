import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Card from '../../components/Card';
import { useApp } from '../../lib/AppContext';
import { todayStr, fmtDate, toDateStr } from '../../lib/helpers';
import { openSimulations, resumeItems } from '../../lib/resume';

// "Turpini, kur apstājies". Ja nav ko turpināt (jauns lietotājs), karti nerāda.
export default function ContinueCard() {
  const { user, data, api } = useApp();
  const [lastExam, setLastExam] = useState(null);
  const [sims, setSims] = useState([]);
  const attempts = (data.examAttempts || []).length;

  useEffect(() => {
    let alive = true;
    // Ja ielāde neizdodas, karte rāda pārējās darbības; eksāmenus var atvērt no izvēlnes
    api('/api/progress/last').then((r) => { if (alive) setLastExam(r.lastExam); }).catch(() => {});
    return () => { alive = false; };
  }, [api, attempts]);

  useEffect(() => {
    try { setSims(openSimulations(user.id, window.localStorage)); } catch (e) {}
  }, [user.id]);

  const items = resumeItems({ data, lastExam, sims, today: todayStr() });
  if (!items.length) return null;

  return (
    <Card title="▶ Turpini, kur apstājies">
      <ul className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {items.map((item) => (
          <li key={item.kind} className="min-w-0">
            <Link href={item.href} className="block h-full p-4 rounded-2xl border border-slate-200 bg-white hover:border-indigo-400 transition-colors">
              <span className="block text-xs text-slate-500">{item.detail}{item.at ? ` · ${fmtDate(toDateStr(new Date(item.at)))}` : ''}</span>
              <span className="block text-sm font-semibold text-slate-900 mt-1 break-words">{item.title}</span>
              <span className="block text-xs font-semibold text-accent mt-2">Turpināt<span aria-hidden="true">&nbsp;→</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

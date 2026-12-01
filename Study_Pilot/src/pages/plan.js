import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AppShell, { PageHeader, EmptyState } from '../components/AppShell';
import Card from '../components/Card';
import Button from '../components/Button';
import { useExamDates } from '../features/dashboard/ExamDates';
import { useApp } from '../lib/AppContext';
import { fmtDate } from '../lib/helpers';
import { examName, daysLeftText, rigaToday, daysBetween } from '../lib/examDates';
import { buildPlan } from '../lib/studyPlan';

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const keyOf = (x) => `${x.grade}|${x.subject}`;
const SHOWN_WEEKS = 6;
const LEVEL = {
  weak: { dot: 'bg-rose-500', label: 'Jāatkārto' },
  mid: { dot: 'bg-amber-500', label: 'Gandrīz' },
  few: { dot: 'bg-slate-400', label: 'Par maz datu' },
  none: { dot: 'bg-slate-300', label: 'Nav mēģināts' },
  good: { dot: 'bg-emerald-500', label: 'Labi' },
};

function Topics({ exam }) {
  const { api, data } = useApp();
  const [topics, setTopics] = useState(null);
  const [error, setError] = useState('');
  const [all, setAll] = useState(false);
  const attempts = (data.examAttempts || []).length;

  useEffect(() => {
    let alive = true;
    setError('');
    api(`/api/progress/topics?grade=${exam.grade}`)
      .then((r) => { if (alive) setTopics(r.subjects.find((s) => s.subject === exam.subject)?.topics || []); })
      .catch((e) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [api, exam.grade, exam.subject, attempts]);

  if (error) return <Card><p className="text-sm text-rose-700" role="alert">{error}</p></Card>;
  if (!topics) return <Card><p className="text-sm text-slate-500" role="status">Sastāda plānu…</p></Card>;

  const today = rigaToday();
  const plan = buildPlan({ topics, today, examDate: exam.date });
  const days = daysBetween(today, exam.date);

  if (!plan.weeks.length) {
    return <Card><p className="text-sm text-slate-600">{days === 0 ? 'Eksāmens ir šodien. Veiksmi!' : 'Šī eksāmena datums ir pagājis. Nomaini to sākumlapā.'}</p></Card>;
  }
  if (!topics.length) return <Card><p className="text-sm text-slate-600">Šim eksāmenam vēl nav uzdevumu, no kuriem sastādīt plānu.</p></Card>;

  const weeks = all ? plan.weeks : plan.weeks.slice(0, SHOWN_WEEKS);

  return (
    <Card title={examName(exam)} subtitle={`${cap(daysLeftText(days))} · ${fmtDate(exam.date)}`}>
      <p className="text-sm text-slate-600 mb-4">
        Plāns sākas no šodienas un mainās pēc taviem rezultātiem: vājākās tēmas ir pirmās.
        {topics.every((t) => t.attempted === 0) && ' Pagaidām rezultātu nav, tāpēc pirmās ir tēmas ar visvairāk uzdevumiem.'}
      </p>
      {plan.crowded && <p className="text-sm text-slate-800 p-3 mb-4 rounded-xl bg-amber-50 border border-amber-200">Līdz eksāmenam laika ir maz: sāc ar nedēļas pirmajām tēmām.</p>}
      <ol className="space-y-3">
        {weeks.map((w, i) => (
          <li key={w.from} className={`p-4 rounded-2xl border ${i === 0 ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
            <h4 className="text-sm font-semibold text-slate-900">
              {i === 0 ? 'Šīs 7 dienas' : `${i + 1}. nedēļa`}
              <span className="font-normal text-slate-500"> · {fmtDate(w.from)}{w.to !== w.from ? ` – ${fmtDate(w.to)}` : ''}</span>
            </h4>
            {w.kind === 'review' ? (
              <p className="text-sm text-slate-700 mt-2">Atkārtošana: izpildi pilnu eksāmena simulāciju un pārskati kļūdas testa režīmā.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {w.topics.map((t) => (
                  <li key={t.name} className="flex items-start gap-2 text-sm">
                    <i className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${LEVEL[t.level].dot}`} aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-slate-900 break-words mr-2">{cap(t.name)}</span>
                      <span className="text-xs text-slate-500">
                        {LEVEL[t.level].label}{t.attempted > 0 ? ` · ${t.correct}/${t.attempted} pareizi` : ''} · {t.total} uzd.{t.repeat ? ' · atkārtoti' : ''}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {i === 0 && (
              <p className="flex flex-wrap gap-x-5 mt-3">
                <Link href="/exams" className="inline-flex items-center py-2 mobile:min-h-11 text-sm font-semibold text-accent hover:underline">Risināt eksāmena uzdevumus</Link>
                <Link href="/exams?mode=quiz" className="inline-flex items-center py-2 mobile:min-h-11 text-sm font-semibold text-accent hover:underline">Trenēt kļūdas testā</Link>
              </p>
            )}
          </li>
        ))}
      </ol>
      {plan.weeks.length > SHOWN_WEEKS && (
        <Button variant="secondary" onClick={() => setAll((v) => !v)} aria-expanded={all} className="mt-4 mobile:min-h-11">
          {all ? 'Rādīt mazāk' : `Rādīt visu plānu (nedēļas: ${plan.weeks.length})`}
        </Button>
      )}
    </Card>
  );
}

function Plan() {
  const router = useRouter();
  const { dates, loadError, reload } = useExamDates();
  const today = rigaToday();
  const upcoming = (dates || []).filter((d) => d.date >= today);
  const wanted = `${router.query.grade}|${router.query.subject}`;
  const exam = upcoming.find((d) => keyOf(d) === wanted) || upcoming[0];
  const select = (d) => router.replace({ pathname: '/plan', query: { grade: d.grade, subject: d.subject } }, undefined, { shallow: true });

  return (
    <>
      <PageHeader title="🧭 Mans plāns līdz eksāmenam" subtitle="Ko mācīties katru nedēļu, balstoties uz taviem rezultātiem." />
      {loadError ? (
        <Card>
          <p className="text-sm text-rose-700 mb-3" role="alert">{loadError}</p>
          <Button variant="secondary" onClick={reload} className="mobile:min-h-11">Mēģināt vēlreiz</Button>
        </Card>
      ) : !dates ? (
        <Card><p className="text-sm text-slate-500" role="status">Ielādē…</p></Card>
      ) : !exam ? (
        <Card>
          <EmptyState icon="🧭" title="Vajag eksāmena datumu" text="Pievieno valsts eksāmena datumu, un šeit būs plāns pa nedēļām.">
            <Link href="/dashboard" className="inline-flex items-center py-2 mobile:min-h-11 text-sm font-semibold text-accent hover:underline">Pievienot datumu sākumlapā</Link>
          </EmptyState>
        </Card>
      ) : (
        <>
          {upcoming.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Eksāmens">
              {upcoming.map((d) => (
                <button key={keyOf(d)} type="button" aria-pressed={keyOf(d) === keyOf(exam)} onClick={() => select(d)} className={`px-3.5 py-2 mobile:min-h-11 rounded-xl border text-sm font-medium cursor-pointer ${keyOf(d) === keyOf(exam) ? 'bg-indigo-50 border-indigo-600 text-indigo-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}>{examName(d)}</button>
              ))}
            </div>
          )}
          <Topics key={keyOf(exam)} exam={exam} />
        </>
      )}
    </>
  );
}

export default function PlanPage() {
  return (
    <AppShell>
      <Plan />
    </AppShell>
  );
}

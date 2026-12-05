import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Card from '../../components/Card';
import Button from '../../components/Button';
import CountUp from '../../components/CountUp';
import SubjectManager from '../profile/SubjectManager';
import { useApp } from '../../lib/AppContext';
import { gradeLabel, upcoming, daysUntil, overallStats, subjectName, fmtDate } from '../../lib/helpers';
import { daysLeftText, examName, rigaToday, daysBetween } from '../../lib/examDates';

// examDates: valsts eksāmenu datumi (null, kamēr ielādē)
export default function DashboardMain({ examDates }) {
  const { user, data } = useApp();
  const router = useRouter();
  const p = user.profile;
  const nextExam = upcoming(data, { examsOnly: true, limit: 1 })[0];
  const today = rigaToday(); // valsts eksāmena dienas skaita pēc Latvijas datuma, tāpat kā serveris
  const nextStateExam = (examDates || []).find((e) => e.date >= today); // saraksts jau sakārtots pēc datuma
  const stats = overallStats(data);
  const isNew = data.subjects.length === 0;
  const [editingSubjects, setEditingSubjects] = useState(isNew);

  const steps = [
    { done: data.subjects.length > 0, label: 'Pievieno savus priekšmetus', href: '/profile' },
    { done: data.tasks.length > 0 || (examDates || []).length > 0, label: 'Ieliec pirmo termiņu plānotājā vai eksāmena datumu zemāk', href: '/planner' },
    { done: (data.examAttempts || []).length > 0, label: 'Izmēģini valsts eksāmena uzdevumu', href: '/exams' },
    { done: data.quizResults.length > 0, label: 'Izpildi pirmo testu (AI to sastāda pēc tavām kļūdām)', href: '/exams?mode=quiz' },
  ];
  const stepsDone = steps.filter((s) => s.done).length;

  let line = 'Sāc ar savu priekšmetu pievienošanu — tad vari plānot termiņus, krāt uzdevumus un veidot testus.';
  // Sveicienā rāda tuvāko: valsts eksāmenu vai plānotāja eksāmenu / pārbaudes darbu
  if (nextStateExam && (!nextExam || nextStateExam.date <= nextExam.dueDate)) {
    const n = daysBetween(today, nextStateExam.date);
    line = n === 0
      ? `Šodien eksāmens: ${examName(nextStateExam)}. Veiksmi!`
      : `Līdz eksāmenam (${examName(nextStateExam)}) ${daysLeftText(n)} (${fmtDate(nextStateExam.date)}).`;
  } else if (nextExam) {
    const n = daysUntil(nextExam.dueDate);
    line = n === 0
      ? `Šodien: ${nextExam.title} (${subjectName(data, nextExam.subjectId)}). Veiksmi!`
      : `Līdz "${nextExam.title}" ${daysLeftText(n)} (${fmtDate(nextExam.dueDate)}).`;
  } else if (!isNew) {
    // Kamēr datumi ielādējas (vai ielāde neizdevās), nesakām, ka eksāmenu nav
    line = examDates
      ? 'Nav ieplānotu eksāmenu. Pievieno eksāmena datumu zemāk, lai redzētu atskaiti.'
      : 'Šeit redzēsi, cik laika atlicis līdz tuvākajam eksāmenam.';
  }

  return (
    <div className="space-y-6">
      <div className="pilot-dashboard-hero rounded-3xl p-5 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <span className="sp-mono inline-block bg-indigo-50 text-indigo-700 text-[10.5px] font-semibold px-3 py-1.5 rounded-full border border-indigo-100">
            {gradeLabel(p)}{p.program ? ` · ${p.program}` : ''}{p.school ? ` · ${p.school}` : ''}
          </span>
          <h2 className="text-3xl md:text-4xl font-bold mt-4 text-slate-900">
            Čau, {p.firstName || 'draugs'}! 👋
          </h2>
          <p className="text-slate-500 mt-2 max-w-xl text-sm md:text-base">{line}</p>
          <p className="sp-mono text-accent text-[11px] mt-3">✦ Šodien viens solis tuvāk</p>
        </div>
        <div className="flex gap-3 pilot-dashboard-action shrink-0">
          <Button onClick={() => router.push(isNew ? '/profile' : '/exams')} className="px-5 py-2.5">
            {isNew ? 'Pievienot priekšmetus' : 'Sākt risināt'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {stepsDone < steps.length ? (
          <Card
            title={editingSubjects ? '📚 Kurus priekšmetus mācies?' : '🚀 Sākuma soļi'}
            subtitle={editingSubjects ? 'Izvēlies no ieteiktajiem vai ieraksti savu' : `${stepsDone} no ${steps.length} izdarīti`}
            className="md:col-span-2"
            action={editingSubjects && data.subjects.length > 0 && <Button onClick={() => setEditingSubjects(false)} className="text-xs py-1.5 px-3">Gatavs ✓</Button>}
          >
            {editingSubjects ? (
              <SubjectManager compact />
            ) : (
              <ul className="space-y-2">
                {steps.map((s) => (
                  <li key={s.label}>
                    <button type="button" onClick={() => router.push(s.href)} className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left text-sm transition-all cursor-pointer ${s.done ? 'border-emerald-200 bg-emerald-50/50 text-slate-400 line-through' : 'border-slate-100 bg-slate-50/70 text-slate-800 font-semibold hover:border-indigo-300'}`}>
                      <span className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[11px] ${s.done ? 'bg-emerald-600 text-white' : 'border-2 border-slate-300'}`}>{s.done ? '✓' : ''}</span>
                      {s.label}
                      {!s.done && <span className="ml-auto text-slate-400">→</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {/* Šeit, kamēr redzami sākuma soļi un trūkst priekšmetu vai datuma; vienmēr pieejams arī no profila */}
            {(isNew || examDates?.length === 0) && (
              <Link href="/start" className="inline-flex items-center mt-3 py-2 mobile:min-h-11 text-xs font-semibold text-accent hover:underline">Atvērt iestatīšanas ceļvedi<span aria-hidden="true">&nbsp;→</span></Link>
            )}
          </Card>
        ) : (
          <Card title="🗓️ Šī nedēļa" subtitle="Aktivitāte pēdējās 7 dienās" className="md:col-span-2">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100"><CountUp as="p" to={stats.activeThisWeek} className="text-2xl font-bold text-slate-800" /><p className="text-xs text-slate-500 mt-1">{stats.activeThisWeek === 1 ? 'aktīva diena' : 'aktīvas dienas'}</p></div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100"><CountUp as="p" to={stats.completed} className="text-2xl font-bold text-slate-800" /><p className="text-xs text-slate-500 mt-1">{stats.completed === 1 ? 'izpildīts darbs' : 'izpildīti darbi'}</p></div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100"><CountUp as="p" to={data.quizResults.length} className="text-2xl font-bold text-slate-800" /><p className="text-xs text-slate-500 mt-1">{data.quizResults.length === 1 ? 'pildīts tests' : 'pildīti testi'}</p></div>
            </div>
          </Card>
        )}

        <Card title="📊 Tavs progress" subtitle="Izpildīto darbu īpatsvars">
          <div className="flex flex-col items-center justify-center py-4">
            <div
              className="w-28 h-28 rounded-full flex items-center justify-center"
              style={{ background: `conic-gradient(rgb(var(--acc)) ${stats.progress * 3.6}deg, rgb(var(--s100)) 0deg)` }}
            >
              <div className="w-[5.5rem] h-[5.5rem] rounded-full bg-white flex items-center justify-center text-xl font-bold text-slate-800">
                <CountUp to={stats.progress} suffix="%" />
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-3 text-center">
              {stats.total ? `${stats.completed} no ${stats.total} termiņiem un uzdevumiem` : 'Vēl nav neviena termiņa vai uzdevuma'}
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}

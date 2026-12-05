import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AppShell, { PageHeader, inputCls, labelCls } from '../components/AppShell';
import Card from '../components/Card';
import Button from '../components/Button';
import SubjectManager from '../features/profile/SubjectManager';
import ExamDates, { useExamDates } from '../features/dashboard/ExamDates';
import { useApp } from '../lib/AppContext';

// Pirmās reizes ceļvedis: klase, priekšmeti, eksāmena datums. Katru soli var izlaist.
// Atsevišķu "pabeigts" atzīmi neglabā: katrs solis uzreiz saglabā savus datus, un ceļvedi var atvērt vēlreiz.
const STEPS = ['Klase', 'Priekšmeti', 'Eksāmena datums'];

function ClassStep({ onDone }) {
  const { user, saveProfile } = useApp();
  const [level, setLevel] = useState(user.profile.level);
  const [grade, setGrade] = useState(user.profile.grade);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const gradeOptions = level === 'klase' ? Array.from({ length: 12 }, (_, i) => i + 1) : [1, 2, 3, 4, 5, 6];
  // Atspējota poga zaudē fokusu, tāpēc pēc kļūdas to atdod atpakaļ
  useEffect(() => {
    if (error && !busy) document.getElementById('start-continue')?.focus();
  }, [error, busy]);
  const changeLevel = (next) => {
    if (next === level) return;
    setLevel(next);
    setGrade(next === 'klase' ? 12 : 1);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await saveProfile({ level, grade });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Card title="Kurā klasē mācies?" subtitle="Pēc tā iesakām priekšmetus un eksāmenus">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Kur tu mācies">
          {[{ id: 'klase', label: 'Skolā (klase)' }, { id: 'kurss', label: 'Kurss' }].map((o) => (
            <button key={o.id} type="button" aria-pressed={level === o.id} onClick={() => changeLevel(o.id)} className={`p-3 mobile:min-h-11 rounded-xl border text-left text-sm font-medium transition-colors cursor-pointer ${level === o.id ? 'bg-indigo-50 border-indigo-600 text-indigo-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'}`}>{o.label}</button>
          ))}
        </div>
        <div className="sm:max-w-xs">
          <label className={labelCls} htmlFor="start-grade">{level === 'klase' ? 'Klase' : 'Kurss'}</label>
          <select id="start-grade" value={grade} onChange={(e) => setGrade(Number(e.target.value))} className={inputCls}>
            {gradeOptions.map((n) => <option key={n} value={n}>{n}. {level === 'klase' ? 'klase' : 'kurss'}</option>)}
          </select>
        </div>
        {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        <div className="flex justify-end">
          <Button id="start-continue" type="submit" disabled={busy} className="mobile:min-h-11">{busy ? 'Saglabā…' : 'Turpināt'}</Button>
        </div>
      </form>
    </Card>
  );
}

function SubjectsStep() {
  return (
    <Card title="Kurus priekšmetus mācies?" subtitle="Izvēlies no ieteiktajiem vai ieraksti savu">
      <SubjectManager compact />
    </Card>
  );
}

// Datumus ielādē tikai šajā solī, kad klase jau saglabāta (skolēna klases eksāmeni sarakstā pirmie)
function ExamStep() {
  const exams = useExamDates();
  return <ExamDates exams={exams} />;
}

function Guide() {
  const { data } = useApp();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const heading = useRef(null);
  const moved = useRef(false);

  // Pārejot uz citu soli, fokuss iet uz soļa virsrakstu (tastatūrai un ekrāna lasītājam)
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [step]);
  const go = (n) => { moved.current = true; setStep(n); };

  // Ierakstīts priekšmets vai datums, kas nav pievienots, pārejot pazustu
  const body = useRef(null);
  const mayLeave = () => {
    const typed = [...(body.current?.querySelectorAll('input') || [])].some((i) => i.value.trim() !== '');
    return !typed || window.confirm('Ievadītais vēl nav pievienots. Doties tālāk bez tā?');
  };

  const last = step === STEPS.length - 1;
  const next = () => {
    if (step > 0 && !mayLeave()) return; // klases soli saglabā tikai "Turpināt"; izlaižot nekas nav jājautā
    if (last) router.push('/dashboard');
    else go(step + 1);
  };
  const back = () => { if (mayLeave()) go(step - 1); };

  return (
    <>
      <PageHeader title="Sagatavosim tavu paneli" subtitle="Trīs īsi soļi. Visu var izlaist un mainīt vēlāk.">
        <Link href="/dashboard" onClick={(e) => { if (step > 0 && !mayLeave()) e.preventDefault(); }} className="inline-flex items-center mobile:min-h-11 text-sm font-semibold text-accent hover:underline py-2">Izlaist ceļvedi</Link>
      </PageHeader>
      <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold text-slate-600">
        {step + 1}. solis no {STEPS.length}: {STEPS[step]}
      </h2>

      <div ref={body}>
        {step === 0 && <ClassStep onDone={() => go(1)} />}
        {step === 1 && <SubjectsStep />}
        {step === 2 && <ExamStep />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {step > 0 ? <Button variant="ghost" onClick={back} className="mobile:min-h-11">Atpakaļ</Button> : <span />}
        {step === 0 && <Button variant="ghost" onClick={next} className="mobile:min-h-11">Izlaist šo soli</Button>}
        {step === 1 && (data.subjects.length > 0
          ? <Button onClick={next} className="mobile:min-h-11">Turpināt</Button>
          : <Button variant="ghost" onClick={next} className="mobile:min-h-11">Izlaist šo soli</Button>)}
        {last && <Button onClick={next} className="mobile:min-h-11">Uz manu paneli</Button>}
      </div>
    </>
  );
}

// AppShell rāda saturu tikai pieslēgtam lietotājam
export default function StartPage() {
  return (
    <AppShell>
      <Guide />
    </AppShell>
  );
}

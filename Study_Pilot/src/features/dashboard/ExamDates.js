import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Card from '../../components/Card';
import Button from '../../components/Button';
import { inputCls, labelCls } from '../../components/AppShell';
import { useApp } from '../../lib/AppContext';
import { fmtDate } from '../../lib/helpers';
import { daysLeftText, examName, rigaToday, lastAllowedDate, daysBetween } from '../../lib/examDates';

const keyOf = (x) => `${x.grade}|${x.subject}`;

// Valsts eksāmenu datumi no servera. Ielādē vienreiz sākumlapā, lai karte un sveiciens rāda to pašu.
export function useExamDates() {
  const { api } = useApp();
  const [state, setState] = useState({ dates: null, options: [] }); // dates: null = vēl ielādē
  const [loadError, setLoadError] = useState('');

  const load = useCallback(() => {
    setLoadError('');
    api('/api/me/exam-dates').then(setState).catch((e) => setLoadError(e.message));
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const change = useCallback(async (method, body) => {
    const r = await api('/api/me/exam-dates', { method, body });
    setState((s) => ({ ...s, dates: r.dates }));
  }, [api]);

  return {
    dates: state.dates,
    options: state.options,
    loadError,
    reload: load,
    save: (exam, date) => change('PUT', { subject: exam.subject, grade: exam.grade, date }),
    remove: (exam) => change('DELETE', { subject: exam.subject, grade: exam.grade }),
  };
}

export default function ExamDates({ exams }) {
  const { user } = useApp();
  const { dates, options, loadError, reload, save, remove } = exams;
  const [selected, setSelected] = useState('');
  const [newDate, setNewDate] = useState('');
  const [editing, setEditing] = useState(null); // { key, date }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [focusId, setFocusId] = useState(null); // kur atgriezt fokusu, kad pogas vai forma pazūd

  // Gaida, kamēr beidzas saglabāšana, jo atspējotu pogu nevar fokusēt
  useEffect(() => {
    if (!focusId || busy) return;
    (document.getElementById(focusId) || document.getElementById('exam-list'))?.focus();
    setFocusId(null);
  }, [focusId, busy]);

  const today = rigaToday();
  const limits = { min: today, max: lastAllowedDate(today) };
  // Vēl nepievienotie eksāmeni; skolēna klases eksāmeni sarakstā pirmie
  const free = options
    .filter((o) => !(dates || []).some((d) => keyOf(d) === keyOf(o)))
    .sort((a, b) => Number(b.grade === user.profile.grade) - Number(a.grade === user.profile.grade));
  const current = free.find((o) => keyOf(o) === selected) || free[0];

  const run = async (fn) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (e) { setError(e.message); }
    setBusy(false);
  };
  const add = (e) => {
    e.preventDefault();
    if (current && newDate) run(async () => { await save(current, newDate); setNewDate(''); setSelected(''); setFocusId('exam-pick'); });
  };
  const saveEdit = (e, exam) => {
    e.preventDefault();
    run(async () => { await save(exam, editing.date); setEditing(null); setFocusId(`exam-edit-${keyOf(exam)}`); });
  };
  const cancelEdit = () => {
    setFocusId(`exam-edit-${editing.key}`);
    setEditing(null);
  };

  return (
    <Card title="🎓 Mani eksāmeni" subtitle="Valsts eksāmeni, kuriem gatavojies, un atlikušās dienas">
      {loadError ? (
        <div className="space-y-3">
          <p className="text-sm text-rose-700" role="alert">{loadError}</p>
          <Button variant="secondary" onClick={reload} className="text-xs py-1.5 px-3 mobile:min-h-11">Mēģināt vēlreiz</Button>
        </div>
      ) : !dates ? (
        <p className="text-sm text-slate-400" role="status">Ielādē…</p>
      ) : (
        <div id="exam-list" tabIndex={-1} className="space-y-4">
          {dates.length === 0 && <p className="text-sm text-slate-500">Pievieno sava eksāmena datumu, un šeit redzēsi, cik dienu atlicis.</p>}

          {dates.length > 0 && (
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {dates.map((exam) => {
                const n = daysBetween(today, exam.date);
                const key = keyOf(exam);
                const isEditing = editing?.key === key;
                return (
                  <li key={key} className="p-4 rounded-2xl border border-slate-200 bg-white">
                    <p className="text-sm font-semibold text-slate-900">{examName(exam)}</p>
                    <p className="text-xl font-bold text-slate-800 mt-1 first-letter:uppercase">{daysLeftText(n)}</p>
                    <p className="text-xs text-slate-500">{fmtDate(exam.date)}</p>
                    {n > 0 && !isEditing && (
                      <Link href={{ pathname: '/plan', query: { grade: exam.grade, subject: exam.subject } }} className="inline-flex items-center mt-1 py-2 mobile:min-h-11 text-xs font-semibold text-accent hover:underline" aria-label={`Mans plāns šim eksāmenam: ${examName(exam)}`}>Mans plāns šim eksāmenam</Link>
                    )}
                    {isEditing ? (
                      <form onSubmit={(e) => saveEdit(e, exam)} className="flex flex-wrap items-center gap-2 mt-3">
                        <input type="date" required autoFocus {...limits} value={editing.date} onChange={(e) => setEditing({ key, date: e.target.value })} className={`${inputCls} flex-1 min-w-[10rem]`} aria-label={`Jauns datums: ${examName(exam)}`} />
                        <Button type="submit" disabled={busy} className="text-xs py-2 px-3 mobile:min-h-11">Saglabāt</Button>
                        <Button type="button" variant="ghost" disabled={busy} onClick={cancelEdit} className="text-xs py-2 px-3 mobile:min-h-11">Atcelt</Button>
                      </form>
                    ) : (
                      <div className="flex gap-2 mt-3">
                        <Button id={`exam-edit-${key}`} variant="secondary" disabled={busy} onClick={() => { setError(''); setEditing({ key, date: exam.date }); }} className="text-xs py-2 px-3 mobile:min-h-11" aria-label={`Mainīt datumu: ${examName(exam)}`}>Mainīt</Button>
                        <Button variant="ghost" disabled={busy} onClick={() => window.confirm(`Noņemt "${examName(exam)}" datumu?`) && run(async () => { await remove(exam); setFocusId('exam-pick'); })} className="text-xs py-2 px-3 mobile:min-h-11" aria-label={`Noņemt: ${examName(exam)}`}>Noņemt</Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {current && (
            <form onSubmit={add} className="flex flex-col sm:flex-row sm:items-end gap-3 pt-3 border-t border-slate-100">
              <div className="flex-1 min-w-0">
                <label className={labelCls} htmlFor="exam-pick">Eksāmens</label>
                <select id="exam-pick" value={keyOf(current)} onChange={(e) => setSelected(e.target.value)} className={inputCls}>
                  {free.map((o) => <option key={keyOf(o)} value={keyOf(o)}>{examName(o)}</option>)}
                </select>
              </div>
              <div className="sm:w-48">
                <label className={labelCls} htmlFor="exam-date">Datums</label>
                <input id="exam-date" type="date" required {...limits} value={newDate} onChange={(e) => setNewDate(e.target.value)} className={inputCls} />
              </div>
              <Button type="submit" disabled={busy || !newDate} className="mobile:min-h-11">Pievienot</Button>
            </form>
          )}
          {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
        </div>
      )}
    </Card>
  );
}

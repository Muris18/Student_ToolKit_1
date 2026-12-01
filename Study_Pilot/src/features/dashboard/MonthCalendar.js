import React, { useState } from 'react';
import Link from 'next/link';
import Card from '../../components/Card';
import { useApp } from '../../lib/AppContext';
import { fmtDate } from '../../lib/helpers';
import { rigaToday } from '../../lib/examDates';
import { MONTH_NAMES, monthGrid, shiftMonth, eventsByDay } from '../../lib/calendar';

const WEEKDAYS = ['P', 'O', 'T', 'C', 'Pk', 'S', 'Sv'];
// Veidus atšķir ne tikai pēc krāsas: zem tīkla ir apzīmējumi, un sarakstā veids ir nosaukts
const DOT = { state: 'bg-rose-600', exam: 'bg-amber-600', task: 'bg-accent' };
const KIND = { state: 'Valsts eksāmens', exam: 'Eksāmens vai pārbaudes darbs', task: 'Cits termiņš' };
const nav = 'w-9 h-9 mobile:w-11 mobile:h-11 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer';

// Mēneša kalendārs sākumlapā: punkti dienās ar termiņiem; izvēlētās dienas saraksts zem tīkla.
export default function MonthCalendar({ examDates }) {
  const { data } = useApp();
  const today = rigaToday();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const { offset, days } = monthGrid(month);
  const events = eventsByDay(data.tasks, examDates);
  const [year, monthNo] = month.split('-').map(Number);

  const show = (key) => {
    setMonth(key);
    setSelected(key === today.slice(0, 7) ? today : `${key}-01`);
  };
  const list = events[selected] || [];

  return (
    <Card
      title="📅 Kalendārs"
      action={<Link href="/planner" className="inline-flex items-center py-2 mobile:min-h-11 text-sm font-semibold text-accent hover:underline">Plānotājs<span aria-hidden="true">&nbsp;→</span></Link>}
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <button type="button" onClick={() => show(shiftMonth(month, -1))} aria-label="Iepriekšējais mēnesis" className={nav}><span aria-hidden="true">‹</span></button>
        <button type="button" onClick={() => show(today.slice(0, 7))} className="py-2 px-2 text-sm font-semibold text-slate-900 cursor-pointer mobile:min-h-11" title="Atgriezties šajā mēnesī">
          <span aria-live="polite">{MONTH_NAMES[monthNo - 1]} {year}</span>
          <span className="sr-only">, atgriezties šajā mēnesī</span>
        </button>
        <button type="button" onClick={() => show(shiftMonth(month, 1))} aria-label="Nākamais mēnesis" className={nav}><span aria-hidden="true">›</span></button>
      </div>

      <div className="grid grid-cols-7 gap-1 mobile:gap-0.5 mobile:-mx-2 text-center text-xs text-slate-500 mb-1" aria-hidden="true">
        {WEEKDAYS.map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1 mobile:gap-0.5 mobile:-mx-2">
        {Array.from({ length: offset }, (_, i) => <span key={`gap-${i}`} />)}
        {days.map((date) => {
          const items = events[date] || [];
          const on = date === selected;
          return (
            <button
              key={date}
              type="button"
              onClick={() => setSelected(date)}
              aria-pressed={on}
              aria-current={date === today ? 'date' : undefined}
              aria-label={`${fmtDate(date)}${items.length ? `, ieraksti: ${items.length}` : ''}`}
              className={`h-10 mobile:h-11 min-w-0 rounded-lg border flex flex-col items-center justify-center gap-0.5 text-sm cursor-pointer transition-colors ${on ? 'border-indigo-600 bg-indigo-50 text-indigo-700 font-semibold' : date === today ? 'border-indigo-600 border-dashed text-slate-900 font-semibold' : 'border-transparent text-slate-700 hover:bg-slate-50'}`}
            >
              <span>{Number(date.slice(8))}</span>
              <span className="flex gap-0.5 h-1.5" aria-hidden="true">
                {items.slice(0, 3).map((e) => <i key={e.id} className={`w-1.5 h-1.5 rounded-full ${DOT[e.kind]}`} />)}
              </span>
            </button>
          );
        })}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-slate-500" aria-label="Apzīmējumi">
        {Object.keys(KIND).map((k) => (
          <li key={k} className="flex items-center gap-1.5"><i className={`w-2 h-2 rounded-full ${DOT[k]}`} aria-hidden="true" />{KIND[k]}</li>
        ))}
      </ul>

      <div className="mt-3 pt-3 border-t border-slate-100">
        {/* Ekrāna lasītājam paziņo tikai datumu un ierakstu skaitu, nevis visu sarakstu */}
        <p className="text-xs font-semibold text-slate-500" role="status">{fmtDate(selected)}<span className="sr-only">, ieraksti: {list.length}</span></p>
        {list.length === 0 ? (
          <p className="text-sm text-slate-500 mt-1">Šajā dienā nekas nav ieplānots.</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {list.map((e) => (
              <li key={e.id}>
                <Link href={e.href} className="flex items-center gap-2 py-1.5 mobile:min-h-11 text-sm text-slate-800 hover:text-accent">
                  <i className={`w-2 h-2 rounded-full shrink-0 ${DOT[e.kind]}`} aria-hidden="true" />
                  <span className={`min-w-0 break-words ${e.done ? 'line-through text-slate-500' : ''}`}>
                    {e.kind !== 'state' && <span className="sr-only">{KIND[e.kind]}: </span>}
                    {e.title}
                    {e.done && <span className="sr-only"> (pabeigts)</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

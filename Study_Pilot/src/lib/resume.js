// "Turpini, kur apstājies": izvēlas pēdējās darbības no jau saglabātiem datiem. Atsevišķu darbību žurnālu neglabā.
// Avoti: nepabeigta simulācija (šajā pārlūkā), testa režīma tests bez rezultāta, pēdējais eksāmena treniņš (serveris),
// pārbaudes darbs ar sagatavotiem materiāliem un AI čats.

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// Nepabeigtās simulācijas šajā pārlūkā: atslēga sp-sim-<konts>-<eksāmens> (skat. lib/browserData.js)
export function openSimulations(userId, storage) {
  const prefix = `sp-sim-${userId}-`;
  const out = [];
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const docId = Number(key.slice(prefix.length));
      let run = null;
      try { run = JSON.parse(storage.getItem(key)); } catch (e) {}
      if (Number.isInteger(docId) && run && !run.saved && Number.isFinite(run.startedAt)) out.push({ docId, startedAt: run.startedAt, submitted: Boolean(run.graded) });
    }
  } catch (e) {}
  return out.sort((a, b) => b.startedAt - a.startedAt);
}

// Atgriež līdz `limit` ierakstiem: [{ kind, title, detail, href, at }]. Nepabeigta simulācija vienmēr pirmā, pārējie pēc laika.
export function resumeItems({ data, lastExam = null, sims = [], today, limit = 3 }) {
  const items = [];
  const quizzes = data.aiQuizzes || [];
  const done = new Set((data.quizResults || []).map((r) => r.quizId));
  const quiz = [...quizzes].reverse().find((q) => !done.has(q.id));
  if (quiz) items.push({ kind: 'quiz', title: quiz.title, detail: 'Nepabeigts tests', href: '/exams?mode=quiz', at: quiz.createdAt || '' });

  // Simulācijas rezultāts ieraksta mēģinājumus ar to pašu laiku: tad rāda simulāciju, nevis "treniņu"
  if (lastExam) {
    const fromSim = (data.simulations || []).some((s) => s.docId === lastExam.docId && s.at === lastExam.at);
    items.push({
      kind: 'exam', title: lastExam.title, detail: fromSim ? 'Pēdējā eksāmena simulācija' : 'Pēdējās atbildes šajā eksāmenā', // arī no testa režīma un istabām
      href: `/exams?doc=${lastExam.docId}`, at: lastExam.at,
    });
  }

  // Pārbaudes darbs, kuram ir materiāli un termiņš vēl nav pagājis
  const test = (data.tasks || [])
    .filter((t) => t.type === 'Pārbaudes darbs' && t.status !== 'completed' && t.study?.generatedAt && t.dueDate >= today)
    .sort((a, b) => String(b.study.generatedAt).localeCompare(String(a.study.generatedAt)))[0];
  if (test) items.push({ kind: 'test', title: cap(test.title), detail: 'Pārbaudes darba materiāli', href: `/parbaudes?id=${encodeURIComponent(test.id)}`, at: test.study.generatedAt });

  const question = [...(data.chat || [])].reverse().find((m) => m.sender === 'user');
  if (question) {
    const text = String(question.text || '').replace(/\s+/g, ' ').trim();
    items.push({ kind: 'chat', title: text.length > 70 ? `${text.slice(0, 70)}…` : text, detail: 'Pēdējais jautājums AI skolotājam', href: '/exams?mode=ai', at: question.date || '' });
  }

  items.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (sims.length) {
    items.unshift({ kind: 'sim', title: 'Nepabeigta eksāmena simulācija', detail: sims[0].submitted ? 'Jāpabeidz pašvērtējums' : 'Laiks turpina skaitīties', href: `/exams?sim=${sims[0].docId}`, at: new Date(sims[0].startedAt).toISOString() });
  }
  return items.slice(0, limit);
}

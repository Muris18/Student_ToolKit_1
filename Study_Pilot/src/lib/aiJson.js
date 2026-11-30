// AI JSON atbildes nolasīšana (kopīga: eksāmenu vērtēšana, testu un materiālu ģenerēšana).
// DeepSeek dažreiz raksta LaTeX ar vienu slīpsvītru (\lg, nevis \\lg). Tad JSON.parse vai nu neizdodas (pazūd visa atbilde),
// vai "izdodas", bet \frac, \times, \neq u.c. klusi kļūst par vadības simboliem. Tāpēc pirms parsēšanas slīpsvītras tiek salabotas.

// LaTeX komandas, kuru sākums sakrīt ar JSON simbolu \n, \r vai \t. Citādi īsta jauna rinda pirms vārda ("\nun") paliek jauna rinda.
const LATEX_LIKE_JSON = 'neq|ne|nu|notin|not|nabla|neg|ni|nmid|nleq|ngeq|nexists|nsubseteq|rho|rightarrow|right|rangle|rfloor|rceil|rm|rbrace|rbrack|rVert|times|theta|tan|tanh|tg|to|top|tilde|textbf|textit|textrm|texttt|textstyle|text|tfrac|triangle|triangleq|tau|therefore';

// Derīga JSON atsoļa secība (1. grupa); jebkura cita slīpsvītra tiek dubultota.
// \b un \f, kam seko burts, vienmēr ir LaTeX (\frac, \beta): īsts backspace vai lapas pārtraukums AI tekstā nav gaidāms.
// "Ā-ž" nozīmē, ka arī latviešu burts turpina vārdu ("\neņem" ir jauna rinda un "eņem").
const ESCAPES = new RegExp(`\\\\(?:(\\\\|"|/|u[0-9a-fA-F]{4}|[bf](?![a-zA-Z])|(?!(?:${LATEX_LIKE_JSON})(?![a-zA-ZĀ-ž]))[nrt]))?`, 'g');

export function parseAiJson(reply) {
  const text = String(reply || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  const fixed = text.replace(ESCAPES, (match, valid) => (valid !== undefined ? match : '\\\\'));
  try { return JSON.parse(fixed); } catch { return null; }
}

# Watchdog: kļūdu un problēmu uzraudzība

Watchdog ir trīs daļas:

1. **Kļūdu ķērājs** (`src/instrumentation.js`, `src/server/watchdog.js`): visas neapstrādātās servera kļūdas un svarīgās apstrādātās
   (AI, e-pasts, Stripe, istabas) tiek notīrītas no personas datiem, saglabātas tabulā `watchdog_events` un par jaunām tiek sūtīts Telegram
   ar skaidrojumu cilvēka valodā.
2. **Veselības pārbaudes** (ik minūti): datubāze, lēni vaicājumi, savienojumu rinda, atmiņa, disks, servera "sastingšana", kļūdu vilnis,
   DeepSeek konts un atlikums (ik 10 min). Paziņo, kad sabojājas un kad atkopjas.
3. **Automātiskais labotājs** (`npm run watchdog:fix`): AI aģents (opencode + DeepSeek) atsevišķā git zarā mēģina salabot koda kļūdu,
   palaiž testus un Telegram nosūta cilvēkam saprotamu skaidrojumu. **Nekad nesapludina, nepublicē un neizvieto.**

## Uzstādīšana

1. Telegram: @BotFather, `/newbot`, saņem žetonu. Uzraksti botam ziņu, atver `https://api.telegram.org/bot<ŽETONS>/getUpdates` un paņem `chat.id`.
2. Servera `.env`: `TELEGRAM_BOT_TOKEN=...` un `TELEGRAM_CHAT_ID=...`, pēc tam `npm run migrate` un lietotnes restarts.
3. Labotājam: instalē opencode (`npm i -g opencode-ai`), pieslēdz DeepSeek (`opencode auth login` vai vidē `DEEPSEEK_API_KEY`) un palaid
   `WATCHDOG_FIXER_ISOLATED=1 npm run watchdog:fix -- --watch` **konteinerī vai atsevišķā OS lietotājā, nevis dzīvajā serverī.**
   Bez `WATCHDOG_FIXER_ISOLATED=1` skripts atsakās darboties: tas ir apliecinājums, ka izolācija ir izveidota.
4. Docker izvietojumā `TELEGRAM_*` un `WATCHDOG_*` jau tiek nodoti no `.env` caur `docker-compose.yml`.

## Ko labotājs drīkst un ko ne

| Drīkst | Nedrīkst (skripts to pārbauda un atmet) |
|---|---|
| Strādāt zarā `watchdog/fix-<nr>-<mēģinājums>` atsevišķā worktree no `main` | Mainīt jebko ārpus `src/` un jauniem `tests/` failiem (arī `.env*`, `.github/`, `package*.json`, `content/`, esošos testus) |
| Mainīt kodu un pievienot jaunu testu | Mainīt autentifikāciju, maksājumus, e-pastu, datubāzes moduli, watchdog failus; labojumu virs 400 rindām |
| Palaist `npm test` bez datubāzes | `git push`, sapludināt, izvietot serverī |

Aģentam netiek nodoti lietotnes noslēpumi caur vidi (baltais saraksts; DeepSeek atslēga ir vajadzīga paša aģenta darbam), git izsaukumiem āķi ir atslēgti, pakotnes tiek uzstādītas worktree ar `npm ci --ignore-scripts`. Visa aģenta izvade pirms Telegram/DeepSeek/DB tiek notīrīta. Kļūdas teksts aģentam ir
iezīmēts kā neuzticami dati. Dienā ne vairāk kā 5 mēģinājumi (`WATCHDOG_FIXER_MAX_PER_DAY`), katrai kļūdai ne vairāk kā 2.

**Svarīgi:** aģents ir AI ar piekļuvi komandrindai tajā pašā datorā. Tāpēc labotāju nedrīkst palaist uz dzīvā servera ar piekļuvi
ražošanas `.env` un datubāzei. Ja gribi, lai tas strādā uz servera, vajag atsevišķu lietotāju vai konteineru bez piekļuves lietotnes noslēpumiem.

Zināmie ierobežojumi, kas jāņem vērā pirms palaišanas:

- Pats skripts (`scripts/lib.js`) ielādē `.env` un savienojas ar datubāzi, lai lasītu un atjaunotu `watchdog_events`. Aģents strādā tajā pašā OS lietotājā, tāpēc teorētiski var lasīt šos failus. Baltais vides saraksts to nenovērš. Tāpēc labotājs jāpalaiž konteinerī vai citā OS lietotājā, kur `.env` nav pieejams, un ar atsevišķu datubāzes lomu, kurai ir tikai `SELECT` un `UPDATE` uz `watchdog_events`.
- Aģentam jādod atsevišķa DeepSeek atslēga ar zemu izdevumu limitu, nevis galvenā ražošanas atslēga.
- Divi vienlaicīgi `watchdog:fix` procesi var paņemt vienu un to pašu kļūdu. Palaid tikai vienu.
- Neveiksmīgu mēģinājumu zari `watchdog/fix-*` paliek lokāli, tos jādzēš pašam.

## Iespējamo kļūmju katalogs

Kas var notikt ražošanā, kā watchdog to pamana un ko darīt. Atzīmes: **A** = pamana automātiski, **P** = jāpārbauda pašam.

### Datubāze
| Kļūme | Pazīme | Pamana | Ko darīt |
|---|---|---|---|
| PostgreSQL apstājies vai nepieejams | visas API atbild 500/503 | A: `health:db` (2 min) | `docker compose ps`, `docker compose logs db`, restartēt |
| Pārāk daudz savienojumu (`too many clients`) | lēnums, 500 | A: `db-savienojumi`, kļūdu vilnis | pārbaudīt noplūdes, palielināt `max` pool |
| Lēni vaicājumi, trūkst indeksa | lapas ielādējas lēni | A: `db-ātrums` | `sp-db` aģents, `EXPLAIN` |
| Disks pilns (žurnāli, DB, dublējumi) | DB pārstāj rakstīt | A: `disks` (<10% brīvs) | notīrīt `docker system prune`, vecos dublējumus |
| Migrācija nav piemērota pēc atjauninājuma | `relation ... does not exist` | A: kļūdu vilnis | `npm run migrate` |
| Dublējumi nestrādā | nekas nesūdzas, līdz vajag | P | pārbaudīt `scripts/backup.sh` rezultātu reizi nedēļā |

### AI (DeepSeek)
| Kļūme | Pazīme | Pamana | Ko darīt |
|---|---|---|---|
| Beigusies nauda (402) | AI atbild "nav pieejams" | A: `ai-konts` (atlikums <1) | papildināt kontu |
| Atslēga nederīga (401) | tas pats | A: `ai-konts` | jauna atslēga `.env` |
| DeepSeek nestrādā / lēns | 502 no AI galapunktiem | A: `ai:deepseek`, `ai-pieejamība` | pagaidīt, pārbaudīt DeepSeek statusa lapu |
| Modelis noņemts vai pārsaukts | 400 no DeepSeek | A: `ai:deepseek` | atjaunināt `DEEPSEEK_MODEL` |
| Izmaksu kāpums (limiti nestrādā) | rēķins aug | P | admin panelis, `AI_DAILY_LIMIT_GLOBAL` |
| AI atbilde nederīga (tukša, nav JSON) | testa ģenerators neizdodas | A: `api:quiz/generate` | skatīt kļūdas tekstu |

### Maksājumi un e-pasts
| Kļūme | Pazīme | Pamana | Ko darīt |
|---|---|---|---|
| Stripe webhook neizdodas | Premium neaktivizējas pēc maksājuma | A: `billing:stripe-webhook` | Stripe panelī "Resend"; Stripe pats atkārto vairākas dienas |
| Webhook paraksts nesakrīt pēc atslēgas maiņas | 400 uz webhook | P | atjaunināt `STRIPE_WEBHOOK_SECRET` |
| E-pasta pakalpojums noraida (limits, atslēga) | nav apstiprinājuma vēstuļu | A: `email:send` | pārbaudīt Brevo/Resend kontu un sūtītāja domēnu |
| E-pasti nonāk surogātpastā | lietotāji nevar apstiprināt | P | SPF/DKIM/DMARC ieraksti |

### Serveris un tīkls
| Kļūme | Pazīme | Pamana | Ko darīt |
|---|---|---|---|
| Atmiņas noplūde | atmiņa aug, tad nokrīt | A: `atmiņa` (>900 MB) | restartēt, meklēt noplūdi |
| Servera sastingšana (bloķēta notikumu cilpa) | pieprasījumi karājas | A: `cilpa` | atrast smagu sinhronu darbu |
| Nenoķerta kļūda, process nokrīt | lietotne nepieejama | A: `server:uncaughtException` (ja paspēj), Docker restartē | skatīt žurnālu |
| Slikts atjauninājums | daudz dažādu kļūdu uzreiz | A: `kļūdu-vilnis` (>15 / 5 min) | atgriezties uz iepriekšējo versiju |
| HTTPS sertifikāts beidzies / domēns | pārlūks brīdina | P | Caddy atjauno pats; pārbaudīt DNS un portus 80/443 |
| Visa mašīna nepieejama | watchdog arī nestrādā | P | ārējs "pings" (piem., UptimeRobot) uz `/api/health` |

### Ko watchdog NEredz (jāzina)
- Ja nokrīt pats serveris vai internets, watchdog nevar nosūtīt neko. Ieteicams bezmaksas ārējs pings uz `/api/health`.
- Klienta puses (pārlūka) kļūdas netiek vāktas; tas prasītu atsevišķu galapunktu un ierakstu `content/privacy.md`.
- Drošības incidenti (uzbrukumi, paroļu minēšana) nav šī rīka uzdevums; tie jāskata žurnālos.

## Privātums

Kļūdu teksti pirms glabāšanas tiek notīrīti (e-pasti, žetoni, JWT, Stripe ID, ID, IP, savienojumu virknes, lietotāja vērtības DB/JSON kļūdās, ceļi). Žurnāls tiek dzēsts pēc 30 dienām (`cleanup()`). Notīrīts teksts var tikt nosūtīts uz Telegram
(paziņojums) un DeepSeek (skaidrojums, labojums). Skat. `content/privacy.md`. Ieraksti `watchdog_events` netiek saistīti ar lietotājiem.

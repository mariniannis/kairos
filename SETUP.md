# Kairos: pornirea online

Fără acești pași, aplicația merge în **mod local**: contul stă doar pe dispozitivul acesta, fără sincronizare, teme de la ASE, Google sau Kai.
Găzduirea și serverul sunt gratuite; doar Kai costă, la folosire. Conturile și cheile le creezi tu. Nu le pune în chat și nu le scrie în fișiere din git.

## 1. Conturi (o singură dată)
1. [supabase.com](https://supabase.com): proiect nou, numit `kairos`, regiunea **EU (Frankfurt)**. Aici stau datele.
2. [dash.cloudflare.com](https://dash.cloudflare.com): cont gratuit. Aici stă aplicația.
3. [github.com](https://github.com): depozit **privat**, gol, numit `kairos`. Aici stă codul.

## 2. Autentificarea uneltelor
Fiecare comandă deschide browserul, unde apeși „Authorize”:
```
npx supabase login
npx wrangler login
```

## 3. Serverul
```
npx supabase link --project-ref <ref-ul proiectului>
npx supabase db push
npx supabase secrets set APP_ORIGIN=https://kairos.<subdomeniu>.workers.dev
npx supabase functions deploy username-login moodle kai
npx supabase config diff
npx supabase config push
```
`config push` pune setările din `supabase/config.jsonc` (parolă de minim 12 caractere, email confirmat, adresa aplicației). Înainte, dă `APP_ORIGIN` ca variabilă în terminal.

În `.env.local` (nu intră în git):
```
VITE_SUPABASE_URL=https://<proiect>.supabase.co
VITE_SUPABASE_ANON_KEY=<cheia publică: anon sau publishable>
```

## 4. Aplicația
```
npm run build
npx wrangler deploy
```
Adresa e `https://kairos.<subdomeniu>.workers.dev`. Ca să se publice singură la fiecare modificare: Cloudflare → Workers → `kairos` → Settings → Builds → leagă depozitul GitHub,
cu `npm run build`, `npx wrangler deploy` și cele două variabile `VITE_` de mai sus.

GitHub Actions (`.github/workflows/ci.yml`): la două zile, o cerere mică ține proiectul gratuit treaz (Supabase îl oprește după o săptămână fără trafic). Dacă faci depozitul public, GitHub oprește cererea după 60 de zile fără modificări; o repornești din Actions.

**Obligatoriu după ce ți-ai creat contul:** pune `"enable_signup": false` în `supabase/config.jsonc` și rulează din nou `npx supabase config push`. Altfel, oricine își poate face cont și îți poate umple baza de date gratuită.
Serverul de email inclus în Supabase trimite doar câteva mesaje pe oră și doar către adresele din echipa proiectului: folosește adresa cu care ți-ai făcut contul Supabase.

## 5. Temele de la ASE
În aplicație: Cont → **Teme de la ASE**. Copiezi o singură dată linkul de export al calendarului din Moodle.
- Kairos aduce termenele la deschidere și apoi la 30 de minute cât e deschis.
- Linkul citește doar calendarul. Se schimbă dacă îți schimbi parola Moodle; atunci aplicația îți cere altul.
- Vin termenele din următoarele 60 de zile. Moodle nu spune în calendar dacă ai predat tema: o bifezi tu.

## 6. Google (login + Calendar), opțional
1. În Google Cloud Console, creează un proiect.
2. Configurează **OAuth consent screen**: tipul External; în **Branding** pune pagina aplicației, `/confidentialitate` și `/termeni`; scope `calendar.readonly`; apoi **Audience → Publish app**. Fără verificarea Google apare un avertisment, iar limita e de 100 de conturi. În modul Testing intră doar cei de la *Test users*.
3. **Credentials → OAuth client ID → Web application**, cu *Authorized redirect URI* `https://<proiect>.supabase.co/auth/v1/callback` (login), `https://<aplicația>/` și `http://localhost:5173/` (calendar). Client ID-ul se pune și în `src/lib/google.ts`.
4. În Supabase, **Authentication → Providers → Google**: lipește Client ID și Client Secret, apoi pornește providerul.

## Securitate, pe scurt
- **Parole** (NIST SP 800-63B):
  - minim 12 caractere;
  - fără reguli artificiale;
  - refuzate dacă sunt ghicibile (zxcvbn), apar în breșe (HIBP, k-anonimitate) sau conțin username-ul ori emailul.
- **Resetarea** se face printr-un link cu o singură folosință, trimis pe email. Răspunsul e același dacă emailul există sau nu.
- **Datele locale** sunt criptate AES-GCM-256 cu o cheie a dispozitivului, non-extractable. Integritatea e păzită de un manifest anti-rollback.
- **„Ține-mă minte”** oprit înseamnă că sesiunea dispare când închizi aplicația.

---

## Kai, tutorele AI (tabul Învață + citatul zilei)

Kai rulează pe server (funcția `kai`), ca cheia să nu ajungă niciodată pe telefon. Fără ea, aplicația merge în continuare:
Kai pune întrebările de bază și face un plan local după principii de învățare, doar fără cercetare pe net.

1. Cheia Anthropic: în contul tău de pe platform.claude.com → API Keys (sau `ant auth login` pe calculator pentru teste).
   Pune-o ca secret, **nu** în cod și nu în chat:
   `npx supabase secrets set ANTHROPIC_API_KEY=... KAI_ALLOWED_EMAILS=<emailul-contului-tău>`
   Fără `KAI_ALLOWED_EMAILS`, Kai refuză pe toată lumea: doar adresele din listă pot cheltui din bugetul AI.
   Pune și o limită lunară de cheltuieli în platform.claude.com → Billing.
2. Opțional: `KAI_MODEL` (implicit `claude-opus-5-6`) și `KAI_DAILY_UNITS` (implicit 120 de unități/zi per utilizator, 1 unitate ≈ 1.000 de tokeni de ieșire) și `KAI_GLOBAL_UNITS` (implicit 150/zi pe tot proiectul).

Tot funcția `kai` recunoaște mâncarea din poze (Viață → camera). Poza nu se salvează nicăieri în Kairos.

**Cost:** API-ul Claude se plătește per utilizare (Opus 5.6: 4 $ / 20 $ per milion de tokeni intrare/ieșire, plus căutările web).
Un plan cu cercetare costă orientativ câțiva cenți până la ~0,30 $; o întrebare către Kai, sub un cent. Limita zilnică te protejează.
Dacă vrei să cheltui mai puțin, poți seta `KAI_MODEL=claude-sonnet-5-6` (decizia ta).

## Remindere de învățat

Trei variante, de la cea mai simplă:
- **Calendarul iPhone (merge acum, gratuit):** Învață → clopoțelul → „Pune în Calendar”. Notificări sigure, chiar cu aplicația închisă.
- **În aplicație:** dacă Kairos e deschis la ora sesiunii, primești anunțul.
- **Push (cu server):** iPhone cu iOS 16.4+ și aplicația adăugată pe ecranul principal.
  1. `npx web-push generate-vapid-keys`
  2. `supabase secrets set VAPID_PUBLIC=... VAPID_PRIVATE=... VAPID_SUBJECT=mailto:<adresa-ta> CRON_SECRET=<ceva-lung-aleator>`
  3. `supabase functions deploy remind --no-verify-jwt`
  4. În `.env.local`: `VITE_VAPID_PUBLIC=...` (cheia publică)
  5. Activează extensiile `pg_cron` și `pg_net`, apoi rulează comanda `cron.schedule` din finalul fișierului `0002_kai.sql`.

## Linkurile din email (resetare parolă, confirmare)

Linkurile standard Supabase merg, inclusiv când iPhone-ul le deschide în Safari. Textul lor se poate schimba doar cu SMTP propriu sau plan plătit; atunci, în Authentication → Email Templates, folosește `token_hash`:
- Reset password: `<a href="{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=recovery">Alege o parolă nouă</a>`
- Confirm signup: `<a href="{{ .SiteURL }}/?token_hash={{ .TokenHash }}&type=email">Confirmă contul</a>`

## Ce protejează și ce nu (onest)

- Datele sincronizate stau pe server fără criptare cap la cap: le protejează regulile bazei de date, parola ta și contul tău Supabase. Pornește autentificarea în doi pași la Supabase, Cloudflare și GitHub.
- Parola protejează contul și datele de pe server. Pe dispozitiv, datele sunt criptate cu o cheie a dispozitivului
  care nu poate fi exportată de niciun script; cine are telefonul deblocat și deschide aplicația le poate vedea.
- Verificările de parolă din aplicație (lungime, putere, breșe) sunt de confort; regula care contează e cea din Supabase
  (minim 12 caractere) — setează-o acolo.
- Build de producție fără Supabase eșuează intenționat. Pentru varianta doar locală: `npm run build:offline`.

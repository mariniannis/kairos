# Registru GDPR, Kairos (document intern)

Actualizat: 29 decembrie 2026. Versiunea publică a termenilor: `2026-12-29` (constanta `TERMS` din `src/lib/auth.ts`).
E o lucrare de bună-credință, nu consultanță juridică. Un avocat trebuie să o vadă înainte de deschiderea către public.

## De făcut înainte ca altcineva să primească acces

- [ ] Numele și emailul de contact ale operatorului în `public/termeni.html` și `public/confidentialitate.html` (GDPR art. 13; dacă devine activitate economică, și Legea 365/2002 art. 5).
- [ ] DPA Supabase: verificat dacă trebuie semnat (supabase.com/legal/dpa) și păstrată o copie.
- [ ] DPA Cloudflare: verificat și păstrată o copie. DPA Anthropic e inclus în termenii comerciali.
- [ ] Verificat dacă „Legea majoratului online” (sub 16 ani) a fost promulgată și ce cere.
- [ ] Verificat textul Legii 219/2026 (cookies) în Monitorul Oficial nr. 964 din 19.11.2026.
- [ ] Dacă apar plăți, reclame sau o firmă: reguli ANPC, SAL, TVA, drept de retragere, accesibilitate (Legea 232/2022).

- [ ] `enable_signup` pe `false` după crearea contului tău, ca testarea să fie cu adevărat închisă.
- [ ] Supabase, Auth, Audit Logs: „Write audit logs to the database” oprit sau trecut în politică.

## Când schimbi termenii

În `src/lib/auth.ts`, `TERMS` primește data noii versiuni, `TERMS_FROM` data de la care se aplică (la cel puțin 30 de zile distanță), iar `TERMS_NEW` rezumatul schimbărilor. Mesajul apare la următoarea deschidere și poate fi amânat doar până la acea dată. La o schimbare importantă în Confidențialitate se schimbă tot `TERMS`; mesajul informează, nu cere „acceptarea” politicii.

## Registrul prelucrărilor (art. 30)

Persoane vizate, la toate: utilizatorii Kairos, de cel puțin 16 ani.

| Activitate | Scop | Date | Temei | Destinatari | Transfer în afara SEE | Păstrare |
|---|---|---|---|---|---|---|
| Cont | crearea contului și conectarea | email, username, hash parolă, versiunea termenilor | 6(1)b | Supabase (Frankfurt) | posibil, prin furnizor: SCC | până la ștergerea contului |
| Identitate Google | recunoașterea la conectare | email, nume, link poză, identificator | 6(1)b | Google, Supabase | posibil: decizie de adecvare sau SCC | până la ștergerea contului |
| Sesiuni | menținerea conectării și securitatea contului | IP, browser, dată | 6(1)f | Supabase (`auth.sessions`) | posibil: SCC | până la ieșire sau ștergerea contului |
| Sincronizare | aceleași date pe toate dispozitivele | teme, bani, mese, învățat, setări | 6(1)b | Supabase (`docs`) | posibil: SCC | până la ștergerea contului |
| Termene ASE | aducerea termenelor | linkul calendarului, termenele (sursă: ASE, art. 14) | 6(1)b | ASE, Supabase | nu, la ASE | până la ștergerea linkului sau a contului |
| Profil corporal | calcularea țintei zilnice și compararea cu mesele | vârstă, sex, înălțime, greutate și istoricul ei, activitate, obiectiv, „Fără cifre” | 6(1)a și 9(2)a | Supabase (`docs`) | posibil: SCC | până la retragerea acordului sau ștergerea contului |
| Kai | planuri, răspunsuri, estimarea caloriilor | abilitate, răspunsuri, întrebări, plan, progres, poze cu mâncare | 6(1)b | Anthropic Ireland | da: SCC | până la 30 de zile la Anthropic |
| Google Calendar | afișarea evenimentelor | evenimente, doar citire | 6(1)b | Google (sursă) | posibil | nu se salvează; adresa contului legat stă doar pe dispozitiv, până la ieșire |
| Mementouri | trimiterea mementourilor | abonament push, ore, fus orar | 6(1)a | Supabase (`push_subs`), Apple, Google, Mozilla, Microsoft | posibil | până la oprire |
| Protecția contului | oprirea ghicirii parolelor | IP, username, număr de eșecuri | 6(1)f | Supabase (`login_attempts`) | posibil: SCC | o zi, șters la următoarea conectare cu username |
| Parole compromise | evitarea parolelor apărute în breșe | 5 caractere din hash, IP | 6(1)f | Have I Been Pwned | posibil | nu păstrăm nimic |
| Limita AI | încadrarea în buget | număr de unități pe zi | 6(1)f | Supabase (`ai_usage`) | posibil: SCC | până la ștergerea contului |
| Livrarea aplicației și imagini | afișarea aplicației și a imaginilor din plan | IP | 6(1)b, 6(1)f | Cloudflare, YouTube, Wikimedia | posibil | nu păstrăm nimic |

Măsuri de securitate (art. 32): date criptate pe dispozitiv, HTTPS, acces pe rând la nivel de cont (RLS), parole cu hash, limită la încercări de conectare, chei doar în secretele serverului, metadate scoase din poze. Mecanismul exact de transfer pentru fiecare furnizor se confirmă la verificarea DPA-urilor.

## Interesul legitim (art. 6(1)f)

Scop: oprirea ghicirii parolelor și a consumului abuziv. Necesitate: fără IP și contor, limitarea nu e posibilă. Echilibru: date puține, păstrate scurt, fără profilare; utilizatorul se așteaptă la asta. Concluzie: interesul e justificat.

Imagini și parole compromise. Scop: afișarea imaginilor din plan și evitarea parolelor apărute în breșe. Necesitate: imaginile vin de la YouTube și Wikimedia, iar verificarea trimite doar 5 caractere din hash. Echilibru: ajunge la ei adresa IP, fără date din cont. Pentru YouTube, varianta mai blândă este încărcarea la apăsare; de făcut înainte de deschiderea către public.

## Evaluarea de impact (art. 35), triaj

Există date despre corp și un AI, dar la scară foarte mică, fără monitorizare sistematică, fără decizii cu efect juridic. Concluzie: DPIA nu pare obligatorie acum. Se reia dacă aplicația se deschide publicului.

## AI Act

Kai interacționează cu oamenii, deci se aplică art. 50(1): interfața spune că e un AI. Nu intră în categoriile cu risc ridicat: nu notează, nu admite și nu evaluează oficial studenți.

## Dacă apare o breșă

1. Oprești accesul: rotești cheile Supabase și Anthropic, revoci sesiunile.
2. Notezi ce s-a întâmplat, când, ce date și câți oameni (art. 33(5), chiar dacă nu anunți pe nimeni).
3. În 72 de ore de la aflare anunți ANSPDCP, dacă există un risc pentru oameni.
4. Dacă riscul e ridicat, îi anunți și pe ei, în cuvinte simple: ce s-a întâmplat, ce să facă.

## Cereri de la utilizatori

Copia datelor introduse și ștergerea se fac din aplicație. Sesiunile, consumul AI, notificările și versiunea termenilor se trimit la cerere, din baza de date. Alte cereri primesc răspuns în cel mult o lună (art. 12(3)).

// Planurile locale ale lui Kai: scrise ca de un profesor, pe categorii, cu exemple potrivite materiei.
// Fiecare pas: ce faci, explicația, un exemplu lucrat, greșeala tipică (cu reparația) și ce să cauți ca video.
import type { StepKind } from './learn';

export type Cat = 'limba' | 'instrument' | 'cod' | 'sport' | 'materie' | 'creativ' | 'general';
export interface StepT { title: string; kind: StepKind; mult: number; teach: string; example: string; mistake?: string; video: string }
export interface PhaseT { title: string; outcome: string; share: number; steps: StepT[] }

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function category(name: string): Cat {
  const n = plain(name);
  if (/\bdj\b|producti\w* muzical/.test(n)) return 'general';
  if (/(englez|spaniol|francez|german|italian|japonez|chinez|corean|\brus[aă]?\b|portughez|\blimba\b(?! corp)|english|ielts|toefl)/.test(n)) return 'limba';
  if (/(chitar|\bpian|vioar|\btob[ae]|ukulele|\bcant(at|a|o|ec|ece)?\b|\bvoce|muzic|saxofon|flaut)/.test(n)) return 'instrument';
  if (/(python|java|javascript|typescript|c\+\+|c#|\bsql\b|program|\bcod(ing|are)?\b|\breact\b|\bweb|html|\bcss\b|\bdata\b|machine learning|\bai\b|excel|power bi|\bgit(hub)?\b|linux|algoritm)/.test(n)) return 'cod';
  if (/(alerg|\bsala\b|fitness|\binot|\bbox|yoga|flotar|\bforta\b|maraton|ciclism|tenis|fotbal|baschet|calistenic|stretch)/.test(n)) return 'sport';
  if (/(statistic|matematic|econom|contabil|examen|finant|marketing|\bdrept|fizic|chimi|biolog|istori|baze de date|management)/.test(n)) return 'materie';
  if (/(desen|fotograf|design|scris|scriere|pictur|video|montaj|ilustr|caligraf|animati)/.test(n)) return 'creativ';
  return 'general';
}

const S = (title: string, kind: StepKind, mult: number, teach: string, example: string, mistake: string, video: string): StepT => ({ title, kind, mult, teach, example, mistake: mistake || undefined, video });
const P = (title: string, outcome: string, share: number, steps: StepT[]): PhaseT => ({ title, outcome, share, steps });
/** Prima variantă al cărei tipar se potrivește cu abilitatea; ultima e cea generală. */
const by = (n: string, opts: [RegExp, string][], other: string) => opts.find(([re]) => re.test(n))?.[1] ?? other;

export function template(cat: Cat, name: string, want: string, level = ''): PhaseT[] {
  const n = plain(name), goal = `Ținta ta: ${want}`, adv = /avansat|descurc/i.test(level);
  switch (cat) {
    case 'limba': return [
      P('Primele propoziții', 'Te prezinți și ceri lucruri simple.', 0.25, [
        S('Cele 100 de cuvinte care contează', 'learn', 1, 'Nu începe cu gramatica. Câteva sute de cuvinte apar în aproape orice conversație, așa că le învățăm primele. Ia-le în propoziții, nu singure: propoziția îți arată și cum se folosesc.', by(n, [[/spaniol/, '„Quiero agua, por favor.” Știi deja trei lucruri: vreau, apă, te rog. Schimbă doar cuvântul din mijloc: „Quiero un café, por favor.”'], [/englez|english|ielts|toefl/, '„I’d like some water, please.” Păstrează începutul și schimbă ce ceri: „I’d like the bill, please.”'], [/german/, '„Ich möchte Wasser, bitte.” Păstrează începutul și schimbă ce ceri: „Ich möchte einen Kaffee, bitte.”'], [/francez/, '„Je voudrais de l’eau, s’il vous plaît.” Păstrează începutul și schimbă ce ceri: „Je voudrais un café.”'], [/italian/, '„Vorrei dell’acqua, per favore.” Păstrează începutul și schimbă ce ceri: „Vorrei un caffè.”']], 'Nu nota doar „apă”. Notează propoziția întreagă, „Aș vrea niște apă, vă rog”, în limba pe care o înveți, și spune-o cu voce tare de trei ori.'), 'Liste lungi, citite în gând. Ia 8 cuvinte pe zi și spune-le tare, altfel gura nu le știe.', `${name} primele propoziții lecție începători`),
        S('Ascultă și repetă', 'practice', 1, 'Pune un dialog scurt pentru începători și oprește după fiecare propoziție. Repet-o imediat, cu tot cu ritm. Nu traduce: imită, ca un actor.', 'Un dialog de un minut la cafenea. Prima oară doar asculți. A doua oară repeți cu pauze. A treia oară vorbești odată cu ei.', 'Alegi ceva prea greu. Dacă prinzi sub jumătate din cuvinte, ia un dialog mai simplu.', `${name} dialog ușor ascultă și repetă`),
        S('Scrie din memorie', 'review', 0.5, 'Ia o foaie și scrie propozițiile de ieri, fără să te uiți. Ce nu-ți amintești e exact ce repetăm azi.', 'Acoperă traducerea cu palma, spune propoziția, apoi verifică. Bifezi doar ce a ieșit corect din prima.', 'Recitești lista și ți se pare că o știi. Recunoașterea păcălește; întreabă-te, nu te uita.', 'cum memorezi vocabularul recuperare activă'),
      ]),
      P('Conversații reale', 'Ții o discuție de 5 minute despre tine.', 0.4, [
        S('Povestește-ți ziua', 'practice', 1, 'Vorbește singur trei minute despre ce ai făcut azi. Când îți lipsește un cuvânt, ocolește-l cu ce știi și notează-l. Lista aceea e lecția de mâine.', 'Nu știi „întârziat”? Spune „am ajuns după ora nouă”. Te-ai făcut înțeles, și asta era ideea.', 'Te oprești la fiecare greșeală. Termină întâi ideea, corectezi după.', `${name} cum povestești ziua ta`),
        S('Gramatica de care ai nevoie', 'learn', 1, 'Acum gramatica are sens, fiindcă ai ce să pui în ea. ' + (adv ? 'Ia o singură regulă, cea pentru «ce s-ar fi întâmplat dacă…», și aplic-o pe povestea ta.' : 'Ia o singură regulă, timpul trecut, și aplic-o pe propozițiile tale.'), adv ? 'Povestește aceeași întâmplare de două ori: cum a fost și cum ar fi fost dacă întârziai. Verifică verbele din a doua variantă.' : 'Ia cinci propoziții la prezent și mută-le la trecut. Verifică fiecare verb într-un conjugator online.', adv ? 'Traduci cuvânt cu cuvânt din română. Învață o propoziție-model întreagă și schimbă doar verbele.' : 'Înveți tabelul întreg. Începe cu persoanele „eu” și „tu”; pe ele le folosești zilnic.', adv ? `${name} propoziții condiționale explicate` : `${name} timpul trecut explicat simplu`),
        S('Un partener de conversație', 'practice', 1, 'Găsește pe cineva care vorbește limba (Tandem, HelloTalk, un coleg) și vorbiți un sfert de oră. Omul real te obligă să reacționezi.', 'Pregătește trei întrebări: de unde ești, ce studiezi, ce faci în weekend. Din răspunsuri vine restul.', 'Aștepți să fii „pregătit”. Cu 50 de propoziții ești destul de pregătit.', `${name} conversație pentru începători`),
      ]),
      P('Fluență', goal, 0.35, [
        S('Serial cu subtitrare în limbă', 'practice', 1.5, 'Uită-te la un episod cu subtitrarea în limba pe care o înveți, nu în română. Notează doar expresiile pe care le auzi de două ori.', 'Alege ceva ce ai văzut deja. Știi povestea, deci urechea se ocupă doar de limbă.', 'Oprești la fiecare cuvânt necunoscut. Lasă-l să treacă; dacă e important, revine.', `${name} serial pentru cursanți`),
        S('Scrie și cere corectură', 'project', 1, 'Scrie 150 de cuvinte despre ceva ce te pasionează și cere cuiva să le corecteze. Apoi rescrie textul cu mâna ta.', '„Ce aș face cu o zi liberă.” Compară variantele și notează trei greșeli care se repetă. Pe ele lucrăm săptămâna asta.', 'Citești corecturile și mergi mai departe. Fără rescriere, aceeași greșeală revine mâine.', `${name} exerciții de scriere`),
      ]),
    ];
    case 'instrument': {
      const chit = /chitar|ukulele/.test(n), tobe = /\btob[ae]/.test(n), voce = /\bcant|\bvoce/.test(n);
      return [
        P('Postura și primele sunete', voce ? 'Cânți pe respirație, fără să forțezi.' : 'Cânți curat primele acorduri sau note.', 0.25, [
          voce ? S('Respirația', 'learn', 0.7, 'Vocea stă pe aer. Pune o mână pe burtă: când inspiri, mâna se ridică, iar umerii rămân jos.', 'Inspiră patru timpi, apoi scoate un „sss” egal cât numeri până la doisprezece. Mâine încerci până la paisprezece.', 'Ridici umerii când inspiri. Stai întins pe spate un minut: acolo respiri corect fără să vrei.', 'exerciții de respirație pentru canto începători')
            : S('Cum ții instrumentul', 'learn', 0.7, 'Zece minute acum te scutesc de luni de dezvățat. Uită-te la un profesor cum stă, apoi verifică-te în oglindă: umeri relaxați, încheietură dreaptă.', 'Filmează-te 20 de secunde și pune filmarea lângă video: umeri, încheietură, distanța față de instrument.', 'Strângi prea tare. Dacă te doare mâna după cinci minute, apeși mai mult decât e nevoie.', `${name} poziția corectă lecție începători`),
          S(chit ? 'Primele 3 acorduri' : voce ? 'Cinci note, curat' : tobe ? 'Primul ritm' : 'Primele 3 note', 'practice', 1, (tobe ? 'Un singur ritm, repetat încet, până' : 'Doar atât, nu zece. Repetă trecerea încet, până') + ' nu te mai gândești la ' + (tobe ? 'el' : 'ea') + '. Viteza vine singură după.', chit ? 'Sol, Do, Re. Metronom la 60: ții fiecare acord patru bătăi, apoi treci la următorul. Dacă pauza dintre acorduri se aude, coboară la 50.' : voce ? 'Cântă „ma-me-mi-mo-mu” pe cinci note, în sus și în jos. Oprește-te unde începi să împingi: acolo e limita de azi.' : tobe ? 'Metronom la 60: toba mare pe 1 și 3, toba mică pe 2 și 4. Când e egal un minut întreg, adaugi hi-hat-ul, de două ori pe bătaie.' : 'Metronom la 60: o notă la patru bătăi, apoi treci la următoarea. Când toate trei sună egal, fă-le la două bătăi.', chit ? 'Înveți acordurile separat și te împiedici între ele. Exersează schimbarea, nu acordul.' : tobe ? 'Accelerezi când adaugi mâna a doua. Numără cu voce tare.' : 'Te grăbești spre nota pe care o știi. Ascultă-le egale, ca pașii.', `${name} primele ${chit ? 'acorduri' : 'exerciții'} lecție începători`),
          S('Metronomul, încet', 'review', 0.5, 'Ia exercițiul de ieri la un tempo la care nu poți greși. Trei treceri curate la rând? Urci cu cinci bătăi. Nu? Cobori.', 'Scrie pe o foaie: luni 60, marți 65, miercuri tot 65. Foaia îți arată progresul pe care urechea nu-l simte.', 'Crești tempoul fiindcă te plictisești. Crește-l doar când e curat.', `cum exersezi cu metronomul ${name}`),
        ]),
        P('Prima piesă', 'Cânți o piesă întreagă, de la cap la coadă.', 0.45, [
          S('Alege piesa potrivită', 'learn', 0.5, 'Caută o piesă pe care o iubești și care îți cere un singur lucru nou. O vei asculta de sute de ori, deci dragostea contează.', adv ? (chit ? 'Alege o piesă cu o singură tehnică pe care nu o stăpânești: un baré, un arpegiu sau un solo scurt.' : 'Alege o piesă cu un singur loc care te sperie. Restul să-l poți cânta de pe acum.') : chit ? `Caută „${name} piese ușoare” și ia una cu maximum 4 acorduri, dintre care știi deja trei.` : 'Ascultă primele 30 de secunde din trei piese ușoare. O alegi pe cea pe care o fredonezi și după ce ai oprit-o.', 'Alegi piesa visurilor tale, care are zece lucruri noi. Pune-o pe listă; ajungem la ea.', `${name} piese ușoare pentru începători`),
          S('Bucată cu bucată', 'practice', 1.2, 'Taie piesa în bucăți de patru măsuri. Lucrezi la una până e curată, apoi o lipești de cea dinainte.', 'Primele patru măsuri de cinci ori corect, apoi următoarele patru. La final cânți opt, fără pauză la mijloc.', 'O iei mereu de la început și știi doar începutul. Mâine pornește de la ultima bucată.', `${name} cum înveți o piesă pas cu pas`),
          S('Înregistrează-te', 'review', 0.6, 'Cât timp cânți, urechea e ocupată cu mâinile. Înregistrarea îți arată unde fuge ritmul.', 'Înregistrează azi, ascultă mâine, cu piesa originală alături. Notează două locuri de reparat, nu douăzeci.', 'Ștergi înregistrarea fiindcă nu-ți place. Păstreaz-o: peste o lună o să te bucuri de ea.', `${name} greșeli frecvente începători`),
        ]),
        P('Muzicalitate', goal, 0.3, [
          S('Cântă peste original', 'practice', 1, 'Pornește piesa și cântă odată cu ea. Nu te așteaptă, așa că înveți să mergi mai departe după o greșeală.', 'Prima oară doar refrenul. Dacă scapi un loc, sari la următorul și continuă.', 'Te oprești când greșești. În fața oamenilor nu se oprește nimeni, exersează și asta.', `${name} play along ușor`),
          S('Cântă pentru cineva', 'project', 1, 'Emoțiile se antrenează la fel ca degetele. Cântă piesa în fața unui om care te place.', 'Un prieten, apoi trei, apoi o seară cu toată gașca. De fiecare dată aceeași piesă.', 'Îți ceri scuze înainte să începi. Respiră, zâmbește și cântă.', 'cum scapi de emoții când cânți în public'),
        ]),
      ];
    }
    case 'cod': {
      const sql = /\bsql\b/.test(n), pbi = /power bi/.test(n), xls = /excel/.test(n), web = /html|\bcss\b|\bweb/.test(n), git = /\bgit(hub)?\b/.test(n);
      return [
        P('Bazele, cu mâinile pe tastatură', pbi ? 'Îți faci singur un raport pe care îl poți filtra.' : xls ? 'Îți faci singur un tabel care calculează.' : 'Scrii lucruri mici care merg.', 0.3, [
          S('Fă să meargă ceva', 'learn', 0.8, 'Nu citi o oră înainte de prima încercare. Pregătește-ți locul de lucru și obține un rezultat pe ecran, oricât de mic.', sql ? 'Fă un tabel „note” cu trei rânduri și cere-le înapoi: SELECT * FROM note;' : pbi ? 'Încarcă un tabel cu note și fă o măsură: Media = AVERAGE(Note[Nota]). Pune-o într-un card și filtrează după materie.' : xls ? 'Pune cinci note în A1:A5 și scrie în A6: =AVERAGE(A1:A5). Schimbă o notă și uită-te cum se mută media.' : web ? 'O pagină cu un titlu și numele tău. Deschide-o în browser, schimbă culoarea, reîncarcă.' : git ? 'Fă un folder și rulează git init. Creează note.txt, apoi: git add note.txt și git commit -m "prima versiune".' : 'Un program care îți spune pe nume și îți arată câte zile mai sunt până la sesiune.', 'Pierzi o seară cu instalarea. Dacă nu merge în 20 de minute, folosește un editor online și instalezi altă dată.', `${name} instalare și primul exemplu`),
          sql ? S('Alege, filtrează, grupează', 'learn', 1, 'Aproape orice întrebare către o bază de date are trei părți: ce coloane vrei, ce rânduri păstrezi, după ce le aduni.', 'SELECT materie, AVG(nota) FROM note WHERE an = 2 GROUP BY materie; Citește-o cu voce tare: „media pe fiecare materie, doar din anul 2”.', 'Pui în SELECT o coloană care nu apare în GROUP BY. Întreabă-te: din zece rânduri, pe care să-l arate?', 'SQL select where group by explicat simplu')
            : xls ? S('Referințe și formule', 'learn', 1, 'Puterea stă în faptul că o formulă se copiază singură. Trebuie doar să știi ce se mișcă și ce rămâne pe loc.', 'Prețul cu TVA: =B2*(1+$E$1). B2 devine B3, B4 când tragi în jos, iar $E$1 rămâne pe loc.', 'Uiți semnul $ și rezultatele ies ciudate de la al doilea rând. Apasă F4 pe celula care trebuie să stea.', 'Excel referințe absolute și relative explicate')
            : pbi ? S('Coloană sau măsură', 'learn', 1, 'O coloană calculată se socotește o dată, pe fiecare rând. O măsură se socotește din nou de câte ori filtrezi. Aproape orice total din raport e o măsură.', 'Total = SUM(Vanzari[Suma]). Pune-l într-un tabel, pe luni, apoi alege un singur oraș. Formula e aceeași, cifra se schimbă.', 'Faci coloane calculate pentru orice. Dacă cifra trebuie să asculte de filtre, fă o măsură.', 'Power BI coloană calculată sau măsură explicat')
            : web ? S('Structură și aspect', 'learn', 1, 'HTML spune ce este fiecare lucru, CSS spune cum arată. Ține-le separat în minte și știi mereu unde cauți problema.', 'Fă un titlu, un paragraf și un buton. Din CSS schimbă doar culoarea butonului, apoi doar spațiul din jurul lui.', 'Schimbi zece proprietăți deodată. Schimbă una, reîncarcă, uită-te.', 'HTML și CSS explicate de la zero')
            : git ? S('Ce ține minte Git', 'learn', 1, 'Un fișier trece prin trei locuri: folderul tău, zona de pregătire (staging) și istoric. git add îl pune în pregătire, git commit îl trece în istoric.', 'Schimbă un rând în note.txt și rulează git diff. Vezi exact ce s-a schimbat, înainte să salvezi.', 'Salvezi totul cu mesajul „modificări”. Scrie ce ai schimbat și de ce, pentru tine de peste o lună.', 'Git add commit diff explicat simplu')
            : S('Date, decizii, repetiții', 'learn', 1, 'Orice program e făcut din trei piese: păstrezi date, iei decizii, repeți lucruri. Le luăm pe rând și scrii câte un exemplu pentru fiecare.', 'Programul primește nota 7. Dacă e cel puțin 5, scrie „promovat”, altfel „restanță”. Apoi îl pui să facă asta pentru cinci note.', 'Copiezi codul și ți se pare că l-ai înțeles. Schimbă o cifră și spune înainte ce va afișa.', `${name} variabile condiții bucle explicate`),
          S('Rezolvă fără să te uiți', 'practice', 1, 'Închide tutorialul și scrie singur. Când te blochezi, scrie într-o propoziție ce te așteptai să se întâmple și ce s-a întâmplat. De obicei acolo e răspunsul.', web ? 'Refă din memorie pagina de ieri. Deschide originalul abia la final și notează ce ai uitat.' : git ? 'Strică intenționat un fișier deja salvat, apoi adu-l înapoi cu git restore note.txt.' : sql || xls || pbi ? 'Găsește cea mai mare cheltuială din fiecare lună. Întâi pe hârtie, cu cinci rânduri, apoi pe date reale.' : adv ? 'Ia o funcție scrisă de tine acum o lună și rescrie-o fără să te uiți. Compară: care e mai ușor de citit și de ce?' : 'Media unei liste de numere. Prima dată cu o buclă scrisă de tine, a doua oară cu funcția gata făcută.', 'Cauți soluția după două minute. Dă-ți zece: în ele se învață.', `${name} exerciții rezolvate începători`),
        ]),
        P('Un proiect al tău', 'Ai ceva mic, util, făcut de tine.', 0.45, [
          S('Alege o problemă reală', 'project', 0.5, 'Cel mai bun proiect rezolvă ceva care te enervează pe tine. Așa știi exact când e gata.', 'Ia-ți cheltuielile din ultima lună și află pe ce dai cei mai mulți bani.', 'Alegi „un Instagram mai bun”. Taie până rămâne o singură funcție.', `${name} idei de proiecte pentru începători`),
          S('Construiește în pași mici', 'project', 1.5, 'Fă întâi varianta cea mai simplă care merge. Abia apoi adaugi câte un lucru, iar după fiecare verifici.', 'Varianta 1 citește datele. Varianta 2 face totalul. Varianta 3 îl desparte pe categorii.', 'Scrii o oră fără să rulezi nimic. Rulează după fiecare câteva rânduri, ca să știi care a stricat.', `${name} proiect pas cu pas`),
          S('Citește ce au făcut alții', 'learn', 1, 'Deschide un proiect mic făcut de cineva mai bun și urmărește o singură bucată, de la început la sfârșit.', 'Spune în cuvinte, rând cu rând, ce face bucata aceea. Unde nu poți, ai găsit ce înveți mâine.', 'Încerci să înțelegi tot proiectul. O bucată de 20 de rânduri ajunge.', `${name} proiect simplu explicat`),
        ]),
        P('Nivel profesionist', goal, 0.25, [
          S('Încearcă să-l strici', 'practice', 1, 'Lucrul bun merge și când primește date ciudate. Scrie ce ar trebui să iasă în cazurile rare și verifică.', 'Trei cazuri: nimic, o singură valoare, o valoare negativă. Pentru fiecare, scrie rezultatul înainte să rulezi.', 'Verifici doar cazul care știi că merge.', `${name} testare și depanare`),
          S('Arată-l cuiva', 'project', 1, 'Pune proiectul undeva unde poate fi văzut și scrie cum se folosește. Apoi cere unui om mai avansat două observații.', 'Trei rânduri: ce face, cum îl pornești, o captură de ecran.', 'Te aperi când primești critici. Notează-le și decide a doua zi.', `cum prezinți un proiect ${name}`),
        ]),
      ];
    }
    case 'sport': {
      const run = /alerg|maraton/.test(n), swim = /\binot/.test(n), yoga = /yoga|stretch/.test(n), bike = /ciclism/.test(n), ball = /tenis|fotbal|baschet|\bbox/.test(n);
      const next = run ? (adv ? 'Marți: 6 reprize de 3 minute în ritm alert, cu 2 minute ușor între ele. Duminică: o alergare lungă, în ritm de conversație.' : 'Luni: 2 minute alergat, 2 minute mers, de 6 ori. Joi: 3 cu 2, de 5 ori.') : '';
      const timed = swim || yoga || ball || bike;
      const first = run ? adv ? '30 de minute ușor, în ritm de conversație. Dacă nu poți spune o propoziție întreagă, încetinește.' : 'Luni: 1 minut alergat, 2 minute mers, de 7 ori. Joi: la fel, de 8 ori. Ar trebui să poți vorbi în timp ce alergi.' : swim ? 'De 6 ori câte 25 m, cu pauză cât respiri de zece ori. Numără brațele: dacă sunt mai puține la același timp, tehnica e mai bună.' : yoga ? 'Cinci poziții, câte cinci respirații fiecare. Dacă îți ții respirația, ai intrat prea adânc: ieși puțin.' : bike ? '30 de minute pe plat, într-un ritm în care poți vorbi. Ține o cadență ușoară, fără să împingi greu în pedale.' : ball ? '10 minute de încălzire, 15 minute o singură lovitură sau mișcare, 5 minute de joc liber.' : '5 minute de încălzire, apoi 3 serii de 8 genuflexiuni, cu un minut și jumătate pauză. Ultimele două repetări să fie grele, dar curate.';
      return [
        P('Tehnică și obicei', 'Te miști corect, de 3 ori pe săptămână.', 0.3, [
          S('Tehnica, înainte de efort', 'learn', 0.8, 'Înainte de intensitate vine tehnica. Uită-te la mișcarea explicată de un antrenor, apoi fă-o încet, până îți iese la fel de fiecare dată.', run ? 'Aleargă 30 de secunde și ascultă pașii. Dacă se aud tare, scurtează pasul și calcă mai aproape de tine.' : swim ? 'Împinge-te de la perete și alunecă cu fața în apă. Vezi cât de departe ajungi fără să dai din brațe.' : 'Filmează-te din lateral, trei repetări, și compară spatele și genunchii cu cei din video.', 'Copiezi viteza antrenorului. Copiază-i întâi pozițiile.', `${name} tehnica corectă pentru începători`),
          S('O sesiune ușoară', 'practice', 1, 'Fă mai puțin decât crezi că poți. În primele două săptămâni construim obiceiul, nu forma. Dacă ai o problemă de sănătate, întreabă întâi un medic.', first, 'Începi tare și te lași după o săptămână. Termină cu poftă de încă puțin.', `${name} antrenament pentru începători`),
          S('Jurnalul de două rânduri', 'review', 0.3, 'După fiecare sesiune scrie ce ai făcut și cum a fost. De la o zi la alta nu vezi progresul, pe hârtie îl vezi.', run ? '„Luni: 7 reprize, ușor. Joi: 8 reprize, m-a înțepat la a șasea.”' : timed ? '„Luni: 20 de minute, ușor. Joi: 25 de minute, mediu.”' : '„Luni: 3×8, ușor. Joi: 3×10, mediu.”', 'Notezi doar zilele bune. Cele proaste îți spun mai mult.', `${name} cum îți urmărești progresul`),
        ]),
        P('Progres constant', 'Crești treptat, fără să te accidentezi.', 0.45, [
          S('Puțin mai mult decât data trecută', 'learn', 0.6, 'Corpul se adaptează doar dacă îi ceri un pic în plus. Un singur lucru deodată: mai lung, mai des sau mai greu.', run ? adv ? 'Ai 6 reprize de 3 minute? Săptămâna viitoare faci 7, în același ritm. Abia apoi încerci mai repede.' : 'Săptămâna asta alergi 2 minute și mergi 2. Săptămâna viitoare 3 cu 2. Viteza rămâne pe loc.' : timed ? 'Săptămâna 1: 20 de minute. Săptămâna 2: 25. Săptămâna 3: tot 25, cu un exercițiu puțin mai greu.' : 'Săptămâna 1: 3×8. Săptămâna 2: 3×10. Săptămâna 3: aceeași mișcare, puțin mai grea, din nou 3×8.', 'Crești tot deodată. Dacă ai mărit durata, nu mări și ritmul.', `${name} cum progresezi corect`),
          S('Sesiunea principală', 'practice', 1.2, 'Urmează un program făcut de un antrenor și ține-te de el patru săptămâni. Programul bun e cel pe care îl termini.', next || first, 'Schimbi programul în fiecare săptămână și nu afli niciodată ce funcționa.', `${name} program 8 săptămâni începători`),
          S('Verifică recuperarea', 'review', 0.4, 'Te faci mai puternic între antrenamente, nu în timpul lor. Întreabă-te cinstit: câte ore ai dormit și ce te doare?', 'Sub 7 ore de somn sau o durere care crește? Azi faci varianta ușoară, la jumătate.', 'Confunzi febra musculară cu durerea de articulație. Febra musculară cedează la mișcare ușoară; la durerea de articulație te oprești.', `recuperare după ${name}`),
        ]),
        P('Obiectivul tău', goal, 0.25, [
          S('Antrenament ca în ziua cea mare', 'practice', 1.2, 'Repetă condițiile obiectivului tău: aceeași oră, același echipament, același loc dacă se poate.', run ? 'Aleargă traseul pe care vrei să-l termini, dar mai încet cu un minut pe kilometru.' : 'Fă încălzirea completă și mișcarea principală exact în ordinea din ziua testului.', 'Încerci pantofi sau mâncare noi chiar în ziua cea mare.', `${name} pregătire obiectiv`),
          S('Testează-te', 'project', 1, 'Repetă ce ai făcut în prima săptămână, în aceleași condiții, și pune cifrele una lângă alta.', run ? 'Același traseu, aceeași oră. Compară timpul și, mai ales, cum respirai la final.' : 'Aceeași mișcare, aceeași greutate. Câte repetări curate faci acum?', 'Te testezi în fiecare săptămână. O dată pe lună e destul.', `${name} test de progres`),
        ]),
      ];
    }
    case 'materie': {
      const stat = /statistic/.test(n), eco = /econom/.test(n), db = /baze de date/.test(n), mate = /matematic|fizic|chimi|contabil|finant/.test(n);
      const calc = stat || eco || db || mate;
      return [
        P('Înțelege ideile mari', 'Poți explica materia unui coleg.', 0.3, [
          S('Harta materiei', 'learn', 0.8, 'Înainte de detalii, deschide cuprinsul și desenează legăturile dintre capitole. Se învață mai ușor când știi unde se pune fiecare lucru.', stat ? 'Pe o pagină: „date” duce la „medie și dispersie”, care duce la „distribuții”, apoi la „estimare” și „teste”. Pe săgeți scrii de ce.' : 'O pagină cu 5-7 noțiuni mari și săgeți între ele. Pe fiecare săgeată scrii un cuvânt: „produce”, „depinde de”, „se opune”.', 'Copiezi cuprinsul. Harta începe când tragi săgeți.', `${name} introducere explicată simplu`),
          S('Explică pe românește', 'learn', 1, 'Citește un subcapitol, închide cartea și explică-l ca unui coleg din anul întâi. Unde te încurci, acolo nu ai înțeles încă.', stat ? 'Două grupe au media 7. În prima toți au 7, în a doua jumătate au 4 și jumătate 10. Abaterea standard îți spune exact diferența asta.' : eco ? 'De ce se scumpesc roșiile iarna? Explică în patru propoziții, fără cuvintele „cerere” și „ofertă”, apoi pune-le la loc.' : db ? 'De ce nu scrii numele profesorului lângă fiecare notă? Pentru că, dacă se schimbă, ai o mie de locuri de corectat. Asta e normalizarea.' : 'Alege noțiunea cea mai grea din capitol și explic-o în 5 propoziții, cu un exemplu din viața reală și fără termeni tehnici.', 'Folosești cuvintele din carte. Dacă nu poți înlocui un termen, încă nu e al tău.', `${name} explicat pe înțeles`),
          S('Întrebări din memorie', 'review', 0.6, 'Transformă fiecare titlu într-o întrebare și răspunde în scris, fără să te uiți.', stat ? '„Media și mediana” devine „Când e mediana mai cinstită decât media?”. Gândește-te la salarii.' : !calc ? 'Titlul „Cauzele…” devine „Care cauză a contat cel mai mult și de ce?”. Răspunde în scris, apoi verifică.' : eco ? '„Cererea și oferta” devine „De ce crește prețul când scade oferta?”. Răspunde în scris, apoi verifică.' : 'Titlul devine întrebare: „De ce…?” sau „Când folosesc…?”. Răspunde în două propoziții, apoi verifică.', 'Subliniezi cu markerul și simți că ai învățat. Închide cartea și verifică.', 'cum înveți pentru examen testare activă'),
        ]),
        P(calc ? 'Exerciții ca la examen' : 'Răspunsuri ca la examen', calc ? 'Rezolvi singur problemele tip.' : 'Construiești singur un răspuns complet.', 0.45, [
          calc ? S('O problemă, de două ori', 'practice', 1, 'Ia o problemă rezolvată la seminar și refă-o pe foaie albă. Compară fiecare rând. Apoi schimbă cifrele și rezolv-o din nou.', stat ? 'Notele 4, 6, 8. Media: 6. Abaterile: −2, 0, 2. Pătratele: 4, 0, 4. Dispersia populației: 8 împărțit la 3, adică 2,67. Acum fă la fel cu 5, 5, 8.' : 'Scrie în dreapta fiecărui rând de ce l-ai făcut: „aici izolez x”, „aici aplic definiția”. Rândul fără motiv e cel de recitit.', 'Te uiți la rezolvare și dai din cap. A urmări și a rezolva sunt lucruri diferite.', `${name} probleme rezolvate pas cu pas`)
            : S('Un răspuns complet', 'practice', 1, 'Ia un subiect și scrie răspunsul în 15 minute, din memorie: ideea, argumentul, exemplul, concluzia.', 'Prima propoziție răspunde direct la întrebare. Restul o susțin. Dacă ai scris jumătate de pagină până la răspuns, mută-l sus.', 'Scrii tot ce știi despre temă. Scrie doar ce ți s-a cerut.', `${name} cum răspunzi la examen`),
          S('Amestecă subiectele', 'practice', 1, 'Nu face zece la fel la rând. La examen trebuie să recunoști singur despre ce e vorba.', calc ? 'Cinci probleme din capitole diferite. Înainte să calculezi, scrie doar metoda pentru fiecare.' : 'Trage la sorți trei titluri din capitole diferite și fă un plan de cinci rânduri pentru fiecare.', 'Exersezi doar ce îți iese, fiindcă e plăcut.', `${name} subiecte de examen`),
          S('Repetă la intervale', 'review', 0.5, 'Revino la capitol după o zi, după trei zile, apoi după o săptămână. De fiecare dată îți vei aminti mai mult, cu mai puțin efort.', 'Azi capitolul 3, cinci întrebări din capitolul 2 și două din capitolul 1.', 'Lași recapitularea pentru noaptea dinainte.', 'repetiția spațiată cum se face'),
        ]),
        P('Gata de examen', goal, 0.25, [
          S('Subiect cronometrat', 'project', 1.5, 'Fă un subiect din anii trecuți, în timpul real și fără notițe. Îți arată mai cinstit decât o recitire unde ești.', 'Corectează după barem și notează capitolele la care ai pierdut cele mai multe puncte. De acolo începi mâine.', 'Rămâi blocat la prima întrebare grea. Marcheaz-o, treci mai departe și revino.', `${name} model de examen rezolvat`),
          S('Repară ce a scăpat', 'practice', 1, 'Ia cele două capitole la care ai pierdut puncte și lucrează doar la ele.', 'Pentru fiecare greșeală scrie un rând: n-am știut, m-am grăbit sau n-am înțeles cerința. Se repară diferit.', 'Refaci tot subiectul, în loc să repari cele două locuri.', `${name} greșeli frecvente la examen`),
        ]),
      ];
    }
    case 'creativ': {
      const scris = /scris|scriere/.test(n), foto = /fotograf|video|montaj/.test(n), dig = /design/.test(n);
      return [
        P('Ochiul și mâna', 'Stăpânești uneltele de bază.', 0.3, [
          scris ? S('Ce ține un text în picioare', 'learn', 1, 'Un text bun are o singură idee și un cititor clar. Înainte să scrii, spune-ți cui îi scrii și ce vrei să simtă.', 'Ia un paragraf care îți place și taie toate adjectivele. Ce s-a pierdut? Acum știi ce făceau acolo.', 'Începi cu o introducere lungă. Șterge primul paragraf și vezi dacă lipsește cuiva.', 'cum scrii un text bun începători')
            : S('Lumină, compoziție, contrast', 'learn', 1, 'Aproape tot ce îți place într-o imagine vine din trei lucruri: unde cade lumina, unde stă subiectul și cât se desparte de fundal. Luăm câte unul.', foto ? 'Fotografiază aceeași cană la geam, din trei părți: cu lumina în față, din lateral, din spate. Pune-le alături.' : dig ? 'Ia un afiș care îți place și închide ochii pe jumătate. Ce vezi primul? Cum au făcut să fie primul?' : 'Desenează un măr folosind doar trei tonuri: deschis, mediu, închis. Fără contur.', 'Cumperi echipament nou. Telefonul sau un creion ajung pentru primele luni.', `${name} compoziție și lumină începători`),
          S('Copiază un maestru', 'practice', 1, 'Refă o lucrare simplă a cuiva pe care îl admiri. Când copiezi, observi alegeri pe care privind nu le vezi.', scris ? 'Copiază de mână o pagină care îți place. Apoi scrie una despre strada ta, cu aceleași lungimi de propoziții.' : 'O singură lucrare, 30 de minute. La final scrie două decizii pe care tu nu le-ai fi luat.', 'O prezinți drept a ta. E exercițiu, rămâne în caiet.', `${name} exerciții pentru începători`),
          S('Zece minute pe zi', 'review', 0.5, 'Zece minute zilnic bat o după-amiază pe lună. Mâna învață când revii.', scris ? 'Descrie în cinci propoziții un om văzut azi în metrou, fără să spui ce crezi despre el.' : 'Același obiect, șapte zile la rând. Uită-te duminică la toate șapte.', 'Aștepți inspirația. Pornește cronometrul; vine pe drum.', `${name} exerciții zilnice`),
        ]),
        P('Stilul tău', goal, 0.7, [
          S('O serie de cinci', 'project', 1.5, 'Cinci lucrări pe aceeași temă. Primele două ies previzibile; de la a treia începi să cauți, și acolo apare stilul.', scris ? 'Cinci scene de o pagină, toate în aceeași bucătărie, cu alți oameni.' : '„București noaptea”, în cinci cadre, toate de la nivelul străzii.', 'Schimbi tema după două. Rămâi până la cinci.', `${name} idei de proiect personal`),
          S('Cere critică, nu laude', 'practice', 1, 'Arată lucrarea unui om care se pricepe și întreabă-l concret. Notează ce se repetă de la o persoană la alta.', 'Întreabă: „Ce ai schimba mai întâi?” și „Unde ți-a fugit atenția?”.', 'Explici lucrarea înainte să o arăți. Taci și vezi ce înțelege singur.', `${name} feedback și corectură`),
          S('Refă o lucrare veche', 'review', 1, 'Ia ceva făcut acum două săptămâni și fă-l din nou, fără să te uiți la original. Apoi pune-le alături.', 'Notează un lucru mai bun și unul care s-a pierdut. Și cel pierdut merită recuperat.', 'O arunci pe cea veche. Ea e dovada că înveți.', `${name} înainte și după progres`),
        ]),
      ];
    }
    default: {
      const gatit = /\bgati|bucatar|\bcopt|patiser/.test(n), vorbit = /public speaking|prezent|vorbit|oratorie/.test(n), sah = /\bsah\b/.test(n);
      const first = gatit ? 'Fă o omletă de trei ori la rând: foc mic, mediu, mare. Gustă-le pe toate. Ai învățat ce face căldura, nu o rețetă.' : vorbit ? 'Spune în 60 de secunde ce ai făcut ieri. A doua oară, începe direct cu momentul cel mai interesant. Simți diferența?' : sah ? 'Pune pe tablă două turnuri și regele tău contra regelui advers. Împinge-l spre margine, linie cu linie, până la mat.' : 'Alege cea mai mică bucată care are un rezultat vizibil și fă-o azi de trei ori, schimbând de fiecare dată un singur lucru.';
      const weak = gatit ? 'Orezul iese lipicios? Fă trei porții mici, fiecare cu altă cantitate de apă, și notează care a ieșit.' : vorbit ? 'Te blochezi la început? Exersează doar primele 30 de secunde, de zece ori, în picioare.' : sah ? 'Pierzi piese din neatenție? Înainte de fiecare mutare, spune ce amenință adversarul. Joacă zece partide așa.' : 'Dacă te încurci mereu în același loc, taie locul acela și repetă-l singur, de zece ori.';
      return [
        P('Bazele', 'Știi din ce se compune și ai făcut primul pas.', 0.3, [
          S('Harta abilității', 'learn', 0.8, `Scrie pe o foaie abilitățile mici din care se compune: ${name}. Lângă fiecare, notează cum arată când e făcută bine.`, gatit ? 'Tăiat, căldură, sare, timp. Patru lucruri mici, care intră în orice rețetă.' : vorbit ? 'Voce, structură, privire, emoții. Fiecare se antrenează separat.' : sah ? 'Mutări, tactică, finaluri, deschideri. Le învățăm chiar în ordinea asta.' : 'Uită-te la cineva foarte bun și numără ce face: de obicei sunt patru-cinci lucruri mici, legate frumos.', 'Vrei să le înveți pe toate deodată. Încercuiește unul.', `${name} pentru începători`),
          S('Prima încercare', 'learn', 1, 'Începem cu mâinile, nu cu teoria. După ce ai încercat o dată, explicațiile capătă sens.', first, 'Schimbi trei lucruri deodată și nu mai știi care a contat.', `${name} prima lecție`),
          S('Spune-o din memorie', 'review', 0.5, 'Scrie tot ce-ți amintești din ultima sesiune, fără să te uiți. Golurile sunt lista de azi.', 'Fă cinci întrebări acum și răspunde la ele mâine, înainte să începi.', 'Recitești notițele. Scrie întâi, citește după.', 'cum înveți eficient recuperare activă'),
        ]),
        P('Practică țintită', 'Faci singur lucrurile de bază, corect.', 0.4, [
          S('Partea cea mai slabă', 'practice', 1, 'Lucrează exact la ce îți iese cel mai prost. E incomod, și tocmai de aceea se vede repede.', weak, 'Repeți ce știi deja, fiindcă iese frumos.', `${name} greșeli frecvente`),
          S('Întreabă pe cineva mai bun', 'practice', 1, 'Arată ce ai făcut și cere două lucruri de îmbunătățit, nu o părere generală.', 'Întreabă: „Ce ai schimba mai întâi?”. Apoi repară doar acel lucru și arată din nou.', 'Ceri păreri de la cinci oameni deodată. Unul bun ajunge.', `${name} sfaturi de la profesioniști`),
        ]),
        P('Proiect real', goal, 0.3, [
          S('Du ceva la capăt', 'project', 1.5, 'Alege un proiect mic care te apropie de obiectiv și termină-l. Când te blochezi, ai găsit următoarea lecție.', gatit ? 'O masă pentru patru prieteni: un fel principal și ceva dulce. Scrie orele invers, de la servit la cumpărături.' : vorbit ? 'O prezentare de cinci minute în fața a trei colegi, cu o singură idee de ținut minte.' : 'Scrie înainte cum arată „gata”, în două rânduri. Așa știi când te oprești.', 'Tot adaugi. Termină varianta mică, apoi faci alta.', `${name} proiect pentru începători`),
          S('Învață pe altcineva', 'review', 1, 'Ia un începător și explică-i un singur lucru din ce ai învățat. Unde te poticnești, acolo mai ai de lucrat.', 'Dă-i zece minute și lasă-l pe el să facă. Tu doar te uiți și întrebi.', 'Faci în locul lui. Ține mâinile la spate.', `cum explici ${name}`),
        ]),
      ];
    }
  }
}

/** Ce îți cere Kai când revii la un pas. Repetiția identică plictisește; una cu o țintă nouă te crește. */
const AGAIN = [
  'Începe direct cu locul în care te-ai încurcat data trecută. Zece minute doar acolo, apoi totul, o dată.',
  'Azi fără notițe și fără video. Unde te oprești, acolo e golul: verifică doar bucata aceea și reia.',
  'Crește un singur lucru: durata, ritmul sau dificultatea. Restul rămâne exact ca data trecută.',
  'Înregistrează-te sau arată-i cuiva. Notează un lucru reușit și unul de reparat, apoi repară-l pe loc.',
  'De la cap la coadă, chiar dacă greșești. Notezi greșelile abia la final și alegi una de reparat mâine.',
  'Spune cu voce tare ce faci și de ce. Unde taci, acolo mai e ceva de înțeles.',
  'Pune-l alături de ceva învățat mai demult și treci de la unul la altul. Așa înveți să alegi, nu doar să repeți.',
  'Fă-l o singură dată, fără repetiție înainte. Afli cât a rămas cu adevărat.',
];
const WARM = 'Fă încălzirea, apoi mișcarea principală o singură dată, fără repetiție. Afli cât a rămas cu adevărat.';
const AGAIN_KIND: Partial<Record<StepKind, string>> = {
  learn: 'Înainte să recitești, spune cu voce tare ce ții minte. Apoi verifică doar ce a lipsit.',
  review: 'Fă-o din nou și pune rezultatul lângă cel de data trecută. Ce s-a schimbat?',
  project: 'Continuă de unde ai rămas. Alege o singură bucată pe care o termini azi și scrie ce urmează.',
};
const AGAIN_STEP: Record<string, string> = {
  'Subiect cronometrat': 'Ia alt subiect, cu același timp și fără notițe. Compară punctajul cu cel de data trecută.',
  'Cântă pentru cineva': 'Aceeași piesă, alt ascultător. Înainte să începi, alege un singur lucru la care ești atent.',
};
/** `n` = de câte ori ai făcut deja pasul (minimum 1). La sport nu cerem niciodată nimic fără încălzire. */
export function againText(n: number, kind: StepKind = 'practice', sport = false, title = ''): string {
  const i = (n - 1) % AGAIN.length;
  return AGAIN_STEP[title] ?? AGAIN_KIND[kind] ?? (sport && i === AGAIN.length - 1 ? WARM : AGAIN[i]);
}

/** Pași care au rost o singură dată: alegi, testezi, arăți. */
const ONCE = new Set(['Vezi unde ești', 'Alege piesa potrivită', 'Fă să meargă ceva', 'Alege o problemă reală', 'Citește ce au făcut alții', 'Arată-l cuiva', 'Testează-te', 'Refă o lucrare veche', 'Prima încercare']);

/** De câte ori revii la un pas ca etapa să țină cât a promis planul. Explicațiile le reiei o dată, exercițiile de mai multe ori. */
export function roundsFor(steps: StepT[], sessions: number): number[] {
  const fixed: number[] = steps.map((s) => (ONCE.has(s.title) ? 1 : s.kind === 'learn' ? 2 : 0));
  // Pașii scurți încap mai mulți într-o zi, deci socotim în sesiuni pline, nu în bucăți.
  const work = steps.reduce((a, s, i) => a + (fixed[i] ? 0 : Math.min(1, s.mult)), 0), taken = steps.reduce((a, s, i) => a + fixed[i] * Math.min(1, s.mult), 0);
  const each = Math.min(16, Math.max(2, Math.round((sessions - taken) / Math.max(1, work))));
  return fixed.map((x) => x || each);
}

/** Nivelul schimbă planul: cine știe deja nu ia bazele de la capăt, ci începe cu un test cinstit. */
export function forLevel(phases: PhaseT[], level: string, name: string): PhaseT[] {
  const some = /încercat/i.test(level), ok = /descurc/i.test(level), adv = /avansat/i.test(level);
  if (!some && !ok && !adv) return phases;
  const test = S('Vezi unde ești', 'review', 0.8, 'Înainte să mergem mai departe, arată-ți ce știi deja. Fă ceva complet, fără pregătire, și notează cinstit unde ai ezitat.',
    'Împarte o foaie în două: „iese singur” și „mă gândesc”. Coloana a doua e planul primei săptămâni.', 'Sari peste test fiindcă „știi bazele”. Un gol mic de aici se simte la fiecare pas de mai târziu.', `${name} test de nivel`);
  if (!some) phases = phases.map((ph) => ({ ...ph, steps: ph.steps.map((s) => ({ ...s, video: s.video.replace(/ (pentru )?începători/, adv ? ' avansat' : '') })) }));
  if (some) return phases.map((ph, i) => (i ? ph : { ...ph, steps: [test, ...ph.steps] }));
  const [base, ...rest] = phases;
  const keep = base.steps.filter((s) => s.kind !== 'learn');
  const first: PhaseT = { title: adv ? 'Golurile rămase' : 'Fixează bazele', outcome: 'Știi exact ce îți lipsește.', share: adv ? 0.1 : 0.15, steps: [test, ...(adv ? keep.slice(-1) : keep)] };
  const total = rest.reduce((a, p) => a + p.share, 0);
  return [first, ...rest.map((p) => ({ ...p, share: (p.share / total) * (1 - first.share) }))];
}

// Căutarea de poze merge bine doar în engleză și doar unde o imagine chiar explică ceva.
const EN: [RegExp, string][] = [
  [/chitar/, 'guitar chord'], [/pian/, 'piano'], [/vioar/, 'violin'], [/\btob[ae]/, 'drum kit'], [/ukulele/, 'ukulele'], [/saxofon/, 'saxophone'], [/flaut/, 'flute'],
  [/alerg|maraton/, 'running'], [/inot/, 'swimming stroke'], [/\bbox/, 'boxing stance'], [/yoga/, 'yoga pose'], [/flotar/, 'push-up exercise'], [/tenis/, 'tennis stroke'], [/baschet/, 'basketball shooting'], [/fotbal/, 'football training'], [/\bsah\b/, 'chess opening'], [/sala|fitness|forta|calistenic/, 'strength training exercise'], [/ciclism/, 'cycling posture'],
  [/statistic/, 'normal distribution curve'], [/microecon|macroecon|econom/, 'supply and demand curve'], [/contabil/, 'balance sheet'], [/baze de date|\bsql\b/, 'entity relationship diagram'], [/fizic/, 'physics diagram'], [/chimi/, 'chemistry diagram'], [/biolog/, 'cell diagram'], [/matematic/, 'function graph mathematics'],
  [/python/, 'python code'], [/algoritm/, 'algorithm flowchart'], [/\bgit(hub)?\b/, 'git branches diagram'], [/machine learning|\bai\b/, 'neural network diagram'], [/html|\bcss\b|\bweb/, 'web page structure'],
  [/fotograf/, 'rule of thirds'], [/desen/, 'perspective drawing'], [/pictur/, 'color wheel'], [/caligraf/, 'calligraphy strokes'], [/design/, 'color wheel'],
];
export function pictureQuery(name: string): string | undefined {
  const n = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return EN.find(([re]) => re.test(n))?.[1];
}

export const ytSearch = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

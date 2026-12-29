<div align="center">

<img src="public/icon-192.png" width="88" alt="Kai, the Kairos mascot: a yellow stopwatch">

# Kairos

**One calm place for a student's deadlines, focus, learning, meals and money.**

An installable, offline-first web app for iPhone and PC, with encrypted local storage, conflict-safe sync and an AI tutor that has to cite sources it really found.

React 19 · TypeScript 7 · Vite 8 · Supabase (Postgres, Auth, Edge Functions) · Cloudflare Workers · Claude API

</div>

![Today screen on desktop: the next task to start, a live countdown and the upcoming deadlines](docs/screenshots/desktop-today.png)

<p align="center">
  <img src="docs/screenshots/phone-today.png" width="24%" alt="Today, on a phone">
  <img src="docs/screenshots/phone-learn.png" width="24%" alt="Learning plans, on a phone">
  <img src="docs/screenshots/phone-life.png" width="24%" alt="Meals and calories, on a phone">
  <img src="docs/screenshots/phone-money-light.png" width="24%" alt="Expenses in the light theme, on a phone">
</p>

<p align="center"><sub>Screenshots use invented data. The interface is in Romanian, because its first user is.</sub></p>

**Contents:** [Why](#why-it-exists) · [Features](#what-it-does) · [What is different](#what-makes-it-different) · [Design](#design) · [Architecture](#architecture) · [Engineering](#engineering-highlights) · [Security and privacy](#security-and-privacy) · [Testing](#testing) · [How it was built](#how-it-was-built) · [Skills](#skills-this-project-shows) · [Status](#status-and-limits) · [Run it](#run-it-locally)

## Why it exists

*Kairos* is the Greek word for the right moment, as opposed to *chronos*, time that merely passes.

It started from an ordinary problem at the Bucharest University of Economic Studies (ASE). Deadlines live in Moodle, meetings in Google Calendar, expenses in a notes app, and calories and language lessons in two more apps. Every one of them asks for attention, and none answers the only question that matters at 5 pm: **what should I do now?**

Kairos collects those deadlines, picks one thing to start with, and keeps the rest out of the way.

Constraints that shaped every decision:

- **Close to zero budget.** No paid Apple developer account, so it is a web app installed from the browser. Hosting and database run on free tiers; only the AI costs money, per use.
- **Two devices, unreliable signal.** It has to work on the metro and catch up later.
- **Personal data.** Spending, body weight and coursework deserve more care than a hobby project usually gives them.

## What it does

| Area | What you can do |
|---|---|
| **Today** | See one suggested task, why it was chosen and a live countdown. Add tasks in plain Romanian: `ședință joi la 19` becomes a task on Thursday at 19:00. |
| **Calendar** | See a month view coloured by four priority tiers: faculty, student organisation, personal, fun. Overlay a read-only Google Calendar from any Google account. |
| **Moodle import** | Link the university calendar once. Assignments and quizzes then arrive by themselves, and move when the professor moves them. |
| **Focus** | Run a 30, 45 or 60 minute session tied to a task. |
| **Learn anything** | Tell Kai what you want to learn, for what and by when. You get a phased plan with a worked example, a typical mistake and an exercise for each step, then short daily sessions. |
| **Spanish** | Take short lessons that recognise, produce, listen and match, scheduled by spaced repetition. |
| **Meals** | Type `2 ouă și o felie de pâine` and get calories and macros, or photograph the plate. Daily targets come from your profile. |
| **Money** | Type `25 lei bolt`. The amount and category are understood, and the tips are calculated from your own spending. |
| **Every day** | Read one quote from a philosopher or major author, always shown with its source work. |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/desktop-calendar-light.png" alt="Calendar on desktop, light theme"></td>
<td width="50%"><img src="docs/screenshots/desktop-plan.png" alt="A learning plan for SQL, with today's step and a worked example"></td>
</tr>
<tr>
<td align="center"><sub>Calendar, light theme</sub></td>
<td align="center"><sub>A learning plan: today's step, example, common mistake</sub></td>
</tr>
</table>

## What makes it different

Good apps exist for each of these jobs. Kairos is about what becomes possible when they share one place and one set of principles.

| Typical approach | Kairos |
|---|---|
| A list of everything you owe | **One next step, with a reason.** If nothing is finished today, it proposes the shortest university task due this week. After that, it picks the task with the least slack, not simply the nearest deadline. |
| Deadlines typed in by hand | **They come from the university's own Moodle.** Tasks you wrote yourself are matched with the imported ones, not duplicated. |
| A chatbot that writes a plausible plan | **A tutor with checks.** Links appear in a plan only if they came up in Kai's actual web search. A quote without a source that was really found is rejected. |
| Useless when the server is down | **Local first.** Tasks, meals, money, Spanish and basic learning plans work offline, without AI. |
| "Last write wins" sync | **A three-way merge.** Edits made on two offline devices are combined. |
| Calorie tracking that always shows numbers | **A "no numbers" mode**, plus safety floors under the daily target. |
| Tools built for English | **Romanian first**, from everyday phrasing to `1.250,50` number formats, local foods and expense categories. |

## Design

The aim was something playful but precise: an app that is pleasant to open and quick to leave.

- **Kai, the mascot,** is a yellow stopwatch with five moods. It blinks, reacts, and holds a fork on the meals screen and money on the expenses screen. It gives feedback without adding text.
- **One accent colour.** Yellow belongs to Kai and to adding things. The four tier colours carry meaning and are never decoration.
- **Numbers are first-class.** Countdowns use a monospaced face with rolling digits, so nothing jumps as they change.
- **Two real layouts.** The phone gets bottom tabs and sheets that slide up. The desktop gets a sidebar, two columns and keyboard shortcuts (`1`–`5` to navigate, `N` to add).
- **Dark first, light equal.** Each theme has its own tuned palette, not an inverted copy.
- **Accessible motion.** Animations respect `prefers-reduced-motion`, dialogs close with `Esc`, and controls are labelled for screen readers.

Typography: Bricolage Grotesque for headings, Geist for the interface and Geist Mono for time. All are self-hosted, so no font request leaves the app's own domain. There is no UI kit; the components and the animated mascot are custom.

## Architecture

```mermaid
flowchart LR
  subgraph Device["Phone or PC"]
    UI["React interface"] --> Domain["Domain logic<br/>pure TypeScript"]
    UI --> Store["Encrypted store<br/>AES-GCM, IndexedDB"]
    Store <--> Sync["Sync engine<br/>three-way merge"]
    SW["Service worker<br/>offline, updates"]
  end
  subgraph Supabase["Supabase, Frankfurt"]
    DB[("Postgres<br/>row-level security")]
    Auth["Auth"]
    Fn["Edge Functions"]
  end
  CF["Cloudflare Workers<br/>static hosting, CSP"] --> UI
  Sync <--> DB
  UI --> Auth
  UI --> Fn
  Fn --> Claude["Claude API<br/>web search, vision"]
  Fn --> Moodle["Moodle calendar"]
  UI --> GCal["Google Calendar<br/>read-only"]
```

| Folder | Role |
|---|---|
| [`src/domain`](src/domain) | Parsers, scheduling, nutrition, learning plans. Plain, testable logic with no React. |
| [`src/lib`](src/lib) | Encryption, storage, sync, sign-in, Google and photo handling. |
| [`src/screens`](src/screens), [`src/components`](src/components) | The interface. |
| [`supabase/functions`](supabase/functions) | `kai` (AI tutor and food photos), `moodle`, `username-login`, `remind`. |
| [`supabase/migrations`](supabase/migrations) | Tables, access policies, rate limits and AI budget, written in SQL. |

## Engineering highlights

**Sync that does not lose work.** Each collection is a versioned document. A write succeeds only on top of the version the device has seen ([`put_doc`](supabase/migrations/0003_sync.sql)); otherwise the client fetches, merges and retries. The [merge](src/lib/merge.ts) compares both sides with their last common version, so deletions need no tombstones. It also recognises its own write when the network drops the reply.

**Storage that notices tampering.** Every record is encrypted with AES-256-GCM using a key that scripts cannot export. An encrypted manifest tracks the version of each record, so a deleted, replaced or rolled-back record is refused at load ([`store.ts`](src/lib/store.ts)).

**An AI feature with a budget.** [`kai`](supabase/functions/kai/index.ts) reserves cost units before calling the model and settles the real cost afterwards, even when the call fails. There is a cap per user, a cap for the whole project and an allowlist. Replies must match a strict schema, and the API key never reaches the client.

**Learning grounded in research.** Plans use deliberate practice, active recall and spacing. Spanish scheduling is a simplified FSRS model, with recall estimated by half-life regression.

**Language parsing without AI.** Small deterministic parsers handle dates, quantities and prices in Romanian. They run instantly and offline, and they know that *marți* is Tuesday, not March.

**Calendar access separate from identity.** Any Google account's calendar can be linked without changing who you are signed in as. The app checks the `state` value and the granted scope, removes the token from the address bar and keeps it only in memory ([`google.ts`](src/lib/google.ts)).

## Security and privacy

- **Passwords** follow the NIST SP 800-63B approach: length over arbitrary rules, a strength estimate, and a breach check that sends only the first five characters of a hash.
- **Sign-in** gives the same answer for an unknown user and a wrong password. Delays grow with each failure, and an attacker using many addresses cannot lock the real owner out.
- **Isolation** is enforced in the database with row-level security, not only in the interface.
- **Browser hardening:** strict Content Security Policy, HSTS, no framing, no third-party scripts.
- **Photos** are resized and re-encoded on the device, which strips location metadata. Kairos does not store them.
- **GDPR by design:** explicit consent for body data that can be withdrawn on every device, full export, permanent account deletion, EU hosting, and [plain-language legal pages](public).

What it does **not** claim: synced data is protected by access rules, not end-to-end encryption, so the database administrator could technically read it.

## Testing

129 automated tests in 15 files cover the parts where a bug would cost the user something:

- **Randomised sync:** three simulated devices make random changes and must converge without losing an addition.
- **Real SQL:** migrations run on an in-process Postgres (PGlite), which tests access policies, login limits and the AI budget directly.
- **Failure paths:** tampered records, two open windows, writes that fail halfway, lost replies, signing out offline.
- **Calendar traps:** daylight saving changes, midnight, 30 February.

GitHub Actions is set up to run the tests and a production build on every push, with actions pinned to exact commits.

## How it was built

Kairos was built through **AI-assisted development**, and says so openly. I set the problem, the constraints, the features and the visual direction, tried the results and decided what had to change. The code was written with Claude Code, working from that direction.

The process mattered as much as the tool:

1. **Research first:** existing apps, learning science, Moodle's export formats and iOS limits.
2. **Interactive prototype**, rejected and redesigned until it stopped looking generic.
3. **Feature by feature**, with repeated reviews by separate AI critics for design, usability, code and security, aiming for at least 9 out of 10.
4. **Bugs became tests.** Many cases in [`critics.test.ts`](src/domain/critics.test.ts) are defects those reviews found.
5. **Deployment and hardening:** hosting, real accounts, legal pages, a desktop layout.

## Skills this project shows

| Area | In practice |
|---|---|
| **Product thinking** | Turning a personal problem into scope, priorities and trade-offs under a near-zero budget |
| **AI-assisted development** | Directing coding agents, setting acceptance criteria, running structured reviews |
| **Front end** | React, TypeScript, installable web apps, responsive design, animation, accessibility |
| **Back end and data** | Postgres, SQL functions, row-level security, serverless functions, sync |
| **AI integration** | Tool use, structured output, web search, vision, cost control, checked sources |
| **Security and privacy** | OAuth, encryption, rate limiting, browser policies, GDPR |
| **Quality** | Unit, integration and randomised tests, continuous integration |

## Status and limits

Kairos is a working personal project in closed testing, deployed online.

- **Working:** accounts, sync, tasks, calendar, focus, offline learning plans, Spanish, typed meals, expenses, data export.
- **Built, not switched on yet:** the online AI features (researched plans, tutor chat, food photos, a new quote found each day) need a paid API key. Push reminders need their own keys.
- **In progress:** end-to-end checks of the Google Calendar and Moodle links with a real account, and testing on a physical iPhone.
- **Google** has not verified the app, so it shows a warning before access is granted.
- **Next:** gentle blocking of distracting apps through iOS Shortcuts.

## Run it locally

Requires Node.js 24. No account or key is needed: in local mode, data stays on your device.

```bash
npm ci
npx vite --mode offline     # open the address it prints
npx vitest run              # tests
npm run build:offline       # production build
```

For the full version with sync, Moodle, Google and AI, follow [`SETUP.md`](SETUP.md) (in Romanian).

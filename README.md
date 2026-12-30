# PRESIDENT LOUIE AI — Debate University

An AI debate university with an animated bulldog professor (based on the supplied President Louie artwork), a synchronized interactive whiteboard, and a full debate lab. The curriculum holds 227 lessons across four tracks: the Main Path, PowerScaler, Philosophy, and the ordered 32-lesson Metaphysics Deep Dive. Two extra study hubs sit beside the lessons: **The Big 100** has 100 idea cards with examples, progress marks, and a server-checked quiz, and **Logic Lab** builds truth tables and checks whether an argument's conclusion follows from its premises.

It runs as a **web app** (browser) and as a **desktop app** (Electron for Windows, macOS and Linux) on one shared local SQLite database.

---

## Quick start

```bash
npm install
npm run build      # type-check + build the web client into dist/
npm start          # API + built web app on http://127.0.0.1:8787
```

Open **http://127.0.0.1:8787** in a browser.

Desktop app:

```bash
npm run desktop    # builds the web client, then starts Electron (electron/main.cjs)
```

Development (hot reload):

```bash
npm run dev        # server on :8787 + Vite on http://127.0.0.1:5173
```

The Electron shell starts the local server by itself when it is not already running.

### Owner account

The owner account is created on first start. Its login details are not stored in this repository. Set these environment variables before the first start (for example in `.env`, which git ignores):

| Setting | Environment variable | Notes |
|---|---|---|
| Username | `OWNER_USERNAME` | Reserved for the owner once the account exists |
| Password | `OWNER_PASSWORD` | At least 8 characters, with a letter and a number |
| Recovery code | `OWNER_RECOVERY_CODE` | Used on the **Recover** tab if you forget the password |

Hosted sites must set `OWNER_USERNAME` and `OWNER_PASSWORD` before the first start. On a local computer, if these variables are missing, the server makes a random owner login and saves it in `data/owner-login.txt` (ignored by git). Keep that file private. The recovery code is shown once on the profile page and can be used on the **Recover** tab. Passwords are stored as bcrypt hashes. API keys are encrypted with AES-256-GCM on the server and are never sent to the client.

---

## Use on phones and Safari

- Works on iPhone, iPad, Android phones and tablets, and desktop browsers (Safari, Chrome, Edge, Firefox).
- On phones the sign-in card sits near the top, the menu becomes a slide-out drawer, and fields use 16px text so Safari does not zoom the page when you tap them.
- The whiteboard supports touch. Draw with one finger, pinch with two fingers to zoom, and drag with one finger to move around when zoomed.
- Louie's voice and the sound effects unlock on the first tap, as iPhone and iPad Safari require. Safari also needs a short pause after speech is cancelled; the app adds it.
- Voice choice depends on the voices installed on the device. Microphone features need HTTPS, which the hosted site has. Live system-audio capture is desktop-only.
- Local checks used the Chromium browser engine with phone screen sizes. Real Safari and iPhone checks need a Mac or iPhone.

---

## Put the website online on Cloudflare (presidentlouie-ai.pages.dev)

The live site is **https://presidentlouie-ai.pages.dev**. It has two free parts:

- **Cloudflare Pages project `presidentlouie-ai`** serves the built React site (`dist/`; static requests are free and unlimited) and answers `/api/*` with one Pages Function (`functions/api/[[path]].js`). The Function forwards each request to the API address in `API_ORIGIN` in `wrangler.toml`.
- **Railway free web service `presidentlouie-ai`** runs the Express API with SQLite (`server/index.js`, built from the `Dockerfile`) at `https://presidentlouie-ai-production.up.railway.app`. A free Railway volume (500 MB) is mounted at `/data`, and `LOUIE_DATA_DIR=/data` keeps `louie.db` there.

Why not a Cloudflare Worker: Cloudflare Workers Free allows only 10 ms of CPU per request. Login (bcrypt) and database saves need more CPU, so writes fail on the Free plan with `exceededCpu`. Workers Paid ($5/month) would fix that, but the Railway setup above costs $0.

Railway Free plan limits (December 2026): $5 of usage each month, no card, one service, 0.5 GB RAM, 0.5 GB volume, free `*.up.railway.app` address. A free service sleeps after 5–10 minutes without traffic; the next request wakes it (a few seconds slower). Data on the volume stays.

Deploy again:

```bash
npx @railway/cli login
npx @railway/cli up --ci                      # builds the Dockerfile and deploys API + web app
npm run build && npx wrangler pages deploy    # static site + /api proxy
```

Railway variables: `NODE_ENV=production`, `LOUIE_DATA_DIR=/data` (mount the volume at `/data`), `APP_SECRET`, `OWNER_USERNAME`, `OWNER_PASSWORD`, `OWNER_RECOVERY_CODE`. On Git Bash, write path values with `MSYS2_ARG_CONV_EXCL='*'` so `/data` is not turned into a Windows path.

The older Cloudflare Worker files (`cloudflare/api/worker.mjs`, `cloudflare/api/wrangler.toml`, `cloudflare/sql-wasm.wasm`, `scripts/build-cf-wasm.mjs`) stay in the repo as an optional paid-plan path; they are not part of the live free site.

---

## Put the website online on Netlify (.netlify.app)

This project is ready for Netlify. `netlify.toml` serves the React build as static files and sends `/api/*` to one Netlify Function (`netlify/functions/api.mjs`) that runs the Express server. Netlify has no persistent disk, so the function keeps the SQLite database file in Netlify Blobs. A request that changes data saves the file with a conditional write. If two requests collide, the request runs again on the fresh copy. Backup files also go to Blobs, and the backup list is stored in the database.

1. In Netlify, create a site for this project (connect a Git repo or deploy with the Netlify CLI: `npx netlify login`, then `npx netlify deploy --build --prod`).
2. Set environment variables in Netlify (Site configuration → Environment variables): `APP_SECRET` (random text, at least 24 characters; the server will not start on Netlify without it), `OWNER_USERNAME`, `OWNER_PASSWORD`, and `OWNER_RECOVERY_CODE`.
3. Open the site once. The first visit creates the database and loads both lessons. Netlify gives a free HTTPS address like `https://<site-name>.netlify.app`.
4. Your own domain: Domain management → Add a domain you own, then add the DNS records Netlify shows.

Limits: Netlify Functions stop a request after about 10 seconds. Local AI (Ollama on 127.0.0.1) cannot be reached from Netlify, so the app uses its built-in reasoning fallback until you add an online AI key in Owner Panel → AI Configuration. The free Groq preset (`openai/gpt-oss-120b`) is the recommended choice: no card, very fast, and about 100 requests and 200K tokens a day. Each request reads and saves the whole database file, so this setup fits a small school, not thousands of active writers at the same moment.

---

## Other hosting option: Render (own server with a disk)

The server is also ready for [Render](https://render.com), a hosting service that runs Node.js and keeps a disk for the SQLite database.

1. Put this folder in a Git repository on GitHub (or GitLab / Bitbucket). `.gitignore` already keeps `data/`, `.env` and `node_modules` out of the repo.
2. In Render, choose **New + → Blueprint** and pick the repo. Render reads `render.yaml` and creates the web service, a 1 GB disk at `/var/data`, and a random `APP_SECRET`.
3. Set three secret values in Render: `OWNER_USERNAME`, `OWNER_PASSWORD`, and `OWNER_RECOVERY_CODE`.
4. Deploy. Render gives a public HTTPS address such as `https://president-louie-ai.onrender.com`. Check `/api/health`.
5. Your own domain: in Render open your service → **Settings → Custom Domains → Add Custom Domain**. Enter your domain (for example `presidentlouie.com`). At your domain seller, add the CNAME or A records that Render shows. Render creates the HTTPS certificate for you.

Costs: a Render instance with a persistent disk needs a paid plan (Starter). A free instance sleeps and has no disk, so saved data would reset. A domain name is bought from a registrar and renewed each year. The site goes live only after you own a Render account, a Git repository, and a domain.

---

## Features

**Academy**
- **Home dashboard**: a "How to learn here in 3 steps" card for new students, stats, next lesson, Daily Paradox card, daily challenges, recent activity, and Louie's chat assistant.
- **Learn**: catalog of all published lessons, with search, branch and status filters, and a **What unlocks what** map. The Main Path starts with **Argument structure: how reasons support a claim**, then **Premises and conclusions: roles within reasoning**, and grows into logic, rhetoric, and philosophy. The PowerScaler (24 lessons), Philosophy (45 lessons), and Metaphysics Deep Dive (32 lessons) tracks sit beside it.
- **Metaphysics Deep Dive**: 32 metaphysics Infinity lessons in one prerequisite chain (orders 196–227), from Ontology to Epistemic closure. Each lesson has four board steps, a quiz, teach-back and application prompts, and glossary terms. It has its own Teach Map tab, lesson pack, and pack challenge.
- **Rapid Fire** (`/rapid-fire`): a 60-second quiz sprint that pulls live questions from every published lesson. Answers are checked on the server, streaks add bonus points, and the best score stays on the device. The timer pauses while the answer explanation is shown; press Enter or Space to skip ahead to the next question.
- **Big 100** (`/big100`): 100 curated ideas across 10 categories: logical forms, fallacies, rhetorical devices, debate tactics, philosophical ideas, cognitive biases, study methods, thought experiments, Latin and debate terms, and speaking skills. Browse and search all 100 cards. Each card has a short explanation, a concrete example, a way to try it, and a link to a useful tool. Opening a card marks it explored on the device, with progress and reset controls. A daily pick and random pick help you find something new. The **Name That Idea** quiz has 8 questions, checks answers on the server, and keeps your best score on the device.
- **Logic Lab** (`/logic-lab`): a truth-table builder and validity checker. Enter a formula with symbols such as `~`, `&`, `|`, `->`, and `<->` (words like `not`, `and`, `or`, `implies`, and `iff` also work), or load presets such as De Morgan's Law and Peirce's Law. The table marks each row true or false and classifies the formula as a tautology, contradiction, or contingent. The validity checker tests premises and a conclusion across every assignment, accepts valid arguments such as modus ponens, flags invalid forms such as affirming the consequent, shows a counterexample row, and notes vacuous validity when premises conflict. Up to 4 letter variables and 8 premises.
- **Review Hub** (`/review`): one flashcard deck built from all 800+ lesson glossary terms. Filter by subject, search, use **Unknown only** to drill gaps, and mark known terms on the device.
- **Daily Paradox**: one deterministic philosophy question per day from the Metaphysics Deep Dive, with a hint, a model answer, and a lesson or Teach Map link.
- **Lesson player**: Louie and live captions sit beside a wide whiteboard, with tabs under the board. Animated Louie (voice + captions), the synchronized whiteboard that draws every step live, step timeline, playback controls, and "ask Louie" (simpler, analogy, example, redraw). Tabs are named **Learn**, **Ask Louie**, and **Check yourself**. The Learn tab has a plain-language **Words to know** glossary, and an **In simple words** card shows a short version and an example for each step. Mastery needs three checks: **Quick quiz** (75 to pass), **Explain it back** (60 to pass), and **Use it in a debate** (60 to pass). Students can retry any check.
- **Louie's pointer**: while Louie speaks, a gold pointer and a glowing frame point at the exact card or line he is talking about. Every step of both lessons has checked pointer targets, so the pointer moves with each sentence.
- **Clean board between steps**: each step starts on an empty whiteboard. Every element of a step is drawn fully; nothing is cut off or stacked on top of other text. When a step ends, Louie un-draws the old diagram under a swoosh wipe with a soft whoosh (when voice is on). A small pop badge and a bright whoosh mark when a drawing finishes.
- **Sound effects**: soft clicks for step changes, whooshes for wiping and finishing a drawing, happy or low chimes for quiz and check results, and a short fanfare when a lesson is mastered. All sounds follow the Voice switch in Settings.
- **Debate examples in every step**: each step ends with an **In a debate** example. Louie reads it aloud, the caption shows it, and it appears in a gold card under the board.
- **Teach Map**: interactive pan/zoom map of all lessons and prerequisites, with tabs for the Main Path, PowerScaler, Philosophy, and the ordered Metaphysics Deep Dive. Owners can drag nodes to new positions.

**Debate tools**
- **Debate Analyzer**: full report, premise extractor, fallacy detector, Argument DNA, strength tester, plus a 10-category Debate Scorer. Accepts pasted text, uploaded `.txt`/`.md` transcripts and audio files.
- **Response Generator**: 10 response formats including a **Speed Blitz** mode for rapid one-liners.
- **Live Debate**: desktop-only live listener (microphone + system audio capture, screen preview, live transcription, live analysis and rebuttal help). On the web, the page explains the desktop-only limits and keeps a text analyzer for testing.
- **Practice Arena**: 8 distinct AI opponents with topics, sides, difficulty, rounds and a scorecard.

**Public site**
- **Share preview**: `index.html` has Open Graph and X/Twitter card tags with a 1200×630 image (`public/og-image.png`), so links show a title, text, and picture on Discord, X, iMessage, and other apps. `scripts/make-og-image.ps1` rebuilds the image from the Louie icon.
- **Crawler and app files**: `public/robots.txt` points to `public/sitemap.xml` (home, Privacy, Terms). `public/site.webmanifest` lets phones install the site to the home screen. `public/_headers` adds Cloudflare Pages security headers (CSP, HSTS, frame and permission rules) and long caching for hashed assets.
- **Privacy Policy and Terms of Use** (`/privacy`, `/terms`): plain-language pages open to everyone, linked from the sign-in page, the app footer, and Settings.
- **Delete account**: any student can erase their account and all stored data from the Profile page by entering their password. The owner account cannot be deleted this way.

**Workspace & extra tools (13)**
Argument DNA, Opponent Simulation (Practice Arena), Knowledge Dependency Map, Argument Builder, Fallacy Detector, Premise Extractor, Cross-Examination Generator, Logic Lab (truth tables, validity checks, counterexamples), Debate Replay (in Debate History), Jargon Translator (in Knowledge Library), Argument Strength Tester, Achievements, Daily Challenges, plus the **Export Center** (JSON, Markdown, CSV downloads). Whiteboard Studio saves/loads boards, exports PNG/SVG, and supports replay.

**Account viewer (Owner Panel → Users)**
- Click **View** on any account, including the owner account, to open a read-only profile.
- Shows account status, mode, level, voice settings, joined date, last login, and 12 live stats: mastered lessons, lessons in progress, quiz passes, achievements, debates, practice bouts, saved items, whiteboards, assistant messages, streak, granted unlocks, and AI calls.
- Tabs show per-lesson progress (quiz, Teach Back, Application scores, attempts, dates), debate and response history, practice bouts with scores, saved items with tags, whiteboard diagrams, recent activity, achievements, and granted unlocks.
- The owner can still disable or enable the user, unlock all lessons, unlock one lesson, or reset progress from the same view.
- Password hashes and recovery codes are never returned or shown.

**Louie's voice**
- Better automatic voice choice: English male voices rank first, and natural / neural / online voices rank above older robotic voices.
- A voice picker in **Settings → President Louie's voice** lists the voices on your device, plus three slower presets: Deep Professor (0.82×), Warm Narrator (0.86×), and Clear Teacher (0.92×). The choice is saved on that device.
- New narration engine splits speech into sentences with natural pauses, keeps word highlighting in sync, and avoids long-speech stalls in Chromium browsers.
- Louie now speaks slower by default (rate 0.82, pitch 0.84) so every idea is easy to follow. Existing settings at the old 0.95 default move to 0.82. Speech rate and voice pitch sliders still work.
- Voice quality depends on the voices installed on your device. Microsoft Edge and the desktop app usually have the best local voices.

**Owner and Developer modes**
- Modes: `STUDENT`, `OWNER`, `DEVELOPER`. Only the owner account can use Owner and Developer modes. The server checks the role and active mode on every owner/developer API request. Switching modes never resets progress.
- **Owner Panel**: overview, users, curriculum editor (create/edit/publish/archive lessons, prerequisites, code view), Teach Map positions, AI configuration + connection test, whiteboard defaults, analytics, feature flags, backups and health.
- **Developer Mode**: overview, API status, error logs, performance, AI test lab, prompt viewer, whiteboard sync test, usage charts, feature flags, UI previews, and a safe read-only debug console.
- **Command console** (owner): `/owner`, `/startlesson [lesson]`, `/unlockall`, `/resetprogress`, `/addlesson [name]`, `/publish`, `/preview [lesson]`, `/setdifficulty [level]`, `/whitetest`, `/aiconfig`, `/users`, `/system`. Destructive commands ask for confirmation first.

**Whiteboard Studio**
- Tools: pen, highlighter, eraser, text, line, arrow, rectangle, ellipse, hand/pan, undo, redo, clear, export PNG/SVG, save/load, replay, self-test, grid and snap-to-grid.
- The same drawing engine (`src/lib/whiteboard.ts`) drives lesson playback and the studio.

---

## Web vs Desktop

| Capability | Web (browser) | Desktop (Electron) |
|---|---|---|
| Lessons, whiteboard, analyzer, generator, practice, library, history, achievements, settings | Yes | Yes |
| Voice output (speech synthesis) and voice input (browser speech recognition / WAV fallback) | Yes, where the browser supports it | Yes |
| Screen sharing and system audio capture | No | Yes (Electron display-media loopback capture) |
| Live Debate Listener | No — explained in the UI, text sandbox only | Yes |
| Floating always-on-top assistant | No | Yes (tray menu or `Ctrl+Shift+L`) |

The web UI shows this table on the sign-in page and explains the limits on pages that need the desktop shell.

---

## AI and speech configuration

- **Default (local)**: [Ollama](https://ollama.com) at `http://127.0.0.1:11434` with `gemma3:4b`.
- **Online (recommended for Netlify): [Groq free plan](https://console.groq.com/keys)**. Click the **Groq (free)** preset in **Owner Panel → AI Configuration**, paste a free API key, save, then run **Run AI test**. Model: `openai/gpt-oss-120b` (strong, fast, no card needed). Free limits: 10 requests a minute, 100 requests and 200K tokens a day. Groq does not train on API data by default. The same key also enables Whisper speech-to-text (`whisper-large-v3-turbo`).
- **Other remote options**: any OpenAI-compatible provider. Set it in **Owner Panel → AI Configuration** or with environment variables (`AI_PROVIDER`, `AI_BASE_URL`, `AI_MODEL`, `AI_API_KEY`). A **Gemini (free)** preset is included: about 500 requests a day on `gemini-3.5-flash-lite`, but Google uses free-tier data to improve its products.
- Every AI result includes an engine label (for example `local`, `ollama:gemma3:4b`, `groq:openai/gpt-oss-120b`). If no AI provider is reachable, the built-in local reasoning engines answer instead, so the app keeps working offline. A short cached provider check tells the sidebar, Settings, and AI toggles whether a model is really reachable, so they show **Local Engine** instead of claiming online while fallback answers run. The local Professor Louie reads the real curriculum glossary and lesson chains: it defines 800+ key terms, finds what to learn next after a topic, gives speech and rebuttal tips, explains fallacies, and answers personal progress questions (next lesson, mastered count, streak, Skill Quiz rank) from the signed-in student's data. Home replies include clickable role-appropriate links: open the lesson directly when it is unlocked, or jump to its place on the Teach Map when it is still locked.
- **Speech-to-text**: microphone buttons use the browser speech service where available (Chrome, Edge, Safari). If that service is missing or blocked, the app records a short WAV clip and sends it to `POST /api/transcribe`. On Netlify, server transcription needs an OpenAI-compatible Whisper key: the free Groq preset sets `whisper-large-v3-turbo`, so the same Groq key fixes server voice backup and audio-file uploads. Without a key, voice input still works in browsers that have speech recognition. On Windows, the desktop app and local server also support a local `System.Speech` fallback (`server/stt.ps1`).

Copy `.env.example` to `.env` to change the port, data directory, owner credentials or AI defaults.

---

## Project layout

```
server/            Express API, SQLite (node:sqlite), AI, analysis, curriculum seed, owner/dev routes
  curriculum.js    Curriculum loader (lesson 01: argument structure, lesson 02: premises and conclusions)
  lesson-argument-structure.js, lesson-premises-conclusions.js   Seeded lessons
  stt.ps1          Windows System.Speech transcription helper
src/               React + Vite web client
  components/      Whiteboard canvas engine, Louie character, AppShell, UI kit
  pages/           All student, owner and developer pages
  lib/             API client, whiteboard engine, audio (WAV recorder), logic truth tables
electron/          main.cjs + preload.cjs (desktop shell, loopback audio, floating window, tray)
netlify.toml       Netlify build, /api redirect to the function, and single-page app redirect
netlify/functions/api.mjs  Netlify Function wrapper: Express + SQLite file kept in Netlify Blobs
Dockerfile         Container image for Railway (Node 24, builds dist/, runs server/index.js)
cloudflare/        Optional paid-plan Cloudflare API Worker (worker.mjs, wrangler.toml) + sql-wasm.wasm
functions/api/[[path]].js  Cloudflare Pages Function: forwards /api/* to API_ORIGIN (Railway)
wrangler.toml      Cloudflare Pages config (presidentlouie-ai) with API_ORIGIN
scripts/build-cf-wasm.mjs  Copies sql.js WASM into cloudflare/sql-wasm.wasm
render.yaml        Render Blueprint (web service with a 1 GB disk)
tests/api-test.mjs End-to-end API test (174 checks)
scripts/make-og-image.ps1  Rebuilds public/og-image.png and the 192px / 180px app icons from the Louie icon
public/            Louie artwork, og-image.png, robots.txt, sitemap.xml, site.webmanifest, _headers
data/              SQLite database, .app_secret, backups (created at runtime; ignored by git)
```

The original legacy Python files (the old Jarvis assistant) stay on the local computer and are not part of this repository.

---

## Tests

With the server running on a **fresh** database (`data/` deleted before start) and the same owner login that the server uses:

```bash
OWNER_USERNAME=your-owner-name OWNER_PASSWORD=your-owner-password npm test
```

The test covers: health and SPA fallback, registration rules, reserved owner name, duplicate usernames, login/logout, role and mode authorization (403 for students, owner-only API and developer API), whiteboard sync checksum parity, all owner commands, lesson mastery endpoints, the four tracks including the 32-lesson Metaphysics chain, all 23 lesson packs and pack challenges, Rapid Fire, Daily Paradox, Review Hub glossary data, local assistant quality, the Big 100 catalog and server-checked quiz, Logic Lab truth tables and validity checks, whiteboard save/load/update, every analyzer mode, generator + Speed Blitz, scorer, practice arena, live text analysis, library, jargon list, saved items, dashboard, achievements, debate history, JSON/Markdown export, settings, assistant chat, the 600-question adaptive Skill Quiz, truthful AI status, assistant reply links, session invalidation after password change or recovery, public crawler and share files, account deletion (password check, owner block, session clear, username reuse), and unauthenticated rejection.

Current status: **174 passed, 0 failed**. Running the tests adds a test user, a test lesson and history records to the database; delete `data/` afterwards for a clean start.

---

## Security notes

- Session is a JWT in an httpOnly, SameSite=Lax cookie. In hosted production mode the cookie is HTTPS-only automatically. Set `COOKIE_SECURE=1` to force it, or `COOKIE_SECURE=0` only if production runs on plain HTTP. Each session token carries a session version; a password change keeps the current session, signs out other devices, and account recovery signs out every existing session.
- Global unique usernames (case-insensitive). The owner username is reserved once the owner account exists.
- Owner/developer routes require authentication, the owner role, and the matching active mode.
- Secrets (JWT secret, AI keys) stay on the server. The app secret is generated and stored in `data/.app_secret` unless `APP_SECRET` is set.
- Rate limiting on login/registration, Helmet security headers, 6 MB JSON limit, confirmed destructive actions, and no stack traces sent to clients.
- Quiz answers are stripped from lesson payloads sent to students; grading happens on the server.
- Public pages `/privacy` and `/terms` explain data use and site rules. A student can delete their own account and all stored data from the Profile page with their password; the owner account is blocked from this route.
- `index.html` carries canonical, Open Graph, and Twitter card tags. `public/robots.txt`, `public/sitemap.xml`, `public/site.webmanifest`, and `public/_headers` (CSP matching Helmet, HSTS, nosniff, referrer and permission rules) cover the static Cloudflare Pages site.

## Reset data

Stop the server, delete the `data/` folder, and start again. The owner account and curriculum reseed automatically. Backups are stored in `data/backups/` and can be downloaded from the Owner Panel.

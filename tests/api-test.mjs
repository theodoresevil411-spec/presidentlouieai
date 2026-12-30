// PRESIDENT LOUIE AI — end-to-end API test (run against a fresh server: npm test)
import crypto from 'node:crypto';
const BASE = process.env.LOUIE_TEST_URL || 'http://127.0.0.1:8787';
// Use the same OWNER_USERNAME and OWNER_PASSWORD that the test server was started with.
const OWNER_USER = process.env.OWNER_USERNAME;
const OWNER_PASS = process.env.OWNER_PASSWORD;
if (!OWNER_USER || !OWNER_PASS) {
  console.error('Set OWNER_USERNAME and OWNER_PASSWORD to the owner login the test server was started with.');
  process.exit(1);
}
let passed = 0, failed = 0;
const failures = [];

function check(name, cond, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`); }
  else { failed++; failures.push(`${name}${detail ? ` — ${detail}` : ''}`); console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`); }
}
function section(t) { console.log(`\n== ${t} ==`); }

class Client {
  constructor(name) { this.name = name; this.cookie = ''; }
  async req(method, path, body, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (this.cookie) headers.Cookie = this.cookie;
    let payload;
    if (body instanceof FormData) payload = body;
    else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
    const res = await fetch(BASE + path, { method, headers, body: payload });
    const set = res.headers.getSetCookie?.() || [];
    if (set.length) this.cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, ok: res.ok, data, headers: res.headers };
  }
  get(p) { return this.req('GET', p); }
  post(p, b = {}) { return this.req('POST', p, b); }
  put(p, b = {}) { return this.req('PUT', p, b); }
  del(p, b) { return this.req('DELETE', p, b); }
}

const stamp = Date.now().toString(36);
const cadetName = `Cadet_${stamp}`.slice(0, 20);
const cadetPass = 'Trial#Pass123';
const anon = new Client('anon');
const cadet = new Client('cadet');
const owner = new Client('owner');

async function main() {
  section('Health and static app');
  const health = await anon.get('/api/health');
  check('GET /api/health is 200 and ok', health.status === 200 && health.data?.ok === true, `status=${health.status}`);
  const spa = await anon.req('GET', '/learn');
  check('SPA fallback serves index.html for /learn', spa.status === 200 && String(spa.data).includes('<div id="root">'), `status=${spa.status}`);
  const robotsRes = await anon.req('GET', '/robots.txt');
  const manifestRes = await anon.req('GET', '/site.webmanifest');
  const sitemapRes = await anon.req('GET', '/sitemap.xml');
  const ogRes = await anon.req('GET', '/og-image.png');
  check('Public crawler files, manifest, and share image are served', robotsRes.status === 200 && String(robotsRes.data).includes('Sitemap: https://') && manifestRes.status === 200 && manifestRes.data?.name === 'President Louie AI — Debate University' && sitemapRes.status === 200 && ogRes.status === 200 && String(spa.data).includes('og:image') && String(spa.data).includes('rel="canonical"'), `robots=${robotsRes.status} manifest=${manifestRes.status} sitemap=${sitemapRes.status} og=${ogRes.status}`);

  section('Auth, uniqueness and reserved owner');
  const regBad = await anon.post('/api/auth/register', { username: 'ab', password: 'short' });
  check('Register rejects bad username/password', regBad.status === 400, `status=${regBad.status}`);
  const regReserved = await anon.post('/api/auth/register', { username: OWNER_USER.toUpperCase(), password: 'Another#Pass1' });
  check('Register blocks reserved owner name (case-insensitive)', regReserved.status === 400 || regReserved.status === 403 || regReserved.status === 409, `status=${regReserved.status}`);
  const regOk = await cadet.post('/api/auth/register', { username: cadetName, password: cadetPass, displayName: 'Test Cadet' });
  check('Register creates a student account', regOk.status === 201 && regOk.data?.user?.role === 'student', `status=${regOk.status} ${regOk.data?.error || ''}`);
  check('Register response never includes password or hash', !JSON.stringify(regOk.data || {}).includes(cadetPass) && !JSON.stringify(regOk.data || {}).includes('$2'));
  const dup = await anon.post('/api/auth/register', { username: cadetName.toUpperCase(), password: 'Other#Pass99' });
  check('Duplicate username is rejected (case-insensitive)', dup.status === 409, `status=${dup.status}`);
  const wrongLogin = await anon.post('/api/auth/login', { username: OWNER_USER, password: 'not-the-password' });
  check('Wrong password returns 401', wrongLogin.status === 401, `status=${wrongLogin.status}`);
  const ownerLogin = await owner.post('/api/auth/login', { username: OWNER_USER.toLowerCase(), password: OWNER_PASS });
  check('Owner login works with any username case', ownerLogin.status === 200 && ownerLogin.data?.user?.role === 'owner', `status=${ownerLogin.status} ${ownerLogin.data?.error || ''}`);
  const meCadet = await cadet.get('/api/auth/me');
  check('Cadet session is active with mode student', meCadet.status === 200 && meCadet.data?.user?.username === cadetName && meCadet.data?.settings?.mode === 'student');
  const cfg = await cadet.get('/api/config/public');
  check('App config lists whiteboard defaults and leaks no secrets', cfg.status === 200 && cfg.data?.whiteboard?.playbackSpeed !== undefined && !JSON.stringify(cfg.data).toLowerCase().includes('apikey'), `status=${cfg.status}`);
  const cfgAi = cfg.data?.ai;
  check('App config reports truthful AI availability', cfgAi && typeof cfgAi.available === 'boolean' && ['local', 'ollama', 'remote'].includes(cfgAi.mode) && cfgAi.available === (cfgAi.mode !== 'local') && typeof cfgAi.detail === 'string' && cfgAi.detail.length > 0, `mode=${cfgAi?.mode} available=${cfgAi?.available}`);

  section('Role and mode authorization');
  const cadetOwnerArea = await cadet.get('/api/owner/overview');
  check('Student cannot open owner API', cadetOwnerArea.status === 403, `status=${cadetOwnerArea.status}`);
  const cadetDevArea = await cadet.get('/api/dev/overview');
  check('Student cannot open developer API', cadetDevArea.status === 403, `status=${cadetDevArea.status}`);
  const cadetEscalate = await cadet.post('/api/mode', { mode: 'owner' });
  check('Student cannot switch to owner mode', cadetEscalate.status === 403, `status=${cadetEscalate.status}`);
  const cadetViewOwner = await cadet.get('/api/owner/users/1');
  check('Student cannot open the owner account viewer', cadetViewOwner.status === 403, `status=${cadetViewOwner.status}`);
  const cadetCmd = await cadet.post('/api/commands', { command: '/unlockall' });
  check('Student cannot run owner commands', cadetCmd.status === 403, `status=${cadetCmd.status}`);
  const ownerAsStudent = await owner.get('/api/owner/overview');
  check('Owner in student mode is blocked from owner API', ownerAsStudent.status === 403, `status=${ownerAsStudent.status}`);
  const toOwner = await owner.post('/api/mode', { mode: 'owner' });
  check('Owner switches to owner mode', toOwner.status === 200, `status=${toOwner.status}`);
  const ownerOverview = await owner.get('/api/owner/overview');
  check('Owner API works in owner mode', ownerOverview.status === 200, `status=${ownerOverview.status}`);
  const devWhileOwner = await owner.get('/api/dev/overview');
  check('Owner API is blocked while in owner mode for dev area', devWhileOwner.status === 403, `status=${devWhileOwner.status}`);
  const toDev = await owner.post('/api/mode', { mode: 'developer' });
  check('Owner switches to developer mode', toDev.status === 200, `status=${toDev.status}`);
  const devOverview = await owner.get('/api/dev/overview');
  check('Developer API works in developer mode', devOverview.status === 200, `status=${devOverview.status}`);
  const syncTest = await owner.get('/api/dev/whiteboard-sync-test');
  const syncEls = [];
  for (const step of syncTest.data?.steps || []) for (const op of step.ops || []) { if (op.type === 'add' && op.el) syncEls.push(op.el); else if (op.type === 'remove') { const i = syncEls.findIndex((e) => e.id === op.id); if (i >= 0) syncEls.splice(i, 1); } else if (op.type === 'clear') syncEls.length = 0; }
  const canonical = syncEls.map((e) => ({ id: e.id, type: e.type, x: e.x ?? null, y: e.y ?? null, text: e.text ?? null }));
  const clientChecksum = crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex').slice(0, 16);
  const devSync = await owner.post('/api/dev/whiteboard-sync-test', { steps: syncTest.data?.steps || [], clientChecksum });
  check('Whiteboard sync test passes with matching checksum', devSync.status === 200 && devSync.data?.passed === true && devSync.data?.count === 3, JSON.stringify(devSync.data).slice(0, 160));
  const devLogsNoConfirm = await owner.del('/api/dev/logs', {});
  check('Clearing logs needs confirm:true', devLogsNoConfirm.status === 400, `status=${devLogsNoConfirm.status}`);
  const toOwner2 = await owner.post('/api/mode', { mode: 'owner' });
  check('Owner returns to owner mode', toOwner2.status === 200, `status=${toOwner2.status}`);

  section('Owner commands');
  const cmds = [
    '/owner', '/users', '/system', '/aiconfig', '/setdifficulty intermediate',
    '/whitetest', '/addlesson API Test Lesson', '/publish', '/preview API Test Lesson',
    '/unlockall', '/resetprogress',
  ];
  for (const c of cmds) {
    const r = await owner.post('/api/commands', { command: c });
    check(`Command ${c}`, r.status === 200 && r.data?.ok === true, `status=${r.status} ${JSON.stringify(r.data).slice(0, 140)}`);
  }
  const hist = await owner.get('/api/commands/history');
  check('Command history is recorded', hist.status === 200 && (hist.data?.history?.length || 0) >= cmds.length);
  const lessonsAfter = await cadet.get('/api/lessons');
  check('Added lesson is published and visible', lessonsAfter.status === 200 && lessonsAfter.data.lessons.some((l) => l.title === 'API Test Lesson' && l.status === 'published'));

  section('Lessons, whiteboard sync and mastery');
  const lessons = await cadet.get('/api/lessons');
  const seeded = lessons.data.lessons.filter((l) => l.id === 'argument-structure');
  check('Curriculum starts with the Argument structure lesson', lessons.status === 200 && seeded.length === 1 && seeded[0].title === 'Argument structure: how reasons support a claim' && seeded[0].stepsCount === 4, `count=${lessons.data?.lessons?.length} steps=${seeded[0]?.stepsCount}`);
  check('Old built-in lessons were removed from the Teach Map', lessons.data.lessons.every((l) => !['logical-fallacies', 'advanced-argumentation'].includes(l.id)), lessons.data.lessons.map((l) => l.id).join(','));
  const modalLesson = lessons.data.lessons.find((l) => l.id === 'modal-logic');
  check('Modal logic is the new Infinity lesson at position 34', modalLesson?.title === 'Modal logic: truth, necessity and possibility' && modalLesson?.order === 34 && modalLesson?.difficulty === 'intermediate', `title=${modalLesson?.title} order=${modalLesson?.order}`);
  const nextLesson = lessons.data.lessons.find((l) => l.id === 'premises-and-conclusions');
  check('Second lesson is Premises and conclusions and starts locked', nextLesson?.title === 'Premises and conclusions: roles within reasoning' && nextLesson?.stepsCount === 4 && nextLesson?.prereqs?.includes('argument-structure') && nextLesson?.locked === true && nextLesson?.order === 2, `title=${nextLesson?.title} locked=${nextLesson?.locked}`);
  const powerLessons = lessons.data.lessons.filter((l) => l.track === 'powerscaling');
  const psFirst = powerLessons.find((l) => l.id === 'powerscaling-foundations');
  const psSecond = powerLessons.find((l) => l.id === 'feats-statements-and-scaling');
  check('PowerScaler track adds 24 optional lessons in orders 127-150', powerLessons.length === 24 && psFirst?.order === 127 && powerLessons.some((l) => l.order === 150), `count=${powerLessons.length} firstOrder=${psFirst?.order}`);
  check('PowerScaler track starts unlocked and chains its own prerequisites', psFirst?.locked === false && psFirst?.prereqs?.length === 0 && psFirst?.branch === 'Powerscaling' && psFirst?.branchColor === '#a78bfa' && psSecond?.locked === true && psSecond?.prereqs?.includes('powerscaling-foundations'), `firstLocked=${psFirst?.locked} secondLocked=${psSecond?.locked}`);
  const psLesson = await cadet.get('/api/lessons/powerscaling-foundations');
  const psContent = psLesson.data?.lesson?.content;
  check('First PowerScaler lesson is open from the start with four steps and three quiz questions', psLesson.status === 200 && psContent?.steps?.length === 4 && psContent?.quiz?.length === 3 && psContent.quiz.every((q) => q.answer === undefined && q.options.length === 4) && psContent.steps.every((s) => typeof s.debate === 'string' && s.debate.length > 25), `status=${psLesson.status} steps=${psContent?.steps?.length}`);
  const lockedPs = await cadet.get('/api/lessons/feats-statements-and-scaling');
  check('Locked PowerScaler lesson is blocked before its prerequisite', lockedPs.status === 403, `status=${lockedPs.status}`);
  const psProbe = await cadet.post('/api/lessons/powerscaling-foundations/quiz', { answers: [0, 0, 0] });
  const psCorrect = (psProbe.data?.results || []).map((r) => r.correctIndex);
  const psQuiz = await cadet.post('/api/lessons/powerscaling-foundations/quiz', { answers: psCorrect });
  const psTb = await cadet.post('/api/lessons/powerscaling-foundations/teachback', { answer: 'Before a matchup, fix the version, the rules, and the win condition. A feat is shown evidence, while a statement is a claim that still needs support and interpretation. Because evidence must match the claim, label each feat and statement clearly; therefore the interpretation stays honest.' });
  const psAp = await cadet.post('/api/lessons/powerscaling-foundations/apply', { answer: 'The claim is only a statement, not a feat. Because the burden of proof is on the claimant, ask for evidence and an interpretation that matches the planet claim. Also state the rules, win condition, and context before comparing power; therefore the conclusion is not yet supported.' });
  const psUnlocked = await cadet.get('/api/lessons/feats-statements-and-scaling');
  check('Mastering the first PowerScaler lesson unlocks the next', psQuiz.data?.score === 100 && psTb.data?.passed === true && psAp.data?.passed === true && psUnlocked.status === 200, `quiz=${psQuiz.data?.score} tb=${psTb.data?.passed}(${psTb.data?.score}) ap=${psAp.data?.passed}(${psAp.data?.score}) next=${psUnlocked.status}`);
  const psPackAfter = await cadet.get('/api/packs/powerscaler');
  check('PowerScaler Pack progress and next lesson update after mastery', psPackAfter.data?.pack?.mastered === 1 && psPackAfter.data.pack.percent >= 4 && psPackAfter.data.pack.nextLesson?.id === 'feats-statements-and-scaling' && psPackAfter.data.pack.nextLesson?.locked === false, `mastered=${psPackAfter.data?.pack?.mastered} next=${psPackAfter.data?.pack?.nextLesson?.id}`);
  const teachmap = await cadet.get('/api/teachmap');
  const tmPs = (teachmap.data?.nodes || []).filter((n) => n.track === 'powerscaling');
  const tmMain = (teachmap.data?.nodes || []).filter((n) => n.track !== 'powerscaling');
  check('Teach Map exposes both the main path and the PowerScaler track', teachmap.status === 200 && tmPs.length === 24 && tmMain.length >= 126 && tmPs.find((n) => n.id === 'powerscaling-foundations')?.trackIndex === 1 && tmPs.find((n) => n.id === 'powerscaling-foundations')?.progress === 'mastered' && tmPs.find((n) => n.id === 'feats-statements-and-scaling')?.locked === false, `ps=${tmPs.length} main=${tmMain.length}`);
  const packs = await cadet.get('/api/packs');
  const psPack = packs.data?.packs?.find((p) => p.id === 'powerscaler');
  check('Packs API lists the PowerScaler Pack with 24 lessons and 3 modules', packs.status === 200 && packs.data.packs.length >= 4 && psPack?.total === 24 && psPack?.modules?.length === 3 && psPack?.mastered === 1 && psPack?.nextLesson?.id === 'feats-statements-and-scaling' && psPack?.nextLesson?.locked === false, `packs=${packs.data?.packs?.length} next=${psPack?.nextLesson?.id}`);
  const packDetail = await cadet.get('/api/packs/powerscaler');
  check('Pack detail returns plan, checklist, tools, and module lesson lists', packDetail.status === 200 && packDetail.data?.pack?.id === 'powerscaler' && packDetail.data.pack.plan.length >= 3 && packDetail.data.pack.checklist.length >= 5 && packDetail.data.pack.tools.length >= 1 && packDetail.data.pack.modules.every((m) => m.lessons.length === 8) && typeof packDetail.data.pack.percent === 'number' && packDetail.data.pack.lessons.length === 24, `status=${packDetail.status}`);
  const packsAnon = await anon.get('/api/packs');
  check('Packs API rejects anonymous requests', packsAnon.status === 401, `status=${packsAnon.status}`);
  const packMissing = await cadet.get('/api/packs/not-a-pack');
  check('Unknown pack returns 404', packMissing.status === 404, `status=${packMissing.status}`);
  const published = lessons.data.lessons.filter((l) => l.status === 'published');
  const first = published.find((l) => l.id === 'argument-structure') || published[0];
  const start = await cadet.post(`/api/lessons/${first.id}/start`, {});
  check('Lesson start marks progress as learning', start.status === 200 && start.data?.progress?.status === 'learning' && start.data?.unlocked === true, `status=${start.status}`);
  const detail = await cadet.get(`/api/lessons/${first.id}`);
  const lesson = detail.data?.lesson || detail.data;
  check('Lesson detail includes whiteboard steps', (lesson?.content?.steps?.length || 0) >= 1, `steps=${lesson?.content?.steps?.length}`);
  check('Every lesson step has a debate example', (lesson?.content?.steps || []).length === 4 && lesson.content.steps.every((s) => typeof s.debate === 'string' && s.debate.length > 30), `bad=${(lesson?.content?.steps || []).filter((s) => !s.debate).length}`);
  const quiz = lesson?.content?.quiz || [];
  check('Lesson content includes a quiz with hidden answers', quiz.length > 0 && quiz.every((q) => q.answer === undefined && Array.isArray(q.options) && q.options.length >= 2), `quiz=${quiz.length}`);
  const probe = await cadet.post(`/api/lessons/${first.id}/quiz`, { answers: quiz.map(() => 0) });
  const correctAnswers = (probe.data?.results || []).map((r) => r.correctIndex);
  const quizAttempt = await cadet.post(`/api/lessons/${first.id}/quiz`, { answers: correctAnswers });
  check('Perfect quiz scores 100 and reports results', quizAttempt.status === 200 && quizAttempt.data?.score === 100 && correctAnswers.length === quiz.length, JSON.stringify(quizAttempt.data).slice(0, 160));
  const teachSpec = lesson.content.teachBack;
  const teachAns = [teachSpec?.prompt || '', 'A map shows premises that support a conclusion. Linked premises work together as one reason, while an independent reason supports the claim on its own.', 'For example, a speaker claims a policy is good because the evidence is clear.'].join(' ');
  const teach = await cadet.post(`/api/lessons/${first.id}/teachback`, { answer: teachAns });
  check('Teach Back endpoint grades an answer', teach.status === 200 && typeof teach.data?.score === 'number', `status=${teach.status} score=${teach.data?.score}`);
  const applySpec = lesson.content.application;
  const applyAns = [applySpec?.prompt || '', 'The conclusion is that a rain plan is needed. Being outdoors and the forecast are two reasons. They can work together, or serve as separate reasons. Claim: The policy should pass. Premise: The policy lowers cost.'].join(' ');
  const apply = await cadet.post(`/api/lessons/${first.id}/apply`, { answer: applyAns });
  check('Application endpoint grades an answer', apply.status === 200 && typeof apply.data?.score === 'number', `status=${apply.status}`);
  const ask = await cadet.post(`/api/lessons/${first.id}/ask`, { question: 'Explain this step in simple words.', stepIndex: 0 });
  check('Lesson ask returns an answer and engine', ask.status === 200 && typeof ask.data?.answer === 'string' && ask.data.answer.length > 10 && Boolean(ask.data?.engine), `status=${ask.status} engine=${ask.data?.engine}`);
  const afterMastery = await cadet.get('/api/lessons');
  const unlockedNext = afterMastery.data?.lessons?.find((l) => l.id === 'premises-and-conclusions');
  check('Mastering Argument structure unlocks Premises and conclusions', afterMastery.status === 200 && unlockedNext?.locked === false && unlockedNext?.prereqs?.includes('argument-structure'), `locked=${unlockedNext?.locked}`);
  const lesson2 = await cadet.get('/api/lessons/premises-and-conclusions');
  const l2 = lesson2.data?.lesson || lesson2.data;
  check('Premises lesson has 4 steps, a quiz, and a glossary', lesson2.status === 200 && l2?.content?.steps?.length === 4 && (l2?.content?.quiz?.length || 0) >= 3 && (l2?.content?.glossary?.length || 0) >= 4 && l2?.content?.steps?.every((s) => s.narration && s.simpler && s.example && typeof s.debate === 'string' && s.debate.length > 30 && Array.isArray(s.ops) && s.ops.length > 0), `status=${lesson2.status} steps=${l2?.content?.steps?.length} glossary=${l2?.content?.glossary?.length}`);

  const wb = await cadet.post('/api/diagrams', { title: 'Test Board', elements: [{ id: 'e1', type: 'rect', x: 10, y: 10, w: 120, h: 60, color: '#ff4d5a', width: 4 }], steps: [{ type: 'add', el: { id: 'e1', type: 'rect', x: 10, y: 10, w: 120, h: 60 } }], view: { x: 0, y: 0, zoom: 1 } });
  check('Whiteboard save works', wb.status === 201 && wb.data?.diagram?.id, `status=${wb.status}`);
  const wbList = await cadet.get('/api/diagrams');
  check('Whiteboard list returns saved board', wbList.status === 200 && (wbList.data?.diagrams || []).some((d) => d.id === wb.data.diagram.id));
  const wbUpd = await cadet.put(`/api/diagrams/${wb.data.diagram.id}`, { title: 'Test Board v2', elements: [{ id: 'e1', type: 'ellipse', x: 20, y: 20, w: 90, h: 70, color: '#4d8dff', width: 5 }] });
  check('Whiteboard update works', wbUpd.status === 200 && wbUpd.data?.diagram?.title === 'Test Board v2', `status=${wbUpd.status}`);
  const wbGet = await cadet.get(`/api/diagrams/${wb.data.diagram.id}`);
  check('Whiteboard get returns updated elements', wbGet.status === 200 && (wbGet.data?.diagram?.elements?.[0]?.type === 'ellipse'), `status=${wbGet.status}`);

  section('Debate tools');
  const text = 'The city council should fund the public library. Libraries raise reading scores. Reading scores help students graduate. A study shows that students who read more get better grades. Also, everyone who opposes the library hates books and children. Either we fund the library or we hate books. Therefore the council must fund the library.';
  for (const mode of ['full', 'premises', 'fallacies', 'dna', 'strength']) {
    const r = await cadet.post('/api/debate/analyze', { text, mode, useAI: false });
    check(`Analyze mode ${mode}`, r.status === 200 && r.data?.result || r.data?.analysis ? true : false, `status=${r.status} ${JSON.stringify(r.data).slice(0, 120)}`);
  }
  const an = await cadet.post('/api/debate/analyze', { text, mode: 'full', useAI: false });
  const anRes = an.data?.analysis;
  check('Full analysis gives premises, fallacies, DNA and strength', Array.isArray(anRes?.structure?.premises) && anRes.structure.premises.length >= 2 && Array.isArray(anRes?.fallacies) && anRes.fallacies.length >= 1 && Boolean(anRes?.dna) && typeof anRes?.strength?.score === 'number', `premises=${anRes?.structure?.premises?.length} fallacies=${anRes?.fallacies?.length}`);
  const gen = await cadet.post('/api/debate/generate', { text, mode: 'concise', speedBlitz: false, useAI: false });
  check('Response generator returns non-empty sections', gen.status === 200 && (gen.data?.result?.sections?.length || 0) >= 1 && gen.data.result.sections.every((s) => s.content && s.content.length > 10), `status=${gen.status}`);
  const blitz = await cadet.post('/api/debate/generate', { text, mode: 'crossfire', speedBlitz: true, useAI: false });
  check('Speed Blitz returns blitz flag and sections', blitz.status === 200 && blitz.data?.result?.speedBlitz === true && (blitz.data?.result?.sections?.length || 0) >= 1, `status=${blitz.status}`);
  const score = await cadet.post('/api/debate/score', { text, useAI: false });
  check('Scorer returns 10 categories and overall', score.status === 200 && (score.data?.result?.categories?.length === 10) && typeof score.data?.result?.overall === 'number', `status=${score.status} cats=${score.data?.result?.categories?.length}`);

  const opponents = await cadet.get('/api/practice/opponents');
  check('Practice arena lists 8 opponents', opponents.status === 200 && (opponents.data?.opponents?.length === 8), `count=${opponents.data?.opponents?.length}`);
  const oppId = opponents.data.opponents[0].id;
  const ps = await cadet.post('/api/practice/start', { opponent: oppId, topic: 'School uniforms', side: 'For', difficulty: 'beginner', useAI: false });
  check('Practice session starts', ps.status === 201 && ps.data?.session?.id, `status=${ps.status}`);
  const reply = await cadet.post(`/api/practice/${ps.data.session.id}/reply`, { message: 'School uniforms reduce bullying because students focus on learning, not clothing.', useAI: false });
  check('Opponent replies and rounds grow', reply.status === 200 && typeof reply.data?.reply?.content === 'string' && reply.data.reply.content.length > 10 && Array.isArray(reply.data?.rounds) && reply.data.rounds.length === 3, `status=${reply.status}`);
  const fin = await cadet.post(`/api/practice/${ps.data.session.id}/finish`, {});
  check('Practice finish returns scorecard', fin.status === 200 && fin.data?.score && Array.isArray(fin.data.score.categories), `status=${fin.status}`);

  const live = await cadet.post('/api/live/analyze', { text: 'We should build the new park because families need safe places to play. My opponent says parks cost too much, but the long-term health savings are larger. Therefore we should build the park.', useAI: false });
  check('Live analysis returns result', live.status === 200 && Boolean(live.data?.result), `status=${live.status}`);

  section('Workspace, library, exports, settings');
  const lib = await cadet.get('/api/library');
  check('Knowledge library has entries', lib.status === 200 && (lib.data?.entries?.length || 0) >= 10, `count=${lib.data?.entries?.length}`);
  const jarg = await cadet.get('/api/tools/jargon');
  check('Jargon translator list has entries with plain meanings', jarg.status === 200 && (jarg.data?.jargon?.length || 0) >= 10 && jarg.data.jargon.every((j) => j.term && (j.plain || j.meaning)), `count=${jarg.data?.jargon?.length}`);
  const saved = await cadet.post('/api/saved', { type: 'argument', title: 'My first argument', content: 'Claim: Libraries matter. Premise: Reading helps.', tags: ['test'] });
  check('Saved item created', saved.status === 201 && saved.data?.item?.id, `status=${saved.status}`);
  const savedList = await cadet.get('/api/saved');
  check('Saved items list includes new item', savedList.status === 200 && (savedList.data?.items || []).some((i) => i.id === saved.data.item.id));
  const usersList = await owner.get('/api/owner/users');
  const cadetRow = (usersList.data?.users || []).find((u) => u.username === cadetName);
  const acct = cadetRow ? await owner.get(`/api/owner/users/${cadetRow.id}`) : { status: 0, data: {} };
  const acctStr = JSON.stringify(acct.data || {});
  check('Owner can view a full user account', acct.status === 200 && acct.data?.user?.username === cadetName && acct.data?.stats?.lessonsMastered >= 1 && acct.data?.lessons?.some((l) => l.id === 'argument-structure' && l.progress === 'mastered' && l.quizScore === 100) && acct.data?.savedItems?.length >= 1 && acct.data?.debates?.length >= 1 && acct.data?.practice?.length >= 1 && acct.data?.activity?.length >= 1 && acct.data?.achievements?.length >= 8 && acct.data?.user?.settings?.voicePitch !== undefined, `status=${acct.status}`);
  check('Account viewer never exposes password or recovery data', !/password_hash|recovery_hash|\$2[aby]\$/.test(acctStr));
  const acctMissing = await owner.get('/api/owner/users/999999');
  check('Account viewer returns 404 for an unknown user', acctMissing.status === 404, `status=${acctMissing.status}`);
  const dash = await cadet.get('/api/dashboard');
  check('Dashboard returns stats and daily challenges', dash.status === 200 && Boolean(dash.data?.stats) && Array.isArray(dash.data?.daily?.challenges) && dash.data.daily.challenges.length >= 1);
  const ach = await cadet.get('/api/achievements');
  check('Achievements returns list with unlocked counts', ach.status === 200 && Array.isArray(ach.data?.achievements) && ach.data.achievements.length >= 8, `count=${ach.data?.achievements?.length}`);
  const achIds = (ach.data?.achievements || []).map((a) => a.id);
  check('Achievements include PowerScaler and Fiction Debater honors', ['powerscaler-initiate', 'fiction-debater', 'powerscaler-graduate'].every((id) => achIds.includes(id)), achIds.join(','));
  const debates = await cadet.get('/api/debates');
  check('Debate history lists analyzed debates', debates.status === 200 && (debates.data?.debates?.length || 0) >= 1, `count=${debates.data?.debates?.length}`);
  const expJson = await cadet.req('GET', '/api/export?format=json&type=all');
  check('Export JSON works', expJson.status === 200 && (typeof expJson.data === 'object' || String(expJson.data).startsWith('{')), `status=${expJson.status}`);
  const expMd = await cadet.req('GET', '/api/export?format=markdown&type=saved');
  check('Export Markdown works', expMd.status === 200 && String(expMd.data).length > 5, `status=${expMd.status}`);
  const modeBack = await cadet.post('/api/mode', { mode: 'student' });
  check('Mode switch never resets progress', modeBack.status === 200);
  const lessonsCheck = await cadet.get('/api/lessons');
  const masteredFirst = lessonsCheck.data.lessons.find((l) => l.id === first.id);
  check('Progress after quiz is preserved', masteredFirst.progress.quizScore === 100, `quizScore=${masteredFirst?.progress?.quizScore}`);
  const settings = await cadet.put('/api/settings', { difficulty: 'advanced', voiceEnabled: false });
  check('Settings update works', settings.status === 200 && settings.data?.settings?.difficulty === 'advanced', `status=${settings.status}`);
  const chat = await cadet.post('/api/assistant/chat', { message: 'Give me one simple tip to start a debate speech.' });
  check('Assistant chat returns an answer and engine', chat.status === 200 && typeof chat.data?.answer === 'string' && chat.data.answer.length > 5 && Boolean(chat.data?.engine), `status=${chat.status} engine=${chat.data?.engine}`);
  const { localAssistantReply } = await import('../server/professor.js');
  const laGround = localAssistantReply('What is grounding in metaphysics?');
  const laNext = localAssistantReply('What should I learn after validity?');
  const laSpeech = localAssistantReply('Give me one simple tip to start a debate speech.');
  const laFallacy = localAssistantReply('What is a straw man?');
  check('Local assistant defines terms from the curriculum glossary', /Grounding \(Metaphysics\)/.test(laGround.answer) && /in virtue of another/.test(laGround.answer), laGround.answer.slice(0, 90));
  check('Local assistant answers what to learn next from the lesson chain', /After "Validity and Soundness"/.test(laNext.answer) && /next lesson is/i.test(laNext.answer), laNext.answer.slice(0, 110));
  check('Local assistant gives practical speech and fallacy help', /three-step opening/i.test(laSpeech.answer) && /Straw Man:/.test(laFallacy.answer) && /counter-move/i.test(laFallacy.answer), 'speech/fallacy');
  const laMe = localAssistantReply('What is my next lesson?', [], { nextLesson: { title: 'Test Lesson', branch: 'Logic', description: 'A short test description.' }, mastered: 5, totalLessons: 227, streak: 2, rankTier: 'T3', rankScore: 47 });
  check('Local assistant answers personal progress questions from student context', /Your next lesson is "Test Lesson"/.test(laMe.answer) && /mastered 5 of 227/.test(laMe.answer) && /T3/.test(laMe.answer) && /2 days/.test(laMe.answer), laMe.answer.slice(0, 100));
  const chatPersonal = await cadet.post('/api/assistant/chat', { message: 'What is my next lesson?' });
  check('Assistant chat returns a next-lesson answer in local mode', chatPersonal.status === 200 && (chatPersonal.data?.engine !== 'local' || /next lesson/i.test(chatPersonal.data?.answer || '')), `status=${chatPersonal.status} engine=${chatPersonal.data?.engine}`);
  const laLocked = localAssistantReply('What is grounding in metaphysics?', [], { unlockedIds: [] });
  check('Local assistant returns clickable lesson links and safe map links for locked lessons', Array.isArray(laGround.links) && laGround.links.some((l) => l.to.startsWith('/learn/')) && Array.isArray(laLocked.links) && laLocked.links.length > 0 && laLocked.links.every((l) => l.to === '/teachmap' && l.state?.focusLesson) && /unlocks later/i.test(laLocked.answer), `open=${laGround.links?.length} locked=${laLocked.links?.length}`);
  check('Assistant chat returns lesson links in local mode', chatPersonal.status === 200 && (chatPersonal.data?.engine !== 'local' || (chatPersonal.data?.links?.some((l) => l.to === '/teachmap' || l.to.startsWith('/learn/')) && chatPersonal.data?.links?.some((l) => l.to.startsWith('/learn/')))), `links=${chatPersonal.data?.links?.length}`);
  const chatLocked = await cadet.post('/api/assistant/chat', { message: 'What is grounding in metaphysics?' });
  check('Assistant chat sends locked lesson links to the Teach Map', chatLocked.status === 200 && (chatLocked.data?.engine !== 'local' || (chatLocked.data?.links?.length === 1 && chatLocked.data.links[0].to === '/teachmap' && Boolean(chatLocked.data.links[0].state?.focusLesson))), `engine=${chatLocked.data?.engine} links=${JSON.stringify(chatLocked.data?.links)}`);
  const unauth = await anon.get('/api/dashboard');
  check('Protected routes reject anonymous requests', unauth.status === 401, `status=${unauth.status}`);
  section('Philosophy track, new packs, and skill levels');
  const philLessons = lessons.data.lessons.filter((l) => l.track === 'philosophy');
  const philBranches = new Set(philLessons.map((l) => l.branch));
  check('Philosophy track adds 45 open lessons in orders 151-195 across 9 subjects', philLessons.length === 45 && philLessons.every((l) => l.order >= 151 && l.order <= 195 && l.prereqs.length === 0 && l.locked === false) && philBranches.size === 9, `count=${philLessons.length} branches=${philBranches.size}`);
  const metaTrack = lessons.data.lessons.filter((l) => l.track === 'metaphysics').sort((a, b) => a.order - b.order);
  check('Metaphysics track adds 32 chained lessons in orders 196-227', metaTrack.length === 32 && metaTrack[0]?.id === 'ontology' && metaTrack[0]?.order === 196 && metaTrack[31]?.id === 'epistemic-closure' && metaTrack[31]?.order === 227 && metaTrack.every((l, i) => l.trackIndex === i + 1 && (i === 0 || (l.prereqs || []).includes(metaTrack[i - 1].id))), `count=${metaTrack.length} orders=${metaTrack[0]?.order}-${metaTrack[31]?.order}`);
  check('Curriculum has four tracks with at least 227 lessons', lessons.data.lessons.length >= 227 && new Set(lessons.data.lessons.map((l) => l.track)).size === 4, `count=${lessons.data.lessons.length} tracks=${[...new Set(lessons.data.lessons.map((l) => l.track))].join(',')}`);
  const newPackIds = ['metaphysics', 'ethics', 'political-philosophy', 'philosophy-of-mind', 'philosophy-of-language', 'philosophy-of-religion', 'aesthetics', 'philosophy-of-science', 'rhetoric', 'logic-mastery', 'fallacy-detective', 'debate-champion', 'metaphysics-deep'];
  const { PACKS: ALL_PACKS } = await import('../server/packs.js');
  const allPacks = packs.data?.packs || [];
  const packIds = new Set(allPacks.map((p) => p.id));
  const lessonIdSet = new Set(lessons.data.lessons.map((l) => l.id));
  check('All packs are listed, including the 12 philosophy packs and the Metaphysics Deep Dive Pack', newPackIds.every((id) => packIds.has(id)) && allPacks.length === ALL_PACKS.length && ALL_PACKS.every((p) => packIds.has(p.id)), `packs=${allPacks.length} missing=${newPackIds.filter((id) => !packIds.has(id)).join(',')}`);
  check('Every new pack has at least 4 real lessons, modules, and a category', newPackIds.every((id) => { const p = allPacks.find((x) => x.id === id); return Boolean(p) && p.total >= 4 && p.modules.length >= 1 && p.lessons.every((l) => lessonIdSet.has(l.id)) && Boolean(p.category); }), 'pack check');
  const ethicsDetail = await cadet.get('/api/packs/ethics');
  const ep = ethicsDetail.data?.pack;
  check('Pack detail returns glossary flashcards, thinkers, and drills', ethicsDetail.status === 200 && ep?.terms?.length >= 10 && ep.terms.every((t) => t.term && t.plain) && ep?.thinkers?.length >= 3 && ep?.drills?.length >= 2 && ep.modules.every((m) => m.lessons.length >= 1), `terms=${ep?.terms?.length} thinkers=${ep?.thinkers?.length} drills=${ep?.drills?.length}`);
  const deepDetail = await cadet.get('/api/packs/metaphysics-deep');
  const dp = deepDetail.data?.pack;
  check('Metaphysics Deep Dive Pack lists 32 lessons in 4 modules', deepDetail.status === 200 && dp?.total === 32 && dp.modules?.length === 4 && dp.modules.every((m) => m.lessons.length > 0) && dp.lessons.length === 32, `status=${deepDetail.status} total=${dp?.total} modules=${dp?.modules?.length}`);
  const deepChallenge = await cadet.get('/api/packs/metaphysics-deep/challenge');
  const dcq = deepChallenge.data?.questions || [];
  check('Metaphysics pack challenge gives 10 questions with hidden answers', deepChallenge.status === 200 && dcq.length === 10 && dcq.every((q) => q.key && q.question && q.options?.length === 4 && !('answer' in q)) && !JSON.stringify(deepChallenge.data).includes('"answer"'), `status=${deepChallenge.status} count=${dcq.length}`);
  const dcCheck = await cadet.post('/api/packs/metaphysics-deep/challenge/check', { key: dcq[0]?.key, choice: 0 });
  check('Pack challenge check returns the correct choice and explanation', dcCheck.status === 200 && typeof dcCheck.data?.correct === 'boolean' && Number.isInteger(dcCheck.data?.correctChoice) && typeof dcCheck.data?.explain === 'string', `status=${dcCheck.status}`);

  section('Rapid Fire, Daily Paradox, and Review data');
  const rfInfo = await cadet.get('/api/rapid-fire');
  check('Rapid Fire info reports a large live pool, 60-second rounds, and categories', rfInfo.status === 200 && rfInfo.data?.poolSize >= 600 && rfInfo.data?.roundSize === 40 && rfInfo.data?.durationSec === 60 && rfInfo.data?.categories?.length >= 10, `pool=${rfInfo.data?.poolSize} cats=${rfInfo.data?.categories?.length}`);
  const rfStart = await cadet.post('/api/rapid-fire/start', {});
  const rfQs = rfStart.data?.questions || [];
  check('Rapid Fire start returns 40 questions without answers', rfStart.status === 200 && rfQs.length === 40 && rfQs.every((q) => q.key && q.question && q.options?.length === 4 && !('answer' in q) && !('correct' in q)), `status=${rfStart.status} count=${rfQs.length}`);
  const rfFirst = rfQs[0] || { key: '' };
  const rfCheck0 = await cadet.post('/api/rapid-fire/check', { key: rfFirst.key, choice: 0 });
  const rfWrongChoice = ((rfCheck0.data?.correctChoice ?? 0) + 1) % 4;
  const rfCheckWrong = await cadet.post('/api/rapid-fire/check', { key: rfFirst.key, choice: rfWrongChoice });
  check('Rapid Fire checks answers on the server', rfCheck0.status === 200 && typeof rfCheck0.data?.correct === 'boolean' && rfCheck0.data?.correct === (rfCheck0.data?.correctChoice === 0) && rfCheckWrong.data?.correct === false && Boolean(rfCheck0.data?.explain), `status=${rfCheck0.status}`);
  const rfBad = await cadet.post('/api/rapid-fire/check', { key: 'missing:0', choice: 1 });
  const rfFinish = await cadet.post('/api/rapid-fire/finish', { score: 12, correct: 1, answered: 1 });
  check('Rapid Fire rejects bad keys and records a finished round', rfBad.status === 400 && rfFinish.status === 200 && rfFinish.data?.ok === true, `bad=${rfBad.status} finish=${rfFinish.status}`);
  const dx1 = await cadet.get('/api/daily-paradox');
  const dx2 = await cadet.get('/api/daily-paradox');
  check('Daily Paradox repeats the same puzzle and stays inside the Metaphysics track', dx1.status === 200 && dx1.data?.date === dx2.data?.date && dx1.data?.lessonId === dx2.data?.lessonId && metaTrack.some((l) => l.id === dx1.data?.lessonId) && Boolean(dx1.data?.question) && Boolean(dx1.data?.take) && typeof dx1.data?.locked === 'boolean', `lesson=${dx1.data?.lessonId} locked=${dx1.data?.locked}`);
  const lessonGlossTotal = lessons.data.lessons.reduce((n, l) => n + (l.glossary?.length || 0), 0);
  const metaGlossTotal = metaTrack.reduce((n, l) => n + (l.glossary?.length || 0), 0);
  check('Review Hub data has 800+ glossary terms including 100+ from the new track', lessonGlossTotal >= 800 && metaGlossTotal >= 100, `total=${lessonGlossTotal} metaphysics=${metaGlossTotal}`);
  const metaLesson = await cadet.get('/api/lessons/what-is-metaphysics');
  const metaSteps = metaLesson.data?.lesson?.content?.steps || [];
  const stepOps = metaSteps.map((s) => s.ops.length);
  check('New Philosophy lessons use the upgraded whiteboard designer (4 steps, rich ops)', metaLesson.status === 200 && metaSteps.length === 4 && stepOps.every((n) => n > 25) && metaSteps.every((s) => s.ops.some((o) => o.el?.type === 'rect')), `ops=${stepOps.join(',')}`);
  const philNode = tmMain.find((n) => n.id === 'what-is-metaphysics');
  check('Teach Map returns Philosophy track nodes with track data', (teachmap.data?.nodes || []).filter((n) => n.track === 'philosophy').length === 45 && philNode?.track === 'philosophy' && philNode?.trackIndex === 1 && philNode?.locked === false, `phil=${(teachmap.data?.nodes || []).filter((n) => n.track === 'philosophy').length}`);
  const skill = new Client('skill');
  const skillReg = await skill.post('/api/auth/register', { username: `Skill_${stamp}`.slice(0, 20), password: 'Skill#Pass123', displayName: 'Skill Tester' });
  check('New student starts with no skill level chosen', skillReg.status === 201 && Boolean(skillReg.data?.user) && (await skill.get('/api/auth/me')).data?.settings?.skillChosen === false, `status=${skillReg.status}`);
  const levelsRes = await skill.get('/api/skill-levels');
  const lv = levelsRes.data?.levels || [];
  check('Skill level list offers beginner, intermediate, and advanced unlocks', levelsRes.status === 200 && lv.length === 3 && lv.find((l) => l.id === 'beginner')?.unlocksCount === 3 && lv.find((l) => l.id === 'intermediate')?.unlocksCount === 11 && lv.find((l) => l.id === 'advanced')?.unlocksCount === 68, JSON.stringify(lv.map((l) => `${l.id}:${l.unlocksCount}`)));
  const skillList0 = (await skill.get('/api/lessons')).data.lessons;
  check('Before choosing a level only the first main lesson is open', skillList0.find((l) => l.order === 1)?.locked === false && skillList0.find((l) => l.order === 2)?.locked === true, 'pre-choice');
  const pickBeginner = await skill.post('/api/skill-level', { level: 'beginner' });
  const afterBeginner = (await skill.get('/api/lessons')).data.lessons;
  check('Beginner level unlocks the first 3 Main Path lessons and keeps lesson 4 locked', pickBeginner.status === 200 && pickBeginner.data?.settings?.skillChosen === true && pickBeginner.data?.unlockedCount === 3 && [1, 2, 3].every((o) => afterBeginner.find((l) => l.order === o)?.locked === false) && afterBeginner.find((l) => l.order === 4)?.locked === true, `unlocked=${pickBeginner.data?.unlockedCount} locked4=${afterBeginner.find((l) => l.order === 4)?.locked}`);
  const pickMid = await skill.post('/api/skill-level', { level: 'intermediate' });
  const afterMid = (await skill.get('/api/lessons')).data.lessons;
  const midMainUnlocked = afterMid.filter((l) => l.track === 'main' && l.order >= 1 && l.order <= 11 && !l.locked).length;
  check('Intermediate level unlocks all 11 beginner lessons', pickMid.status === 200 && midMainUnlocked === 11 && afterMid.find((l) => l.order === 11)?.locked === false && afterMid.find((l) => l.order === 12)?.locked === true, `unlocked=${midMainUnlocked} locked12=${afterMid.find((l) => l.order === 12)?.locked}`);
  const pickAdv = await skill.post('/api/skill-level', { level: 'advanced' });
  const afterAdv = (await skill.get('/api/lessons')).data.lessons;
  const advMainUnlocked = afterAdv.filter((l) => l.track === 'main' && l.order >= 1 && l.order <= 68 && !l.locked).length;
  check('Advanced level unlocks 68 beginner and intermediate lessons', pickAdv.status === 200 && advMainUnlocked === 68 && afterAdv.find((l) => l.order === 68)?.locked === false && afterAdv.find((l) => l.order === 69)?.locked === true, `unlocked=${advMainUnlocked} locked69=${afterAdv.find((l) => l.order === 69)?.locked}`);
  check('Skill unlocks stay on the Main Path (PowerScaler lesson 2 stays locked; Philosophy stays open)', afterAdv.find((l) => l.id === 'feats-statements-and-scaling')?.locked === true && afterAdv.find((l) => l.id === 'what-is-metaphysics')?.locked === false, 'track isolation');
  const advDash = await skill.get('/api/dashboard');
  check('Dashboard reports the chosen skill level and an open next lesson', advDash.status === 200 && advDash.data?.skill?.level === 'advanced' && advDash.data?.skill?.chosen === true && advDash.data?.skill?.unlockedCount === 68 && advDash.data?.nextLesson?.locked === false, `skill=${advDash.data?.skill?.level} next=${advDash.data?.nextLesson?.id}`);
  const badLevel = await skill.post('/api/skill-level', { level: 'grandmaster' });
  check('Unknown skill level is rejected', badLevel.status === 400, `status=${badLevel.status}`);
  // Skill Quiz: adaptive 24-question test from a 600-question bank, T5 (worst) to T0 (best)
  const { QUESTION_BANK, MAX_POINTS: SQ_MAX, MAX_LEVEL: SQ_MAX_LEVEL, START_LEVEL: SQ_START } = await import('../server/skill-quiz.js');
  const levelCounts = [1, 2, 3, 4, 5, 6].map((l) => QUESTION_BANK.filter((q) => q.level === l).length);
  const bankIds = new Set(QUESTION_BANK.map((q) => q.id));
  const bankTexts = new Set(QUESTION_BANK.map((q) => q.text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()));
  check('Question bank holds 600 unique questions, 100 at each of 6 levels', QUESTION_BANK.length === 600 && levelCounts.every((n) => n === 100) && bankIds.size === 600 && bankTexts.size === 600, `n=${QUESTION_BANK.length} levels=${levelCounts.join(',')}`);
  check('Every bank question has 4 distinct options, a valid answer index, and an explanation', QUESTION_BANK.every((q) => Array.isArray(q.options) && q.options.length === 4 && new Set(q.options).size === 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3 && typeof q.explain === 'string' && q.explain.length >= 15), 'bank shape');
  const quizEmpty = await skill.get('/api/skill-quiz');
  check('New student has no saved skill rank yet', quizEmpty.status === 200 && quizEmpty.data?.current === null, `current=${JSON.stringify(quizEmpty.data?.current)}`);
  check('Skill Quiz meta shows 600 questions, 24 per run, adaptive start level 2, 144 max points', quizEmpty.data?.bankSize === 600 && quizEmpty.data?.questionCount === 24 && quizEmpty.data?.startLevel === 2 && quizEmpty.data?.maxLevel === 6 && quizEmpty.data?.maxPoints === 144 && SQ_MAX === 144 && SQ_START === 2 && SQ_MAX_LEVEL === 6, `bank=${quizEmpty.data?.bankSize} n=${quizEmpty.data?.questionCount} start=${quizEmpty.data?.startLevel} max=${quizEmpty.data?.maxPoints}`);
  const tierOrder = (quizEmpty.data?.tiers || []).map((t) => t.id).join(',');
  check('Skill scale lists T0 (top) down to T5 (lowest) with ranges', tierOrder === 'T0,T1,T2,T3,T4,T5' && quizEmpty.data?.tiers?.[0]?.min === 85 && quizEmpty.data?.tiers?.[5]?.min === 0, `tiers=${tierOrder}`);
  const bankQ = (id) => QUESTION_BANK.find((x) => x.id === id);
  // A full adaptive run: decide(i, question) returns true to answer correctly.
  const sqRun = async (decide) => {
    const started = await skill.post('/api/skill-quiz/start', {});
    if (started.status !== 200) return { error: `start status ${started.status}` };
    let token = started.data.token, question = started.data.question;
    const levels = [], seen = [];
    for (let i = 0; i < 24; i++) {
      const q = bankQ(question.id);
      if (!q) return { error: `unknown question ${question.id}` };
      levels.push(q.level);
      seen.push(q.id);
      const want = Boolean(decide(i, q));
      const res = await skill.post('/api/skill-quiz/answer', { token, id: q.id, choice: want ? q.answer : (q.answer + 1) % 4 });
      if (res.status !== 200) return { error: `answer ${i} status ${res.status}: ${JSON.stringify(res.data)}` };
      if (res.data.correct !== want) return { error: `answer ${i} correctness mismatch` };
      if (res.data.done) return { levels, seen, final: res.data };
      if (!res.data.token || !res.data.nextQuestion) return { error: `answer ${i} missing next question` };
      token = res.data.token;
      question = res.data.nextQuestion;
    }
    return { error: 'quiz did not finish in 24 answers' };
  };
  const startOk = await skill.post('/api/skill-quiz/start', {});
  const firstQ = startOk.data?.question;
  check('Starting the quiz gives a Level 2 question, a session token, and hides the answer', startOk.status === 200 && Boolean(startOk.data?.token) && firstQ?.level === 2 && firstQ?.options?.length === 4 && !('answer' in firstQ) && !('explain' in firstQ) && startOk.data?.index === 1 && startOk.data?.total === 24, `level=${firstQ?.level} status=${startOk.status}`);
  const badToken = await skill.post('/api/skill-quiz/answer', { token: 'not.a.token', id: firstQ.id, choice: 0 });
  const wrongId = await skill.post('/api/skill-quiz/answer', { token: startOk.data.token, id: 'q1-001', choice: 0 });
  const badChoice = await skill.post('/api/skill-quiz/answer', { token: startOk.data.token, id: firstQ.id, choice: 9 });
  check('Bad quiz token, mismatched question id, and bad choice are rejected', badToken.status === 400 && wrongId.status === 400 && badChoice.status === 400, `token=${badToken.status} id=${wrongId.status} choice=${badChoice.status}`);
  const s1 = await skill.post('/api/skill-quiz/start', {});
  const q1 = bankQ(s1.data.question.id);
  const r1 = await skill.post('/api/skill-quiz/answer', { token: s1.data.token, id: q1.id, choice: q1.answer });
  check('A correct answer makes the next question harder (Level 2 to Level 3)', r1.status === 200 && r1.data?.correct === true && r1.data?.pointsEarned === 2 && r1.data?.nextQuestion?.level === 3 && Boolean(r1.data?.token) && r1.data.token !== s1.data.token && r1.data?.index === 2, `nextLevel=${r1.data?.nextQuestion?.level}`);
  const s2 = await skill.post('/api/skill-quiz/start', {});
  const q2 = bankQ(s2.data.question.id);
  const r2 = await skill.post('/api/skill-quiz/answer', { token: s2.data.token, id: q2.id, choice: (q2.answer + 1) % 4 });
  check('A wrong answer makes the next question easier (Level 2 to Level 1)', r2.status === 200 && r2.data?.correct === false && r2.data?.pointsEarned === 0 && r2.data?.nextQuestion?.level === 1 && r2.data?.correctChoice === q2.answer && Boolean(r2.data?.explain), `nextLevel=${r2.data?.nextQuestion?.level}`);
  const runRight = await sqRun(() => true);
  check('All-correct run climbs to Level 6 and reaches the top tier T0 (134 of 144 points, 93%)', !runRight.error && runRight.levels[0] === 2 && runRight.levels[1] === 3 && runRight.levels[2] === 4 && runRight.levels[3] === 5 && runRight.levels.slice(4).every((l) => l === 6) && runRight.final?.result?.tierId === 'T0' && runRight.final?.result?.percent === 93 && runRight.final?.result?.earnedPoints === 134 && runRight.final?.result?.correct === 24 && runRight.final?.result?.nextTier === null && runRight.final?.result?.reachedLevel === 6 && runRight.final?.result?.results?.length === 24, runRight.error || `levels=${runRight.levels?.join(',')} tier=${runRight.final?.result?.tierId} pct=${runRight.final?.result?.percent} pts=${runRight.final?.result?.earnedPoints}`);
  check('An adaptive run never repeats a question', new Set(runRight.seen || []).size === 24, `unique=${new Set(runRight.seen || []).size}`);
  const runWrong = await sqRun(() => false);
  check('All-wrong run slides to Level 1 and gives the lowest tier T5 (0%)', !runWrong.error && runWrong.levels[1] === 1 && runWrong.levels.slice(1).every((l) => l === 1) && runWrong.final?.result?.tierId === 'T5' && runWrong.final?.result?.percent === 0 && runWrong.final?.result?.earnedPoints === 0 && runWrong.final?.result?.correct === 0 && runWrong.final?.result?.nextTier?.id === 'T4' && runWrong.final?.result?.nextTier?.pointsAway === 36, runWrong.error || `levels=${runWrong.levels?.join(',')} tier=${runWrong.final?.result?.tierId} pct=${runWrong.final?.result?.percent}`);
  const runMixed = await sqRun((i) => (i < 10 ? true : i % 2 === 1));
  check('Mixed run rises to Level 6, then settles around Level 5-6 for tier T2 (59%)', !runMixed.error && runMixed.final?.result?.tierId === 'T2' && runMixed.final?.result?.percent === 59 && runMixed.final?.result?.correct === 17 && runMixed.final?.result?.earnedPoints === 85 && runMixed.final?.result?.nextTier?.id === 'T1' && runMixed.final?.result?.nextTier?.pointsAway === 16 && runMixed.levels[9] === 6 && runMixed.levels[10] === 6 && runMixed.levels[11] === 5 && runMixed.levels[12] === 6, runMixed.error || `tier=${runMixed.final?.result?.tierId} pct=${runMixed.final?.result?.percent} pts=${runMixed.final?.result?.earnedPoints} next=${JSON.stringify(runMixed.final?.result?.nextTier)} levels=${runMixed.levels?.join(',')}`);
  const quizBreakdown = runMixed.final?.result?.breakdown || [];
  const quizCats = quizEmpty.data?.categories || [];
  const attemptedAreas = quizBreakdown.filter((b) => b.total > 0);
  check('Quiz result includes all area breakdowns, reached level, and answer explanations', quizBreakdown.length === quizCats.length && quizBreakdown.every((b) => b.category && quizCats.includes(b.category) && typeof b.percent === 'number' && (b.total === 0 ? b.attempted === false && b.maxPoints === 0 : b.attempted === true && b.maxPoints > 0)) && attemptedAreas.reduce((n, b) => n + b.total, 0) === 24 && attemptedAreas.length >= 1 && runMixed.final?.result?.results?.every((r) => r.explain && r.correctChoice >= 0 && r.level >= 1), `areas=${quizBreakdown.length} attempted=${attemptedAreas.length}`);
  const meAfterQuiz = await skill.get('/api/auth/me');
  check('Latest adaptive rank is saved to the student account (T2, 59%)', meAfterQuiz.data?.settings?.rankTier === 'T2' && meAfterQuiz.data?.settings?.rankScore === 59 && Boolean(meAfterQuiz.data?.settings?.rankAt), `rank=${meAfterQuiz.data?.settings?.rankTier} score=${meAfterQuiz.data?.settings?.rankScore}`);
  const quizAgain = await skill.get('/api/skill-quiz');
  check('Skill Quiz page data returns the saved rank', quizAgain.data?.current?.tier === 'T2' && quizAgain.data?.current?.score === 59 && quizAgain.data?.current?.tierName === 'Expert', JSON.stringify(quizAgain.data?.current));
  const dashAfterQuiz = await skill.get('/api/dashboard');
  check('Dashboard carries the saved rank settings', dashAfterQuiz.data?.settings?.rankTier === 'T2' && dashAfterQuiz.data?.settings?.rankScore === 59, `rank=${dashAfterQuiz.data?.settings?.rankTier}`);
  const oldSubmit = await skill.post('/api/skill-quiz/submit', { answers: [] });
  check('Old fixed-question submit endpoint is gone', oldSubmit.status === 404, `status=${oldSubmit.status}`);
  const skillLogout = await skill.post('/api/auth/logout', {});
  check('Skill test student can log out', skillLogout.status === 200);

  section('Big 100 and Logic Lab');
  const b100 = await cadet.get('/api/big100');
  const b100Items = b100.data?.items || [];
  const b100Cats = b100.data?.categories || [];
  const b100PerCat = b100Cats.map((c) => b100Items.filter((i) => i.category === c.id).length);
  check('Big 100 lists 100 unique items across 10 balanced categories', b100.status === 200 && b100.data?.total === 100 && b100Items.length === 100 && new Set(b100Items.map((i) => i.id)).size === 100 && b100Cats.length === 10 && b100PerCat.every((n) => n === 10) && b100Items.every((i) => i.title && i.gist && i.example && i.tryIt && i.to && Number.isInteger(i.number)), `status=${b100.status} items=${b100Items.length} cats=${b100Cats.length} counts=${b100PerCat.join(',')}`);
  const b100Anon = await anon.get('/api/big100');
  check('Big 100 requires login', b100Anon.status === 401, `status=${b100Anon.status}`);
  const b100Quiz = await cadet.get('/api/big100/quiz?count=8&category=logic');
  const b100Q0 = b100Quiz.data?.questions?.[0];
  check('Big 100 quiz returns 8 questions with 4 options and no answer exposed', b100Quiz.status === 200 && b100Quiz.data?.questions?.length === 8 && b100Quiz.data.questions.every((q) => q.token && q.gist && q.categoryName && Array.isArray(q.options) && q.options.length === 4 && new Set(q.options).size === 4 && !('answer' in q) && !('id' in q) && !('item' in q)), `status=${b100Quiz.status} n=${b100Quiz.data?.questions?.length}`);
  const b100First = await cadet.post('/api/big100/check', { token: b100Q0?.token, selected: b100Q0?.options?.[0] });
  const b100WrongOpt = b100Q0?.options?.find((o) => o !== b100First.data?.answer);
  const b100Wrong = await cadet.post('/api/big100/check', { token: b100Q0?.token, selected: b100WrongOpt });
  const b100Right = await cadet.post('/api/big100/check', { token: b100Q0?.token, selected: b100First.data?.answer });
  check('Big 100 quiz checks right and wrong answers on the server', b100First.status === 200 && b100Q0?.options?.includes(b100First.data?.answer) && b100First.data?.correct === (b100Q0?.options?.[0] === b100First.data?.answer) && b100Wrong.status === 200 && b100Wrong.data?.correct === false && b100Wrong.data?.answer === b100First.data?.answer && b100Right.status === 200 && b100Right.data?.correct === true && Boolean(b100Right.data?.item?.to), `first=${b100First.status} wrong=${b100Wrong.data?.correct} right=${b100Right.data?.correct}`);
  const b100Bad = await cadet.post('/api/big100/check', { token: 'bad.token', selected: 'x' });
  check('Big 100 quiz rejects a bad token', b100Bad.status === 400, `status=${b100Bad.status}`);

  const ttTaut = await cadet.post('/api/logic/truth-table', { formula: 'P -> P' });
  const ttContra = await cadet.post('/api/logic/truth-table', { formula: 'P & ~P' });
  const ttContingent = await cadet.post('/api/logic/truth-table', { formula: 'P & Q' });
  const ttDemorgan = await cadet.post('/api/logic/truth-table', { formula: '~(P & Q) <-> (~P | ~Q)' });
  check('Truth table builder classifies tautology, contradiction, and contingency', ttTaut.status === 200 && ttTaut.data?.classification === 'tautology' && ttTaut.data?.totalRows === 2 && ttTaut.data?.trueRows === 2 && ttContra.data?.classification === 'contradiction' && ttContra.data?.trueRows === 0 && ttContingent.data?.classification === 'contingent' && ttContingent.data?.trueRows === 1 && ttContingent.data?.totalRows === 4 && ttDemorgan.data?.classification === 'tautology' && ttDemorgan.data?.totalRows === 4, `taut=${ttTaut.data?.classification} contra=${ttContra.data?.classification} dm=${ttDemorgan.data?.classification}`);
  const ttBad = await cadet.post('/api/logic/truth-table', { formula: 'P &' });
  const ttTooMany = await cadet.post('/api/logic/truth-table', { formula: 'A & B & C & D & E' });
  check('Truth table builder gives clear errors for bad formulas', ttBad.status === 400 && /too early|Check/i.test(ttBad.data?.error || '') && ttTooMany.status === 400 && /4 letter variables/i.test(ttTooMany.data?.error || ''), `bad=${ttBad.status} many=${ttTooMany.status}`);

  const mp = await cadet.post('/api/logic/check', { premises: ['P -> Q', 'P'], conclusion: 'Q' });
  const ac = await cadet.post('/api/logic/check', { premises: ['P -> Q', 'Q'], conclusion: 'P' });
  check('Validity checker accepts modus ponens and flags affirming the consequent', mp.status === 200 && mp.data?.valid === true && mp.data?.counterexample === null && mp.data?.counterexampleCount === 0 && ac.status === 200 && ac.data?.valid === false && ac.data?.counterexample?.values?.P === false && ac.data?.counterexample?.values?.Q === true && ac.data?.counterexample?.conclusion === false && ac.data?.counterexampleCount === 1, `mp=${mp.data?.valid} ac=${ac.data?.valid} ce=${JSON.stringify(ac.data?.counterexample?.values)}`);
  const vac = await cadet.post('/api/logic/check', { premises: ['P & ~P'], conclusion: 'Q' });
  check('Validity checker reports vacuous validity for contradictory premises', vac.status === 200 && vac.data?.valid === true && vac.data?.vacuous === true && vac.data?.premisesConsistent === false, `valid=${vac.data?.valid} vacuous=${vac.data?.vacuous}`);
  const argBad = await cadet.post('/api/logic/check', { premises: ['P ->'], conclusion: 'Q' });
  const argEmpty = await cadet.post('/api/logic/check', { premises: [], conclusion: 'Q' });
  check('Validity checker rejects missing or malformed input', argBad.status === 400 && /Premise 1/i.test(argBad.data?.error || '') && argEmpty.status === 400, `bad=${argBad.status} empty=${argEmpty.status}`);

  const laLogic = localAssistantReply('Show me a truth table');
  check('Local assistant links truth table questions to Logic Lab and the Big 100', /Logic Lab/.test(laLogic.answer) && laLogic.links?.some((l) => l.to === '/logic-lab') && laLogic.links?.some((l) => l.to === '/big100'), laLogic.answer.slice(0, 70));
  const laHelp = localAssistantReply('What can you do?');
  check('Local assistant help mentions the Big 100 and Logic Lab', /Big 100/.test(laHelp.answer) && laHelp.links?.some((l) => l.to === '/big100') && laHelp.links?.some((l) => l.to === '/logic-lab'), laHelp.answer.slice(0, 70));

  const logout = await cadet.post('/api/auth/logout', {});
  check('Logout works', logout.status === 200);
  const afterLogout = await cadet.get('/api/auth/me');
  check('Session is cleared after logout', afterLogout.status === 401, `status=${afterLogout.status}`);

  section('Session security');
  const secA = new Client('secA'), secB = new Client('secB');
  const secName = `Sec_${stamp}`.slice(0, 20);
  const secReg = await secA.post('/api/auth/register', { username: secName, password: 'First#Pass123', displayName: 'Security Tester' });
  const secLogin = await secB.post('/api/auth/login', { username: secName, password: 'First#Pass123' });
  const secChange = await secA.post('/api/auth/change-password', { currentPassword: 'First#Pass123', newPassword: 'Second#Pass456' });
  const secAOk = await secA.get('/api/auth/me');
  const secBOld = await secB.get('/api/auth/me');
  check('Password change keeps this session and signs out other sessions', secReg.status === 201 && secLogin.status === 200 && secChange.status === 200 && secAOk.status === 200 && secBOld.status === 401, `change=${secChange.status} current=${secAOk.status} other=${secBOld.status}`);
  const secLogin2 = await secB.post('/api/auth/login', { username: secName, password: 'Second#Pass456' });
  const secRecover = await anon.post('/api/auth/recover', { username: secName, recoveryCode: secReg.data?.recoveryCode, newPassword: 'Third#Pass789' });
  const secAOld = await secA.get('/api/auth/me');
  const secBOld2 = await secB.get('/api/auth/me');
  check('Account recovery signs out all existing sessions', secLogin2.status === 200 && secRecover.status === 200 && Boolean(secRecover.data?.recoveryCode) && secAOld.status === 401 && secBOld2.status === 401, `recover=${secRecover.status} a=${secAOld.status} b=${secBOld2.status}`);

  section('Public account deletion');
  const delA = new Client('delA');
  const delName = `Del_${stamp}`.slice(0, 20);
  const delReg = await delA.post('/api/auth/register', { username: delName, password: 'Delete#Pass123', displayName: 'Delete Tester' });
  const delSaved = await delA.post('/api/saved', { type: 'argument', title: 'Keep?', content: 'This note is deleted with the account.', tags: ['test'] });
  const delOwner = await owner.del('/api/auth/account', { password: OWNER_PASS });
  const delBad = await delA.del('/api/auth/account', { password: 'wrong-password' });
  const delEmpty = await delA.del('/api/auth/account', {});
  const delOk = await delA.del('/api/auth/account', { password: 'Delete#Pass123' });
  const delMe = await delA.get('/api/auth/me');
  const delLogin = await anon.post('/api/auth/login', { username: delName, password: 'Delete#Pass123' });
  const delReuse = await delA.post('/api/auth/register', { username: delName, password: 'Again#Pass456', displayName: 'Second Tester' });
  check('Owner account cannot be deleted from the profile page', delOwner.status === 403, `status=${delOwner.status}`);
  check('Delete account needs the right password and clears the session', delReg.status === 201 && delSaved.ok && delBad.status === 401 && delEmpty.status === 401 && delOk.status === 200 && delMe.status === 401 && delLogin.status === 401, `bad=${delBad.status} empty=${delEmpty.status} ok=${delOk.status} me=${delMe.status} login=${delLogin.status}`);
  check('Deleted account frees the username for a new account', delReuse.status === 201 && delReuse.data?.user?.username === delName && delReuse.data?.user?.role === 'student', `reuse=${delReuse.status}`);
  const delAnon = await anon.del('/api/auth/account', { password: 'Delete#Pass123' });
  check('Delete account requires a signed-in session', delAnon.status === 401, `status=${delAnon.status}`);
}

main().catch((err) => { failed++; failures.push(`Unhandled error: ${err.message}`); console.error(err); }).finally(() => {
  console.log(`\n==== RESULT: ${passed} passed, ${failed} failed ====`);
  if (failures.length) { console.log('Failures:'); for (const f of failures) console.log(' - ' + f); }
  process.exit(failed ? 1 : 0);
});

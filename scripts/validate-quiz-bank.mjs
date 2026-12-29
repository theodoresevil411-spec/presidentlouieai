// Validates the 600-question adaptive Skill Quiz bank: server/quiz-bank/level-1.js ... level-6.js
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CATS = ['Logic', 'Fallacies & Language', 'Arguments & Debate', 'Philosophy & Science', 'Rhetoric & Persuasion'];
const TARGET = { 'Logic': 30, 'Fallacies & Language': 25, 'Arguments & Debate': 20, 'Philosophy & Science': 15, 'Rhetoric & Persuasion': 10 };
const PER_LEVEL = 100;
let errors = 0;
const fail = (msg) => { errors++; if (errors <= 100) console.log('  FAIL ' + msg); };
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const seenIds = new Map();
const seenTexts = new Map();

for (let level = 1; level <= 6; level++) {
  const file = path.join(HERE, '..', 'server', 'quiz-bank', `level-${level}.js`);
  if (!existsSync(file)) { console.log(`Level ${level}: MISSING (${file})`); errors++; continue; }
  let list;
  try {
    list = (await import(pathToFileURL(file).href + '?t=' + Date.now())).default;
  } catch (e) {
    console.log(`Level ${level}: IMPORT ERROR ${e.message}`);
    errors++;
    continue;
  }
  if (!Array.isArray(list)) { console.log(`Level ${level}: default export is not an array`); errors++; continue; }
  if (list.length !== PER_LEVEL) fail(`level ${level}: expected ${PER_LEVEL} questions, found ${list.length}`);
  const cats = {};
  const ans = [0, 0, 0, 0];
  const localIds = new Set();
  const localTexts = new Set();
  list.forEach((q, i) => {
    const at = `level ${level} item ${i + 1}`;
    if (!q || typeof q !== 'object') { fail(`${at}: not an object`); return; }
    if (q.level !== level) fail(`${at}: level must be ${level} (got ${q.level})`);
    const expectedId = `q${level}-${String(i + 1).padStart(3, '0')}`;
    if (q.id !== expectedId) fail(`${at}: id must be ${expectedId} (got ${q.id})`);
    if (localIds.has(q.id)) fail(`${at}: duplicate id ${q.id}`);
    localIds.add(q.id);
    if (seenIds.has(q.id)) fail(`${at}: id ${q.id} also used at ${seenIds.get(q.id)}`); else seenIds.set(q.id, at);
    if (typeof q.text !== 'string' || q.text.trim().length < 8) fail(`${at}: text is missing or too short`);
    if (q.text && q.text.length > 320) fail(`${at}: text is too long (${q.text.length} chars)`);
    const nt = norm(q.text);
    if (localTexts.has(nt)) fail(`${at}: duplicate text in level ${level}`);
    localTexts.add(nt);
    if (seenTexts.has(nt)) fail(`${at}: text duplicates ${seenTexts.get(nt)}`); else seenTexts.set(nt, at);
    if (!CATS.includes(q.category)) fail(`${at}: bad category ${JSON.stringify(q.category)}`);
    if (!Array.isArray(q.options) || q.options.length !== 4) fail(`${at}: needs exactly 4 options`);
    else {
      if (q.options.some((o) => typeof o !== 'string' || !o.trim() || o.length > 160)) fail(`${at}: options must be non-empty strings under 160 chars`);
      if (new Set(q.options.map((o) => norm(o))).size !== 4) fail(`${at}: options must be distinct`);
      if (q.options.some((o) => /all of the above|none of the above|both a and b/i.test(o))) fail(`${at}: do not use all/none/both options`);
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) fail(`${at}: answer must be 0, 1, 2, or 3`);
    else ans[q.answer]++;
    if (typeof q.explain !== 'string' || q.explain.trim().length < 15) fail(`${at}: explain is missing or too short`);
    if (q.explain && q.explain.length > 260) fail(`${at}: explain is too long`);
    if (CATS.includes(q.category)) cats[q.category] = (cats[q.category] || 0) + 1;
  });
  const catSummary = CATS.map((c) => `${c.split(' ')[0]}=${cats[c] || 0}`).join(' ');
  console.log(`Level ${level}: n=${list.length} | ${catSummary} | answers=[${ans.join(',')}]`);
  for (const c of CATS) {
    const have = cats[c] || 0;
    if (Math.abs(have - TARGET[c]) > 2) fail(`level ${level}: category "${c}" has ${have}, expected ${TARGET[c]}`);
  }
  ans.forEach((n, idx) => { if (n < 18 || n > 32) fail(`level ${level}: answer index ${idx} used ${n} times (keep each index between 18 and 32)`); });
}

const total = seenIds.size;
console.log(`\nTOTAL unique ids: ${total} / 600 | unique texts: ${seenTexts.size}`);
if (total !== 600) fail(`expected 600 unique questions across the bank, found ${total}`);
console.log(errors === 0 ? 'BANK OK' : `BANK HAS ${errors} PROBLEM(S)`);
process.exit(errors === 0 ? 0 : 1);

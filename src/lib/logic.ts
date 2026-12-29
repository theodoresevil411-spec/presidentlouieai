// Propositional logic truth-table engine for the Logic Playground.
export interface TruthTable { ok: boolean; error?: string; vars: string[]; rows: { values: Record<string, boolean>; result: boolean }[]; classification?: 'Tautology' | 'Contradiction' | 'Contingent'; normalized?: string }

type Tok = { t: string; v?: string };
function tokenize(input: string): Tok[] {
  let s = String(input || '').trim();
  s = s.replace(/<->|<=>|↔/g, ' ↔ ').replace(/->|→|=>/g, ' -> ').replace(/∧/g, ' & ').replace(/∨/g, ' | ').replace(/¬/g, ' ~ ').replace(/\./g, ' & ').replace(/\bAND\b/gi, ' & ').replace(/\bOR\b/gi, ' | ').replace(/\bNOT\b/gi, ' ~ ').replace(/\bXOR\b/gi, ' ^ ');
  const out: Tok[] = []; let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    const two = s.slice(i, i + 2); if (['->', '↔'].includes(two)) { out.push({ t: two }); i += 2; continue; }
    const ch = s[i];
    if ('()&|~!^'.includes(ch)) { out.push({ t: ch === '!' ? '~' : ch }); i++; continue; }
    const m = /^[A-Za-z][A-Za-z0-9_]*/.exec(s.slice(i));
    if (m) { const word = m[0]; const low = word.toLowerCase(); if (low === 'true' || low === 'false') out.push({ t: 'const', v: low }); else out.push({ t: 'var', v: word }); i += word.length; continue; }
    throw new Error(`Unexpected character “${ch}” at position ${i + 1}.`);
  }
  return out;
}

export function buildTruthTable(expression: string): TruthTable {
  const empty: TruthTable = { ok: false, vars: [], rows: [], error: 'Type a formula, for example (P -> Q) & P -> Q' };
  if (!expression.trim()) return empty;
  let tokens: Tok[];
  try { tokens = tokenize(expression); } catch (e: any) { return { ...empty, error: e.message }; }
  if (!tokens.length) return empty;
  let pos = 0; const vars = new Set<string>();
  const peek = () => tokens[pos]; const eat = (t: string) => { if (tokens[pos]?.t === t) return tokens[pos++]; return null; };
  type Fn = (a: Record<string, boolean>) => boolean;
  function parseIff(): Fn {
    let left = parseImplies();
    while (peek()?.t === '↔') { pos++; const right = parseImplies(); const l = left; left = (a) => l(a) === right(a); }
    return left;
  }
  function parseImplies(): Fn {
    const left = parseOr();
    if (peek()?.t === '->') { pos++; const right = parseImplies(); return (a) => !left(a) || right(a); }
    return left;
  }
  function parseOr(): Fn {
    let left = parseAnd();
    while (peek()?.t === '|' || peek()?.t === '^') { const op = tokens[pos++].t; const right = parseAnd(); const l = left, r = right; left = op === '|' ? (a) => l(a) || r(a) : (a) => l(a) !== r(a); }
    return left;
  }
  function parseAnd(): Fn {
    let left = parseNot();
    while (peek()?.t === '&') { pos++; const right = parseNot(); const l = left, r = right; left = (a) => l(a) && r(a); }
    return left;
  }
  function parseNot(): Fn {
    if (peek()?.t === '~') { pos++; const inner = parseNot(); return (a) => !inner(a); }
    return parseAtom();
  }
  function parseAtom(): Fn {
    const tok = tokens[pos];
    if (!tok) throw new Error('The formula ends too early. Check for a missing term.');
    if (tok.t === '(') { pos++; const inner = parseIff(); if (!eat(')')) throw new Error('Missing closing parenthesis “)”.'); return inner; }
    if (tok.t === 'const') { pos++; const val = tok.v === 'true'; return () => val; }
    if (tok.t === 'var') { pos++; const name = tok.v!; vars.add(name); return (a) => Boolean(a[name]); }
    throw new Error(`Unexpected “${tok.t === 'var' ? tok.v : tok.t}” at token ${pos + 1}.`);
  }
  let fn: Fn;
  try {
    fn = parseIff();
    if (pos < tokens.length) throw new Error(`Unexpected “${tokens[pos].v || tokens[pos].t}” after the formula. Check the operators.`);
  } catch (e: any) { return { ...empty, error: e.message }; }
  const names = Array.from(vars).sort((a, b) => a.localeCompare(b));
  if (names.length > 6) return { ...empty, error: 'Use at most 6 different proposition letters so the table stays readable.' };
  const rowCount = Math.pow(2, names.length);
  const rows: TruthTable['rows'] = [];
  let anyTrue = false, anyFalse = false;
  for (let i = 0; i < rowCount; i++) {
    const values: Record<string, boolean> = {};
    names.forEach((name, bit) => { values[name] = Boolean((i >> (names.length - 1 - bit)) & 1); });
    const result = names.length === 0 ? fn(values) : fn(values);
    if (result) anyTrue = true; else anyFalse = true;
    rows.push({ values, result });
  }
  const classification = anyTrue && !anyFalse ? 'Tautology' : !anyTrue && anyFalse ? 'Contradiction' : 'Contingent';
  const normalized = names.length ? expression.trim() : expression.trim();
  return { ok: true, vars: names, rows, classification, normalized };
}

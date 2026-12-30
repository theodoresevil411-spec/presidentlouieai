// Truth tables and validity checks for the Logic Lab.
// Formulas use single-letter variables (A-Z) and constants true/false.
// Operators: ~ ! not | & and | | or | ^ xor | -> => implies | <-> <=> iff

const MAX_FORMULA_LEN = 400;
const MAX_VARIABLES = 4;
const MAX_PREMISES = 8;

function tokenize(input) {
  const text = String(input || '').trim();
  if (!text) throw new Error('Enter a formula.');
  if (text.length > MAX_FORMULA_LEN) throw new Error(`Formula is too long (maximum ${MAX_FORMULA_LEN} characters).`);
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (text.startsWith('<->', i) || text.startsWith('<=>', i)) { tokens.push({ type: 'IFF' }); i += 3; continue; }
    if (text.startsWith('->', i) || text.startsWith('=>', i)) { tokens.push({ type: 'IMPLIES' }); i += 2; continue; }
    if (text.startsWith('&&', i)) { tokens.push({ type: 'AND' }); i += 2; continue; }
    if (text.startsWith('||', i)) { tokens.push({ type: 'OR' }); i += 2; continue; }
    const simple = { '¬': 'NOT', '~': 'NOT', '!': 'NOT', '∧': 'AND', '&': 'AND', '∨': 'OR', '|': 'OR', '⊕': 'XOR', '^': 'XOR', '→': 'IMPLIES', '⊃': 'IMPLIES', '↔': 'IFF', '≡': 'IFF', '(': 'LPAREN', ')': 'RPAREN' }[ch];
    if (simple) { tokens.push({ type: simple }); i++; continue; }
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < text.length && /[A-Za-z]/.test(text[j])) j++;
      const word = text.slice(i, j);
      const lower = word.toLowerCase();
      if (lower === 'not') tokens.push({ type: 'NOT' });
      else if (lower === 'and') tokens.push({ type: 'AND' });
      else if (lower === 'or') tokens.push({ type: 'OR' });
      else if (lower === 'xor') tokens.push({ type: 'XOR' });
      else if (lower === 'implies' || lower === 'imp') tokens.push({ type: 'IMPLIES' });
      else if (lower === 'iff' || lower === 'equiv') tokens.push({ type: 'IFF' });
      else if (lower === 'true') tokens.push({ type: 'TRUE' });
      else if (lower === 'false') tokens.push({ type: 'FALSE' });
      else if (word.length === 1) tokens.push({ type: 'VAR', name: word.toUpperCase() });
      else throw new Error(`Unknown word "${word}". Use single letters like P, Q, R for statements.`);
      i = j;
      continue;
    }
    if (ch === '1' || ch === '0') { tokens.push({ type: ch === '1' ? 'TRUE' : 'FALSE' }); i++; continue; }
    throw new Error(`Unexpected character "${ch}". Use ~, &, |, ->, <-> and parentheses.`);
  }
  tokens.push({ type: 'EOF' });
  return tokens;
}

function parse(input) {
  const tokens = tokenize(input);
  let pos = 0;
  const peek = () => tokens[pos];
  const next = () => tokens[pos++];
  const expect = (type) => {
    if (peek().type !== type) throw new Error(type === 'RPAREN' ? 'Missing closing parenthesis.' : 'Check the formula near an operator.');
    return next();
  };

  function parseIff() {
    let left = parseImplies();
    while (peek().type === 'IFF') { next(); left = { op: 'IFF', left, right: parseImplies() }; }
    return left;
  }
  function parseImplies() {
    const left = parseXor();
    if (peek().type === 'IMPLIES') {
      next();
      return { op: 'IMPLIES', left, right: parseImplies() }; // right-associative
    }
    return left;
  }
  function parseXor() {
    let left = parseOr();
    while (peek().type === 'XOR') { next(); left = { op: 'XOR', left, right: parseOr() }; }
    return left;
  }
  function parseOr() {
    let left = parseAnd();
    while (peek().type === 'OR') { next(); left = { op: 'OR', left, right: parseAnd() }; }
    return left;
  }
  function parseAnd() {
    let left = parseNot();
    while (peek().type === 'AND') { next(); left = { op: 'AND', left, right: parseNot() }; }
    return left;
  }
  function parseNot() {
    if (peek().type === 'NOT') { next(); return { op: 'NOT', child: parseNot() }; }
    return parsePrimary();
  }
  function parsePrimary() {
    const t = peek();
    if (t.type === 'VAR') { next(); return { op: 'VAR', name: t.name }; }
    if (t.type === 'TRUE' || t.type === 'FALSE') { next(); return { op: 'CONST', value: t.type === 'TRUE' }; }
    if (t.type === 'LPAREN') {
      next();
      const inner = parseIff();
      expect('RPAREN');
      return inner;
    }
    if (t.type === 'EOF') throw new Error('The formula ends too early.');
    if (t.type === 'RPAREN') throw new Error('Unexpected closing parenthesis.');
    throw new Error('Check for a missing value before an operator.');
  }

  const ast = parseIff();
  if (peek().type !== 'EOF') throw new Error('Unexpected extra input. Check parentheses and operators.');
  return ast;
}

function collectVars(node, set = new Set()) {
  if (!node) return set;
  if (node.op === 'VAR') set.add(node.name);
  if (node.left) collectVars(node.left, set);
  if (node.right) collectVars(node.right, set);
  if (node.child) collectVars(node.child, set);
  return set;
}

function evaluate(node, env) {
  switch (node.op) {
    case 'VAR': return Boolean(env[node.name]);
    case 'CONST': return node.value;
    case 'NOT': return !evaluate(node.child, env);
    case 'AND': return evaluate(node.left, env) && evaluate(node.right, env);
    case 'OR': return evaluate(node.left, env) || evaluate(node.right, env);
    case 'XOR': return evaluate(node.left, env) !== evaluate(node.right, env);
    case 'IMPLIES': return !evaluate(node.left, env) || evaluate(node.right, env);
    case 'IFF': return evaluate(node.left, env) === evaluate(node.right, env);
    default: throw new Error('Invalid formula.');
  }
}

function assignments(variables) {
  const total = 1 << variables.length;
  const rows = [];
  for (let n = 0; n < total; n++) {
    const values = {};
    variables.forEach((v, i) => { values[v] = Boolean((n >> (variables.length - 1 - i)) & 1); });
    rows.push(values);
  }
  return rows;
}

function parseLimit(input) {
  const ast = parse(input);
  const set = collectVars(ast);
  if (set.size > MAX_VARIABLES) throw new Error(`Use no more than ${MAX_VARIABLES} letter variables so the table stays readable.`);
  return { ast, variables: [...set].sort() };
}

export function buildTruthTable(input) {
  try {
    const formula = String(input || '').trim();
    const { ast, variables } = parseLimit(formula);
    const rows = assignments(variables).map((values) => ({ values, value: evaluate(ast, values) }));
    const trueRows = rows.filter((r) => r.value).length;
    const totalRows = rows.length;
    const classification = trueRows === totalRows ? 'tautology' : trueRows === 0 ? 'contradiction' : 'contingent';
    return { ok: true, formula, variables, rows, trueRows, totalRows, classification };
  } catch (err) {
    return { ok: false, error: err.message || 'Could not read that formula.' };
  }
}

export function checkArgument({ premises, conclusion } = {}) {
  try {
    const list = Array.isArray(premises) ? premises.map((p) => String(p || '').trim()).filter(Boolean) : [];
    const goal = String(conclusion || '').trim();
    if (!list.length) return { ok: false, error: 'Add at least one premise.' };
    if (!goal) return { ok: false, error: 'Add a conclusion.' };
    if (list.length > MAX_PREMISES) return { ok: false, error: `Use no more than ${MAX_PREMISES} premises.` };
    const parsedPremises = list.map((formula, i) => {
      try { return { formula, ...parseLimit(formula) }; }
      catch (err) { throw new Error(`Premise ${i + 1}: ${err.message}`); }
    });
    let parsedConclusion;
    try { parsedConclusion = { formula: goal, ...parseLimit(goal) }; }
    catch (err) { throw new Error(`Conclusion: ${err.message}`); }
    const varSet = new Set();
    for (const p of parsedPremises) p.variables.forEach((v) => varSet.add(v));
    parsedConclusion.variables.forEach((v) => varSet.add(v));
    const variables = [...varSet].sort();
    if (variables.length > MAX_VARIABLES) throw new Error(`Use no more than ${MAX_VARIABLES} letter variables in the whole argument.`);

    const rows = assignments(variables).map((values) => {
      const premiseValues = parsedPremises.map((p) => evaluate(p.ast, values));
      const conclusionValue = evaluate(parsedConclusion.ast, values);
      return { values, premiseValues, conclusion: conclusionValue };
    });
    const counterexamples = rows.filter((r) => r.premiseValues.every(Boolean) && !r.conclusion);
    const consistent = rows.some((r) => r.premiseValues.every(Boolean));
    return {
      ok: true,
      premises: list,
      conclusion: goal,
      variables,
      rows,
      rowCount: rows.length,
      valid: counterexamples.length === 0,
      vacuous: counterexamples.length === 0 && !consistent,
      premisesConsistent: consistent,
      counterexample: counterexamples[0] || null,
      counterexampleCount: counterexamples.length,
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Could not check that argument.' };
  }
}

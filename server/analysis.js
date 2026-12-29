import { FALLACIES, FALLACY_BY_ID } from './fallacies.js';

export const clamp = (n, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, Math.round(n)));

export function splitSentences(text) {
  const out = [];
  for (const rawLine of String(text || '').replace(/\r/g, '').split(/\n+/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/(?<=[.!?])\s+(?=[A-Z"'(])|(?<=[.!?])\s+(?=(?:P\d|C|Premise|Conclusion|Therefore|Thus|Hence|So)\b)/).map((s) => s.trim()).filter(Boolean);
    for (const p of parts) out.push(p);
  }
  return out;
}

export function stripLabel(s) {
  return String(s || '').replace(/^\s*(?:p\s*\d+|premise\s*\d+|premises?\s*[:\-]|c\s*[:.)\-]|conclusion\s*[:\-])\s*/i, '').trim();
}

const EVIDENCE_RE = /\b\d+(?:\.\d+)?\s*(?:%|percent|million|billion|thousand|years?|studies|participants|people|cases)?|\b(?:study|studies|data|research|survey|report|record|records|measured|documented|according to|for example|for instance|evidence|statistics|experiment|trial|witness|witnesses|court|historically|analysis|sample|poll|audit|log|logs|receipt|video|footage|photo|source)\b/i;

function locationOf(text, index) {
  const before = text.slice(0, Math.max(0, index));
  const line = before.split('\n').length;
  const start = text.lastIndexOf('\n', Math.max(0, index - 1)) + 1;
  let end = text.indexOf('\n', index);
  if (end === -1) end = text.length;
  const excerpt = text.slice(start, Math.min(end, start + 150)).trim();
  return { line, excerpt };
}

export function detectFormal(text) {
  const raw = splitSentences(text).map(stripLabel).map((s) => s.replace(/[.\s]+$/, '').trim()).filter(Boolean);
  // Pattern 1: conditional "If A, then B" / "If A then B" / "A -> B" / "A implies B"
  let cond = null;
  for (const s of raw) {
    let m = s.match(/^if\s+(.+?)(?:,\s*|\s+)then\s+(.+)$/i);
    if (!m) m = s.match(/^(.+?)\s*(?:→|->|=>|implies)\s*(.+)$/i);
    if (m) { cond = { a: m[1].trim(), b: m[2].trim(), sentence: s }; break; }
  }
  if (!cond) return null;
  const norm = (s) => s.toLowerCase().replace(/[.\s]+$/g, '').replace(/\s+/g, ' ').trim();
  const negOf = (s) => {
    const n = norm(s);
    return [n.replace(/^not\s+/, ''), n.replace(/^no\s+/, ''), n.replace(/^it is not true that\s+/, ''), n.replace(/^it is false that\s+/, '')];
  };
  const A = norm(cond.a), B = norm(cond.b);
  const isNeg = (s) => /^(?:not\s+|no\s+|it is not (?:the case )?that\s+|it is false that\s+)/i.test(norm(s)) || /\bnot\b/i.test(norm(s));
  const base = (s) => norm(s).replace(/^(?:not|no|it is not (?:the case )?that|it is false that)\s+/i, '').replace(/\bnot\b/g, '').replace(/\s+/g, ' ').trim();
  const others = raw.filter((s) => s !== cond.sentence);
  for (const o of others) {
    const n = norm(o);
    const ob = base(o), neg = isNeg(o);
    if (ob === A && !neg) return { form: 'Modus Ponens', valid: true, explanation: `The conditional says "${cond.a}" is sufficient for "${cond.b}". The other premise affirms "${cond.a}", so "${cond.b}" follows.`, conditional: cond, second: o };
    if (ob === B && neg) return { form: 'Modus Tollens', valid: true, explanation: `The conditional says "${cond.a}" guarantees "${cond.b}". The other premise denies "${cond.b}", so "${cond.a}" must be false.`, conditional: cond, second: o };
    if (ob === B && !neg) return { form: 'Affirming the Consequent', valid: false, explanation: `"${cond.b}" can have other causes. The conditional only says if "${cond.a}" then "${cond.b}"; it does not say only if.`, conditional: cond, second: o };
    if (ob === A && neg) return { form: 'Denying the Antecedent', valid: false, explanation: `The conditional says "${cond.a}" is enough for "${cond.b}", not the only route to it. "${cond.a}" being false does not force "${cond.b}" to be false.`, conditional: cond, second: o };
  }
  return null;
}

export function extractStructure(text) {
  const sentences = splitSentences(text);
  const indicators = [];
  const premises = [];
  let conclusion = '';
  let conclusionSource = 'inferred';
  const conclusionStart = /^(?:therefore|thus|hence|so|consequently|it follows that|clearly|in conclusion|this shows that|we can conclude(?: that)?|as a result|which means(?: that)?)[,:]?\s+/i;
  const inlineConclusion = /\b(?:therefore|thus|hence|consequently|which shows that|this shows that|it follows that)\b[,:]?\s+/i;

  const cLabel = sentences.find((s) => /^\s*(?:c\s*[:.)\-]|conclusion\s*[:\-])/i.test(s));
  if (cLabel) {
    conclusion = stripLabel(cLabel).replace(/^(?:therefore|thus|hence)[,:]?\s+/i, '');
    conclusionSource = 'explicit label';
    for (const s of sentences) if (s !== cLabel) premises.push(s);
  } else {
    for (const s of sentences) {
      if (conclusionStart.test(s)) { indicators.push((s.match(conclusionStart) || [''])[0].trim().replace(/[,:]$/, '')); if (!conclusion) { conclusion = stripLabel(s.replace(conclusionStart, '')); conclusionSource = 'indicator word'; } else premises.push(s); }
      else if (inlineConclusion.test(s) && s.split(inlineConclusion).length === 2) {
        const [before, after] = s.split(inlineConclusion);
        if (before.trim()) premises.push(before.trim());
        indicators.push((s.match(inlineConclusion) || [''])[0].trim().replace(/[,:]$/, ''));
        if (!conclusion) { conclusion = after.trim(); conclusionSource = 'indicator word'; }
      } else premises.push(s);
    }
    if (!conclusion) {
      // "because" structure: claim because reason
      const becauseSentence = sentences.find((s) => /\bbecause\b|\bsince\b/i.test(s));
      if (sentences.length === 1 && becauseSentence) {
        const m = becauseSentence.match(/^(.+?)\s+(?:because|since)\s+(.+)$/i);
        if (m) { conclusion = m[1].trim(); premises.length = 0; premises.push(m[2].trim()); conclusionSource = 'because-clause'; }
      }
      if (!conclusion && sentences.length > 0) {
        conclusion = stripLabel(sentences[sentences.length - 1]);
        const idx = premises.lastIndexOf(sentences[sentences.length - 1]);
        if (idx >= 0) premises.splice(idx, 1);
        conclusionSource = premises.length ? 'inferred as final sentence' : 'inferred as the only claim';
      }
    }
  }

  const cleanPremises = premises.map((p) => stripLabel(p)).filter((p) => p && p !== conclusion).map((p, i) => {
    const hasEvidence = EVIDENCE_RE.test(p);
    const isDefinitional = /\b(?:means|defined as|by definition|is a|are a|is an|are an)\b/i.test(p) && p.split(/\s+/).length < 18;
    return { id: `P${i + 1}`, text: p, hasEvidence, supported: hasEvidence || isDefinitional, supportNote: hasEvidence ? 'Cites data, a source, or an example.' : (isDefinitional ? 'Definitional or conceptual premise; still check it is acceptable.' : 'No evidence or source is cited.') };
  });
  return { sentences, premises: cleanPremises, conclusion, conclusionSource, indicators: [...new Set(indicators)] };
}

export function detectFallacies(text) {
  const results = [];
  const lower = String(text || '').toLowerCase();
  const taken = new Set();
  for (const f of FALLACIES) {
    for (const cue of f.cues) {
      let re;
      try { re = new RegExp(cue, 'ig'); } catch { continue; }
      let m;
      while ((m = re.exec(lower)) !== null) {
        if (!m[0] || m.index === re.lastIndex) { re.lastIndex++; continue; }
        const loc = locationOf(text, m.index);
        const key = `${f.id}:${loc.line}`;
        if (!taken.has(key)) {
          taken.add(key);
          const start = Math.max(0, m.index - 45), end = Math.min(text.length, m.index + m[0].length + 55);
          results.push({ id: f.id, name: f.name, category: f.category, location: loc, evidence: text.slice(start, end).replace(/\s+/g, ' ').trim(), matched: m[0], why: f.why, counter: f.counter, confidence: 'pattern match' });
        }
        break;
      }
      if (results.some((r) => r.id === f.id)) break;
    }
  }
  return results;
}

const AMBIGUOUS = {
  freedom: ['absence of interference', 'real ability to act', 'political self-rule'],
  fair: ['equal treatment', 'proportional reward', 'following the rules'],
  fairness: ['equal treatment', 'proportional reward', 'following the rules'],
  natural: ['occurring without human action', 'morally right or fitting', 'normal or usual'],
  power: ['causal ability', 'political authority', 'physical strength', 'electrical energy'],
  strong: ['physically powerful', 'well supported by evidence', 'influential'],
  theory: ['a testable explanatory framework', 'a bare guess'],
  significant: ['statistically detectable', 'large or important', 'meaningful to someone'],
  best: ['most effective for a goal', 'morally best', 'most preferred by most people'],
  normal: ['statistically common', 'expected or proper', 'healthy'],
  infinite: ['unbounded in size', 'endless in time', 'maximally great'],
  omnipotent: ['can do anything logically possible', 'can do literally anything', 'has maximal power'],
  omnipresent: ['present everywhere at once', 'present throughout all of reality', 'aware of everything'],
  transcendent: ['beyond space and time', 'superior or supreme', 'beyond human concepts'],
  dimension: ['a measurable axis such as length', 'a realm or universe in fiction', 'an aspect of a situation'],
  tier: ['a community power label', 'a formal rank', 'a level in a game'],
  solos: ['defeats alone', 'defeats an entire team alone', 'effortlessly defeats'],
  wins: ['wins under these rules', 'wins in a random encounter', 'has a higher power tier'],
  can: ['is physically able to', 'is permitted to', 'it is possible that'],
  should: ['is morally required to', 'is prudent to', 'is expected to'],
  reality: ['the physical universe', 'what exists objectively', 'a simulation or constructed world'],
  consciousness: ['subjective experience', 'wakefulness', 'self-awareness'],
  person: ['a human being', 'a rational moral agent', 'a being with rights'],
  violence: ['physical force causing harm', 'any coercive force', 'structural harm'],
  average: ['typical in a statistical sense', 'mediocre', 'expected value'],
  many: ['more than a few', 'most', 'a large number relative to the context'],
  most: ['more than half', 'the largest share', 'almost all'],
  some: ['at least one', 'a few', 'a substantial portion'],
  always: ['in every case without exception', 'usually or typically'],
  never: ['in no case', 'rarely in practice'],
};
const VAGUE_QUANTIFIERS = new Set(['many', 'some', 'most', 'often', 'rarely', 'usually', 'significant', 'substantial', 'several', 'few', 'regularly']);

export function findAmbiguities(text) {
  const out = [];
  const lower = String(text || '').toLowerCase();
  for (const [term, senses] of Object.entries(AMBIGUOUS)) {
    const re = new RegExp(`\\b${term}\\b`, 'i');
    const m = re.exec(lower);
    if (m) {
      const loc = locationOf(text, m.index);
      out.push({ term, location: loc, issue: VAGUE_QUANTIFIERS.has(term) ? `The quantifier "${term}" is not precise.` : `"${term}" has several meanings that can change the argument.`, senses, question: VAGUE_QUANTIFIERS.has(term) ? `Exactly how many or how much do you mean by "${term}"?` : `Which sense of "${term}" are you using, and does the argument work with that sense throughout?` });
      if (out.length >= 8) break;
    }
  }
  return out;
}

export function findHiddenAssumptions(text, structure) {
  const t = String(text || '').toLowerCase();
  const out = [];
  const add = (assumption, why, challenge, kind) => { if (!out.some((o) => o.assumption === assumption)) out.push({ assumption, why, challenge, kind }); };
  if (/\b(?:cause|causes|caused|causing|leads? to|results? in|due to|because of|makes? .{0,25}(?:happen|win|fail)|drives?)\b/.test(t)) {
    add('The cited factor is genuinely causal: no common cause, reverse causation, or coincidence explains the link.', 'Causal words connect events, but causation needs more than sequence or correlation.', 'What evidence rules out reverse causation and common causes?', 'Causality');
  }
  if (/\b(?:all|every|always|never|none|no one|everyone|entirely|100%)\b/.test(t)) {
    add('The evidence covers enough cases to support this universal generalization.', 'A single word like "all" or "never" makes a claim that one counterexample can defeat.', 'What would count as a counterexample, and has it been ruled out?', 'Generalization');
  }
  if (/\b(?:should|ought|must be|morally|wrong|right|unjust|just|evil|good|acceptable|unacceptable|deserves?)\b/.test(t)) {
    add('A normative premise links the facts to the value judgment; facts alone do not entail what ought to be.', 'An is-claim does not entail an ought-claim without a bridging value premise.', 'What moral principle connects your factual premises to your value conclusion?', 'Values');
  }
  if (/\b(?:better|worse|best|worst|stronger|weaker|wins?|beats?|defeats?|solos?|stomps?|outclasses|greater than|superior)\b/.test(t)) {
    add('The comparison uses a consistent standard, and the compared cases are relevantly similar.', 'Comparatives presuppose a dimension and standard of comparison.', 'Better or stronger by which measure, and under which rules?', 'Comparison');
  }
  if (/\b(?:experts?|scientists?|studies|research|report|said|according to|statistics|data|survey|source)\b/.test(t)) {
    add('The cited sources are reliable, relevant, and accurately represented.', 'Testimony and data support a claim only if the source is trustworthy and in scope.', 'Who produced the source, are they qualified on this question, and does the source say what is claimed?', 'Testimony');
  }
  if (/\b(?:policy|law|ban|tax|reform|program|plan|invest|regulate|change should|we should)\b/.test(t)) {
    add('The proposed change will produce the predicted outcome, and the benefits outweigh the costs and risks.', 'Policy arguments rely on predictions and trade-offs that are often left unstated.', 'What is the causal mechanism, the cost, and the comparison with alternatives?', 'Policy');
  }
  if (/\b(?:must|certainly|impossible|necessarily|can never|cannot|has to)\b/.test(t)) {
    add('The evidence rules out the relevant alternatives, so the strong modal claim is justified.', 'Words like "must", "impossible", and "necessarily" exclude possibilities and need support.', 'What alternatives have been ruled out, and how?', 'Modality');
  }
  if (out.length === 0) {
    add('The premises are relevant to the conclusion and jointly sufficient for it.', 'Arguments often rely on an unstated link between premises and conclusion.', 'What extra premise, if any, is needed for the conclusion to follow?', 'Inference');
  }
  return out.slice(0, 6);
}

export function findContradictions(text) {
  const out = [];
  const clauses = [];
  splitSentences(text).forEach((s) => s.split(/\s+(?:and|but|yet|however)\s+/i).forEach((c) => clauses.push(c.replace(/[.!?]+$/, '').trim())));
  const normKey = (c) => {
    let neg = false;
    let s = c.toLowerCase();
    if (/\b(?:not|never|no|nobody|nothing)\b/.test(s) || /\w+n't\b/.test(s)) neg = true;
    s = s.replace(/\b(?:not|never|no|nobody|nothing)\b/g, '').replace(/\w+n't\b/g, '').replace(/\b(?:is|are|was|were|be|been|being|do|does|did|can|could|will|would|should|must|has|have|had)\b/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    return { key: s, neg };
  };
  const map = new Map();
  clauses.forEach((c, idx) => {
    const { key, neg } = normKey(c);
    if (key.split(' ').length < 2 || key.length < 8) return;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push({ clause: c, neg, idx });
  });
  for (const [key, arr] of map) {
    const pos = arr.find((x) => !x.neg), neg = arr.find((x) => x.neg);
    if (pos && neg) out.push({ statements: [pos.clause, neg.clause], issue: 'These claims appear to contradict each other (one affirms what the other denies).', fix: 'Withdraw one claim or clarify the different senses or cases so both can be true.' });
  }
  // Explicit "X and not X" inside a single clause
  const single = String(text).match(/\b([a-z][a-z\s]{3,30}?)\s+and\s+(?:also\s+)?not\s+\1\b/i);
  if (single && out.length === 0) out.push({ statements: [single[0]], issue: 'The sentence affirms and denies the same claim.', fix: 'Remove the contradiction or explain the different senses.' });
  return out.slice(0, 4);
}

export function findBurdenViolations(text) {
  const patterns = [
    { re: /\bprove me wrong\b/i, issue: 'Demands disproof after making a claim instead of offering evidence.' },
    { re: /\b(?:you can(?:not|'t) prove|no one can prove|nobody can prove)\b[^.!?\n]{0,50}\b(?:wrong|false|not|isn't|doesn't|don't)\b/i, issue: 'Treats lack of disproof as support for the claim.' },
    { re: /\bdisprove (?:it|that|this|my (?:claim|point))\b/i, issue: 'Asks the other side to carry the claimant\'s burden.' },
    { re: /\bno one has (?:ever )?(?:proven|disproven|shown)\b/i, issue: 'Uses absence of proof as if it settled the question.' },
    { re: /\bi do(?:n'?t| not) need (?:evidence|proof|to prove)\b/i, issue: 'Explicitly refuses the burden of proof.' },
  ];
  const out = [];
  for (const p of patterns) {
    const m = p.re.exec(text);
    if (m) {
      const loc = locationOf(text, m.index);
      out.push({ location: loc, quote: m[0], issue: p.issue, fix: 'Return the burden: "You made the claim. What is your evidence?" Then state what evidence would satisfy you.' });
    }
  }
  return out;
}

export function findUnsupportedAssertions(structure) {
  return structure.premises.filter((p) => !p.supported).map((p) => ({
    premise: p.id, text: p.text, issue: 'This premise is asserted without cited evidence, data, or a source.',
    fix: `Ask: "What evidence supports ${p.id}: '${p.text.slice(0, 90)}${p.text.length > 90 ? '...' : ''}'?" Or treat it as an assumption to be defended.`,
  }));
}

export function analyzeArgumentLocal(text) {
  const clean = String(text || '').trim();
  const structure = extractStructure(clean);
  const formal = detectFormal(clean);
  const allFallacies = detectFallacies(clean);
  if (formal && !formal.valid) {
    const fid = formal.form === 'Affirming the Consequent' ? 'affirming-consequent' : 'denying-antecedent';
    if (!allFallacies.some((f) => f.id === fid)) {
      const f = FALLACY_BY_ID[fid];
      allFallacies.unshift({ id: fid, name: f.name, category: 'Formal', location: { line: 1, excerpt: clean.slice(0, 140) }, evidence: `${formal.conditional.sentence} / ${formal.second}`, why: f.why, counter: f.counter, confidence: 'formal pattern', formal: true });
    }
  }
  const hiddenAssumptions = findHiddenAssumptions(clean, structure);
  const contradictions = findContradictions(clean);
  const ambiguities = findAmbiguities(clean);
  const burdenViolations = findBurdenViolations(clean);
  const unsupportedAssertions = findUnsupportedAssertions(structure);
  const supportedCount = structure.premises.length - unsupportedAssertions.length;

  let validity, soundness;
  if (formal) {
    validity = formal.valid
      ? { verdict: 'valid', label: `Valid — ${formal.form}`, explanation: formal.explanation }
      : { verdict: 'invalid', label: `Invalid — ${formal.form}`, explanation: formal.explanation };
  } else if (structure.premises.length === 0) {
    validity = { verdict: 'undetermined', label: 'No inference to test', explanation: 'No premises were given, so there is no inference supporting the conclusion.' };
  } else {
    validity = { verdict: 'undetermined', label: 'Not formally established', explanation: 'No standard valid form was detected automatically. Reconstruct the premises and conclusion, then test whether the premises could be true while the conclusion is false.' };
  }
  if (formal && !formal.valid) {
    soundness = { verdict: 'unsound', label: 'Unsound — invalid form', explanation: 'An invalid argument cannot be sound. Even if every premise is true, the conclusion does not follow.' };
  } else if (unsupportedAssertions.length > 0) {
    soundness = { verdict: 'undetermined', label: 'Not established', explanation: `${unsupportedAssertions.length} premise${unsupportedAssertions.length > 1 ? 's lack' : ' lacks'} cited support (${unsupportedAssertions.map((u) => u.premise).join(', ')}). Soundness cannot be confirmed until those premises are justified.` };
  } else if (formal && formal.valid && structure.premises.length > 0) {
    soundness = { verdict: 'sound', label: 'Provisionally sound', explanation: 'The form is valid and each premise cites some support or is definitional. Verify that the cited support is accurate and relevant before treating it as sound.' };
  } else {
    soundness = { verdict: 'undetermined', label: 'Not established', explanation: 'The premises cite support, but the inference has not been shown to be valid. Soundness requires both valid form and true premises.' };
  }

  let score = 48;
  if (formal) score += formal.valid ? 14 : -14;
  if (structure.premises.length >= 2) score += 6;
  score += Math.min(24, supportedCount * 8);
  score -= Math.min(22, unsupportedAssertions.length * 8);
  const high = allFallacies.filter((f) => ['Formal', 'Presumption', 'Burden', 'Values'].includes(f.category)).length;
  score -= Math.min(27, allFallacies.length * 8 + high * 2);
  score -= contradictions.length * 8;
  score -= Math.min(6, ambiguities.length * 2);
  score -= burdenViolations.length * 8;
  score += clean.split(/\s+/).length > 24 ? 4 : 0;
  score = clamp(score, 5, 96);
  const grade = score >= 85 ? 'A' : score >= 75 ? 'B' : score >= 62 ? 'C' : score >= 48 ? 'D' : 'F';

  const formLabel = formal ? formal.form : (structure.premises.length >= 2 ? 'Categorical / informal argument' : structure.premises.length === 1 ? 'Single-premise inference' : 'Assertion without premises');
  const weaknesses = [
    ...(formal && !formal.valid ? [`Formal error: ${formal.form}`] : []),
    ...allFallacies.slice(0, 3).map((f) => f.name),
    ...unsupportedAssertions.slice(0, 2).map((u) => `${u.premise} lacks cited support`),
    ...(contradictions.length ? ['Possible inconsistency between claims'] : []),
    ...(ambiguities.length ? [`Unclear term: "${ambiguities[0].term}"`] : []),
  ];
  return {
    engine: 'local', mode: 'full', input: clean, wordCount: clean.split(/\s+/).filter(Boolean).length,
    structure: { premises: structure.premises, conclusion: structure.conclusion, conclusionSource: structure.conclusionSource, indicators: structure.indicators },
    formal, validity, soundness, hiddenAssumptions, contradictions, fallacies: allFallacies, ambiguities, burdenViolations, unsupportedAssertions,
    dna: {
      claim: structure.conclusion || clean.slice(0, 160), structureType: formLabel, premiseCount: structure.premises.length,
      evidence: structure.premises.filter((p) => p.hasEvidence).map((p) => ({ premise: p.id, text: p.text })),
      warrants: hiddenAssumptions.map((h) => h.assumption),
      weaknesses: weaknesses.length ? weaknesses : ['No major structural defect detected by the local rules. Check the truth of each premise and the definitions of key terms.'],
      strength: score, grade,
    },
    strength: { score, grade, summary: score >= 75 ? 'Reasonably strong structure; tighten the remaining weak points.' : score >= 55 ? 'Mixed: the core idea is visible, but key steps need support or repair.' : 'Weak as presented: fix the structural problems before defending the conclusion.' },
  };
}

export const SCORE_CATEGORIES = [
  { key: 'logicalStructure', label: 'Logical Structure', weight: 1.2 },
  { key: 'validity', label: 'Validity', weight: 1.2 },
  { key: 'premiseJustification', label: 'Premise Justification', weight: 1.1 },
  { key: 'evidence', label: 'Evidence', weight: 1.1 },
  { key: 'rebuttals', label: 'Rebuttals', weight: 1 },
  { key: 'consistency', label: 'Consistency', weight: 1 },
  { key: 'clarity', label: 'Clarity', weight: 0.9 },
  { key: 'responsiveness', label: 'Responsiveness', weight: 1 },
  { key: 'burdenManagement', label: 'Burden Management', weight: 1 },
  { key: 'philosophicalDepth', label: 'Philosophical Depth', weight: 1 },
];

const RECOMMENDATIONS = {
  logicalStructure: 'Write your argument in standard form (P1, P2, therefore C) and make each inference explicit. Remove points that do not support the conclusion.',
  validity: 'Check for a valid form such as Modus Ponens or Modus Tollens. If no standard form fits, test for a counterexample where the premises are true and the conclusion is false.',
  premiseJustification: 'Give a reason for every premise. Label which premises are empirical claims, definitions, or value judgments, and defend each kind appropriately.',
  evidence: 'Add specific evidence: numbers, studies, examples, or documented cases. Say where each fact comes from and why it applies to this question.',
  rebuttals: 'Answer the strongest opposing point directly. Quote or restate it fairly, then explain why your case still stands or how the objection fails.',
  consistency: 'Check your claims against each other. Remove contradictions, or explain the different senses and conditions so both claims can be true.',
  clarity: 'Use shorter sentences and define key terms. State your conclusion early and signpost each step.',
  responsiveness: 'Directly address the question and the opponent\'s main claim. Avoid changing the subject or repeating your case without answering theirs.',
  burdenManagement: 'Support claims you make and do not ask opponents to disprove them. Challenge unsupported opposing claims by asking for their evidence.',
  philosophicalDepth: 'Explain the underlying principle or assumption, distinguish concepts carefully, and consider what would count as strong evidence or a counterexample.',
};

export function scoreDebateLocal({ text, topic = '', opponentText = '' }) {
  const clean = String(text || '').trim();
  const local = analyzeArgumentLocal(clean);
  const words = clean.split(/\s+/).filter(Boolean);
  const sentences = splitSentences(clean);
  const avgLen = sentences.length ? words.length / sentences.length : words.length;
  const lower = clean.toLowerCase();
  const oppWords = new Set(String(opponentText || '').toLowerCase().match(/[a-z]{4,}/g) || []);
  const myWords = new Set(lower.match(/[a-z]{4,}/g) || []);
  let overlap = 0;
  for (const w of myWords) if (oppWords.has(w)) overlap++;
  const overlapRatio = oppWords.size ? overlap / Math.min(oppWords.size, 18) : 0;
  const hasCounter = /\b(?:however|but|even if|that said|on the contrary|I grant|although|while it is true|the objection|in response|you claim|your argument)\b/i.test(clean);
  const hasDepth = (clean.match(/\b(?:assume|assumption|concept|distinction|nature|epistemic|ontolog|necessary|possible|normative|empirical|principle|criterion|definition|justif|warrant|presuppos|framework|epistemology|metaphysic)\b/gi) || []).length;
  const formal = local.formal;
  const fall = local.fallacies;
  const formalFall = fall.filter((f) => f.category === 'Formal').length;
  const numFacts = (clean.match(/\b\d+(?:\.\d+)?\s*(?:%|percent)?|\b(?:study|studies|data|survey|report|record|according to|research|statistics|experiment|trial|witness|evidence)\b/gi) || []).length;
  const premCount = local.structure.premises.length;
  const supported = premCount - local.unsupportedAssertions.length;
  const hasConclusion = Boolean(local.structure.conclusion);
  const filler = (clean.match(/\b(?:um+|uh+|like,|you know|basically|literally|obviously|everyone knows)\b/gi) || []).length;
  const rebuttalFall = fall.filter((f) => f.category === 'Relevance').length;

  const cats = {
    logicalStructure: clamp(42 + (premCount >= 2 ? 20 : premCount === 1 ? 10 : 0) + (hasConclusion ? 8 : 0) + (formal?.valid ? 18 : formal ? -18 : 0) + Math.min(10, words.length / 25) - formalFall * 5),
    validity: clamp(formal ? (formal.valid ? 88 : 24) : (premCount >= 2 ? 62 : 42), 5, 96),
    premiseJustification: clamp(38 + supported * 13 - local.unsupportedAssertions.length * 11 + (hasConclusion ? 4 : 0)),
    evidence: clamp(30 + Math.min(45, numFacts * 11) + supported * 5 - local.unsupportedAssertions.length * 4),
    rebuttals: clamp(opponentText ? 36 + (hasCounter ? 24 : 0) + Math.min(28, overlapRatio * 38) + Math.min(8, words.length / 30) : 58 + (hasCounter ? 10 : 0), 10, 95),
    consistency: clamp(84 - local.contradictions.length * 22 - fall.filter((f) => ['circular-reasoning', 'straw-man', 'false-dilemma'].includes(f.id)).length * 7),
    clarity: clamp(84 - Math.max(0, avgLen - 24) * 2.2 - Math.max(0, 9 - avgLen) * 1.5 - filler * 5 + (words.length >= 35 && words.length <= 260 ? 6 : 0)),
    responsiveness: clamp(opponentText ? 38 + (hasCounter ? 18 : 0) + Math.min(34, overlapRatio * 48) : (hasConclusion ? 66 : 45) + (topic && lower.includes(topic.toLowerCase().split(/\s+/)[0].toLowerCase()) ? 8 : 0), 10, 95),
    burdenManagement: clamp(82 - local.burdenViolations.length * 24 - fall.filter((f) => ['appeal-to-ignorance', 'no-limits'].includes(f.id)).length * 16 + (numFacts > 0 ? 8 : 0) - local.unsupportedAssertions.length * 3),
    philosophicalDepth: clamp(38 + Math.min(32, hasDepth * 7) + Math.min(14, local.hiddenAssumptions.length * 3) + (premCount >= 2 ? 6 : 0) + (words.length > 70 ? 4 : 0)),
  };
  const reasons = {
    logicalStructure: formal ? `Detected form: ${formal.form}. ${premCount} premise(s) and ${hasConclusion ? 'a stated conclusion' : 'no clear conclusion'}.` : `${premCount} premise(s) identified. No standard formal pattern detected automatically.`,
    validity: formal ? formal.explanation : (premCount >= 2 ? 'Not automatically verifiable. Reconstruct the argument and test for a counterexample.' : 'Too little inferential structure to establish validity.'),
    premiseJustification: `${supported} of ${premCount} premise(s) cite support; ${local.unsupportedAssertions.length} appear unsupported.`,
    evidence: `${numFacts} evidence marker(s) or factual citations detected. Specific, verifiable sources score higher.`,
    rebuttals: opponentText ? (hasCounter ? 'Counter-argument language is present and responds to the opponent.' : 'Opponent text is available, but few direct counter-argument markers were detected.') : 'No opponent text supplied. Score reflects internal counter-argument language.',
    consistency: local.contradictions.length ? `${local.contradictions.length} possible contradiction(s) detected.` : 'No direct contradiction detected by pattern rules.',
    clarity: `Average sentence length: ${avgLen.toFixed(1)} words across ${words.length} words.`,
    responsiveness: opponentText ? `Approximate keyword overlap with opponent text: ${Math.round(overlapRatio * 100)}%.` : 'No opponent text supplied; scored on directness of conclusion.',
    burdenManagement: local.burdenViolations.length ? `${local.burdenViolations.length} burden violation(s) detected.` : 'No explicit burden shifting detected.',
    philosophicalDepth: `${hasDepth} depth marker(s) and ${local.hiddenAssumptions.length} hidden assumption(s) identified.`,
  };
  const categories = SCORE_CATEGORIES.map((c) => ({ key: c.key, label: c.label, score: cats[c.key], reason: reasons[c.key] }));
  let weighted = 0, totalW = 0;
  for (const c of SCORE_CATEGORIES) { weighted += cats[c.key] * c.weight; totalW += c.weight; }
  const overall = clamp(weighted / totalW, 5, 96);
  const sorted = [...categories].sort((a, b) => b.score - a.score);
  const strengths = sorted.filter((c) => c.score >= 62).slice(0, 3).map((c) => ({ category: c.label, score: c.score, note: c.reason }));
  const weaknesses = [...sorted].reverse().filter((c) => c.score < 68).slice(0, 4).map((c) => ({ category: c.label, score: c.score, note: c.reason }));
  const recommendations = [...sorted].reverse().slice(0, 4).map((c) => ({ category: c.label, tip: RECOMMENDATIONS[c.key] }));
  const grade = overall >= 88 ? 'A' : overall >= 78 ? 'B' : overall >= 66 ? 'C' : overall >= 52 ? 'D' : 'F';
  return {
    engine: 'local', overall, grade,
    verdict: overall >= 78 ? 'Strong debate performance. Sharpen the weaker categories to reach the top band.' : overall >= 62 ? 'Solid foundation with clear room to grow. Fix the lowest categories first.' : 'This needs structural work. Start with a clear conclusion, supported premises, and direct responses.',
    topic, categories, strengths: strengths.length ? strengths : [{ category: sorted[0].label, score: sorted[0].score, note: sorted[0].reason }],
    weaknesses: weaknesses.length ? weaknesses : [{ category: sorted[sorted.length - 1].label, score: sorted[sorted.length - 1].score, note: sorted[sorted.length - 1].reason }],
    recommendations, summary: `Weighted overall score: ${overall}/100 (${grade}).`,
  };
}

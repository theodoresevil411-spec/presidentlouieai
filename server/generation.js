import { analyzeArgumentLocal, splitSentences } from './analysis.js';

export const RESPONSE_MODES = [
  { id: 'concise', label: 'Concise Rebuttal', blurb: 'Short, direct, and hard to dodge.' },
  { id: 'formal', label: 'Formal Logical Rebuttal', blurb: 'Names the form or formal error and states what must change.' },
  { id: 'philosophical', label: 'Philosophical Rebuttal', blurb: 'Exposes hidden assumptions and conceptual problems.' },
  { id: 'premise-by-premise', label: 'Premise-by-Premise Dismantling', blurb: 'Tests every premise and the inference in order.' },
  { id: 'counterargument', label: 'Counterargument', blurb: 'Builds a direct case against the conclusion.' },
  { id: 'counterexample', label: 'Counterexample', blurb: 'Constructs a case where premises hold but the conclusion fails.' },
  { id: 'burden-challenge', label: 'Burden Challenge', blurb: 'Returns the burden of proof to the claimant.' },
  { id: 'cross-examination', label: 'Cross-Examination Questions', blurb: 'Sharp questions that expose weak links.' },
  { id: 'steelman', label: 'Steelman', blurb: 'Rebuilds the argument in its strongest fair form.' },
  { id: 'rebunk', label: 'Rebunk', blurb: 'Concede what is fair, then rebuild your case after a rebuttal.' },
];

const clip = (s, n = 110) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const tight = (s, maxWords = 26) => {
  const words = String(s || '').replace(/\s+/g, ' ').trim().split(' ');
  return words.length > maxWords ? `${words.slice(0, maxWords).join(' ')}…` : words.join(' ');
};
const num = (i) => (i === 0 ? 'one' : i === 1 ? 'two' : i === 2 ? 'three' : i === 3 ? 'four' : i === 4 ? 'five' : i === 5 ? 'six' : 'several');

export function generateLocal({ text, mode = 'concise', speedBlitz = false, blitz = false }) {
  const blitzMode = Boolean(speedBlitz || blitz);
  const local = analyzeArgumentLocal(text);
  const claim = local.structure.conclusion || 'your conclusion';
  const premises = local.structure.premises;
  const fall = local.fallacies[0];
  const weakest = local.unsupportedAssertions[0];
  const hidden = local.hiddenAssumptions[0];
  const validForm = local.formal?.valid;
  const formName = local.formal?.form;
  const sections = [];
  const add = (title, content) => sections.push({ title, content: String(content).trim() });

  if (mode === 'concise') {
    add('Concise Rebuttal', validForm
      ? `Your conclusion ("${clip(claim, 90)}") follows only if your premises are true. ${weakest ? `Premise ${weakest.premise} is unsupported. ` : 'Each premise still needs verification. '}Until then, the argument is at best valid, not sound.`
      : `Your conclusion ("${clip(claim, 90)}") does not follow from what you have given. ${fall ? `The argument leans on ${fall.name.toLowerCase()}. ` : (weakest ? `Premise ${weakest.premise} is unsupported. ` : 'The link between premises and conclusion is unproven. ')}Support the missing step or withdraw the conclusion.`);
  } else if (mode === 'formal') {
    if (validForm) {
      add('Formal diagnosis', `Form: ${formName} (valid).\nThe conclusion follows from the premises, so attack the premises rather than the inference.`);
      add('Soundness challenge', `${weakest ? `Premise ${weakest.premise} — "${clip(weakest.text, 100)}" — is asserted without cited evidence.` : 'All premises need verification before soundness is established.'}\nA valid argument with an unsupported premise does not establish its conclusion.`);
    } else if (local.formal) {
      add('Formal diagnosis', `Form: ${formName} (INVALID).\n${local.formal.explanation}`);
      add('Counterexample move', `Construct a case with the same pattern where the premises are true and the conclusion ("${clip(claim, 80)}") is false. One counterexample defeats the form.`);
    } else {
      add('Formal diagnosis', `No standard valid form was detected. Reconstruct it as P1, P2, therefore C.\nCurrent reconstruction: ${premises.map((p) => `${p.id}: ${clip(p.text, 85)}`).join(' ')} ${premises.length ? 'C:' : 'Only claim:'} ${clip(claim, 95)}`);
      add('What must be added', weakest ? `A valid bridge premise connecting ${premises.map((p) => p.id).join(', ') || 'the evidence'} to the conclusion. The weakest link is ${weakest.premise} ("${clip(weakest.text, 85)}").` : `State the inference rule or bridging premise that licenses the move from ${premises.map((p) => p.id).join(', ') || 'the premise'} to C.`);
    }
  } else if (mode === 'philosophical') {
    add('Hidden assumption', hidden ? hidden.assumption : 'The argument assumes the premises are relevant and jointly sufficient for the conclusion.');
    add('Why it is contestable', `The conclusion ("${clip(claim, 90)}") depends on a substantive picture of what counts as evidence, cause, or value. ${hidden ? hidden.challenge : 'State the criterion used to judge the claim.'}`);
    add('Epistemic standard', `Confidence in "${clip(claim, 70)}" should match the strength of the evidence, not the confidence of the speaker. What would count as disconfirming evidence?`);
  } else if (mode === 'premise-by-premise') {
    if (premises.length === 0) add('No premises found', `The text asserts "${clip(claim, 110)}" without giving reasons. Ask: "What is your evidence for this claim?"`);
    premises.slice(0, 6).forEach((p) => {
      add(`${p.id}: ${p.supported ? 'Challenge the support' : 'Unsupported'}`, `Claim: "${clip(p.text, 140)}"\n${p.supported ? `Support cited: ${p.supportNote} Test its accuracy, relevance, and sufficiency.` : 'No evidence or source is cited. Ask what evidence supports this premise.'}`);
    });
    add('Conclusion check', validForm ? `The form (${formName}) is valid. The conclusion ("${clip(claim, 110)}") stands or falls with the premises.` : `Even if every premise were granted, "${clip(claim, 110)}" does not follow by a standard valid form. ${fall ? `Watch for ${fall.name}.` : 'Supply the missing inference.'}`);
  } else if (mode === 'counterargument') {
    add('Direct counterargument', `The conclusion "${clip(claim, 100)}" is not established by the reasons offered. ${fall ? `${fall.name} weakens the case: ${fall.why}` : (weakest ? `The case depends on ${weakest.premise}, which lacks cited support.` : 'The premises leave an unproven gap before the conclusion.')}`);
    add('Positive case', `A better-supported position is to withhold endorsement of "${clip(claim, 75)}" until ${weakest ? `${weakest.premise} is evidenced` : 'the missing inference and evidence are supplied'}. The evidence currently on the table is compatible with the conclusion being false.`);
    add('Clincher', hidden ? `At minimum, answer this assumption: ${hidden.challenge}` : 'Answer the strongest version of this objection before repeating the conclusion.');
  } else if (mode === 'counterexample') {
    const universal = /\b(?:all|every|always|never|none|no one|everyone)\b/i.test(text) || local.formal?.form === 'Affirming the Consequent' || local.formal?.form === 'Denying the Antecedent';
    if (local.formal && !local.formal.valid) {
      add('Counterexample', `Pattern: ${local.formal.conditional.sentence}; ${local.formal.second}; therefore "${clip(claim, 70)}".\nKeep that pattern and substitute a case where the same form gives true premises and a false conclusion. ${local.formal.explanation}`);
    } else if (universal) {
      add('Counterexample target', `The argument makes a sweeping or conditional claim. One case is enough to defeat it.`);
      add('Build it', `Imagine a specific case where "${clip(premises[0]?.text || 'the main premise', 95)}" holds, yet "${clip(claim, 95)}" fails. Describe who, what, and why. If that case is genuinely possible, the conclusion does not follow.`);
    } else {
      add('Counterexample schema', `Suppose the strongest premise (${premises[0] ? `${premises[0].id}: "${clip(premises[0].text, 90)}"` : 'your evidence'}) is true, while "${clip(claim, 90)}" is false. Explain the mechanism that makes this combination possible.`);
      add('Make it concrete', `Pick a real or clearly described scenario. Show that every premise still holds and the conclusion fails. Then ask your opponent why their inference rules out that scenario.`);
    }
  } else if (mode === 'burden-challenge') {
    add('Burden challenge', `You are claiming that "${clip(claim, 100)}." You carry the burden of proof for that claim.`);
    add('What is missing', weakest ? `${weakest.premise} ("${clip(weakest.text, 100)}") is asserted without evidence. ${premises.length <= 1 ? 'No independent supporting premise is given.' : ''}` : 'The inference from your premises to the conclusion is not established. Cite the rule or evidence that licenses it.');
    add('Invite proof', `Present the evidence for ${weakest ? weakest.premise : 'each premise'} and explain why it supports your conclusion. Until then, the rational position is to withhold belief.`);
  } else if (mode === 'cross-examination') {
    const qs = [];
    premises.slice(0, 4).forEach((p) => qs.push(p.supported ? `You cite support for ${p.id} ("${clip(p.text, 65)}"). What is the source, and does it measure what you claim?` : `What specific evidence supports ${p.id}: "${clip(p.text, 70)}"?`));
    if (local.ambiguities[0]) qs.push(`You use "${local.ambiguities[0].term}" — ${local.ambiguities[0].question}`);
    if (hidden) qs.push(hidden.challenge);
    if (fall) qs.push(`You rely on ${fall.name.toLowerCase()} ("${clip(fall.evidence, 70)}"). How does that answer the actual argument?`);
    qs.push(validForm ? `You concede the form is valid. What evidence makes ${premises.map((p) => p.id).join(' and ') || 'the premises'} true?` : `Even if I grant every premise, how exactly does "${clip(claim, 70)}" follow? Which inference rule or bridging premise are you using?`);
    qs.push(`What evidence would change your mind about "${clip(claim, 70)}"?`);
    add('Cross-examination questions', qs.slice(0, 6).map((q, i) => `${i + 1}. ${q}`).join('\n'));
  } else if (mode === 'steelman') {
    const steelPremises = premises.length ? premises.map((p, i) => `${p.id}: ${clip(p.text, 110)}`) : ['P1: [State the strongest general principle that supports the claim]'];
    add('Steelman', `Strongest fair version:\n${steelPremises.join('\n')}\nC: ${clip(claim, 120)}`);
    add('Charitable bridge', `Add the most reasonable missing premise: ${hidden ? hidden.assumption.replace(/\.$/, '') : 'the cases are relevantly similar and the evidence is representative'}.`);
    add('What the steelman still needs', `${weakest ? `${weakest.premise} needs direct evidence.` : 'Each premise must be verified.'} ${validForm ? 'The form is valid, so soundness is the real battlefield.' : 'Make the inference explicit and check for counterexamples.'}`);
  } else if (mode === 'rebunk') {
    add('Grant what is fair', `Grant the strongest point in the rebuttal: it shows that part of the original case ("${clip(claim, 80)}") needs a firmer foundation. Conceding a weak sub-claim increases credibility.`);
    add('Rebuild the core', `Restate the central claim at its most defensible level, supported by ${premises[0] ? `${premises[0].id} ("${clip(premises[0].text, 85)}")` : 'your strongest evidence'}. ${weakest ? `Replace ${weakest.premise} with verifiable evidence` : 'Add a second independent line of evidence'}.`);
    add('Close the loop', `Explain why the rebuttal attacks a secondary point rather than the core conclusion ("${clip(claim, 80)}"). End with the exact evidence or test that would settle the dispute.`);
  } else {
    add('Rebuttal', `The conclusion "${clip(claim, 90)}" is not adequately supported. ${fall ? fall.why : 'Identify the missing evidence and state what would establish the claim.'}`);
  }

  let finalSections = sections;
  if (blitzMode) {
    const limit = mode === 'cross-examination' ? 3 : 1;
    finalSections = sections.slice(0, limit).map((s) => ({
      title: s.title,
      content: mode === 'cross-examination'
        ? s.content.split('\n').slice(0, 3).map((l) => tight(l.replace(/^\d+\.\s*/, ''), 22)).map((l, i) => `${i + 1}. ${l}`).join('\n')
        : tight(s.content.split('\n').map((l) => l.replace(/^(?:P\d|C):\s*/, '')).join(' '), 28),
    }));
    finalSections.unshift({ title: 'SPEED BLITZ', content: blitzLine(local, mode) });
  }
  return {
    engine: 'local', mode, speedBlitz: blitzMode, title: `${RESPONSE_MODES.find((m) => m.id === mode)?.label || 'Rebuttal'}${blitzMode ? ' — Blitz' : ''}`,
    sections: finalSections, analysis: { claim, formal: local.formal ? local.formal.form : null, valid: validForm, fallacy: fall?.name || null, strength: local.strength.score },
  };
}

function blitzLine(local, mode) {
  const claim = clip(local.structure.conclusion || 'your claim', 62);
  const weak = local.unsupportedAssertions[0];
  const fall = local.fallacies[0];
  if (mode === 'burden-challenge') return `You claim "${claim}" — show your evidence first.`;
  if (local.formal && !local.formal.valid) return `"${claim}" does not follow: ${local.formal.form}.`;
  if (fall) return `"${claim}" leans on ${fall.name}; fix that before repeating it.`;
  if (weak) return `"${claim}" depends on unsupported ${weak.premise}; evidence, not assertion, settles it.`;
  return `"${claim}" needs a valid inference and verified premises.`;
}

export const PRACTICE_OPPONENTS = [
  { id: 'logician', name: 'The Logician', title: 'Architect of Valid Form', tagline: 'Structure is everything.', description: 'Tests your inferences, names forms, and punishes gaps between premises and conclusion.', color: '#4d8dff', icon: '∴', strengths: 'Validity, formal patterns, precision' },
  { id: 'skeptic', name: 'The Skeptic', title: 'Guardian of Doubt', tagline: 'What is your evidence?', description: 'Questions every premise and asks whether your certainty is truly justified.', color: '#f2c14e', icon: '?', strengths: 'Epistemology, burden of proof, counterexamples' },
  { id: 'philosopher', name: 'The Philosopher', title: 'Explorer of Assumptions', tagline: 'What does that really mean?', description: 'Digs under your claims for hidden assumptions and conceptual distinctions.', color: '#a78bfa', icon: 'Φ', strengths: 'Hidden premises, definitions, conceptual depth' },
  { id: 'aggressor', name: 'The Aggressor', title: 'Relentless Cross-Examiner', tagline: 'Pressure makes diamonds.', description: 'Pushes hard on your weakest claim and dares you to hold your ground. Firm, never abusive.', color: '#ff4d5a', icon: '!', strengths: 'Pressure, direct rebuttals, stamina' },
  { id: 'empiricist', name: 'The Empiricist', title: 'Demander of Data', tagline: 'Show me the measurements.', description: 'Wants numbers, studies, and observable evidence. Rejects armchair speculation.', color: '#42d392', icon: '⚗', strengths: 'Evidence, causal inference, statistics' },
  { id: 'metaphysician', name: 'The Metaphysician', title: 'Keeper of First Principles', tagline: 'What must be true for that to exist?', description: 'Asks about identity, categories, necessity, and the deep picture behind your claim.', color: '#46d9e8', icon: '∞', strengths: 'Ontology, modality, conceptual foundations' },
  { id: 'powerscaler', name: 'The Powerscaler', title: 'Master of Feats and Tiers', tagline: 'Feats. Context. Tiers.', description: 'Argues with feats, scaling chains, and matchup logic. Punishes no-limits claims and outliers.', color: '#f472b6', icon: '★', strengths: 'Powerscaling, evidence hierarchy, matchup analysis' },
  { id: 'devils-advocate', name: "The Devil's Advocate", title: 'Champion of the Other Side', tagline: 'Someone must argue the opposite.', description: 'Takes the opposing side of any topic and finds the strongest case against your position.', color: '#fb923c', icon: '⇄', strengths: 'Steelmanning, alternative explanations, testing beliefs' },
];

export const OPPONENT_BY_ID = Object.fromEntries(PRACTICE_OPPONENTS.map((o) => [o.id, o]));

export function opponentSide(userSide) {
  return String(userSide).toLowerCase() === 'against' ? 'For' : 'Against';
}

export function localOpening(op, topic, userSide, difficulty = 'beginner') {
  const side = opponentSide(userSide);
  const t = clip(topic || 'the motion', 90);
  const openers = {
    logician: `I take the ${side} side on "${t}". Before we trade opinions, let us fix the structure: my case rests on a clear conclusion and premises that can be tested one by one. Give me your first premise, and I will show whether it entails your conclusion.`,
    skeptic: `I take the ${side} side on "${t}". You may believe your position is obvious, but obviousness is not evidence. State your strongest claim, and I will ask what justifies it — and what would count against it.`,
    philosopher: `I take the ${side} side on "${t}". Behind every argument sits a picture of what is real, what is fair, or what counts as evidence. Tell me your position, and let us examine the assumptions you have not yet noticed.`,
    aggressor: `I take the ${side} side on "${t}", and I am not here to trade pleasantries. Give me your best argument — not your safest talking point. I will hit the weakest premise first and keep going until only what is true remains standing.`,
    empiricist: `I take the ${side} side on "${t}". Feelings and intuitions are cheap; observations are expensive. Bring your claim, and be ready to show the data, the mechanism, or the experiment that would distinguish your view from its rivals.`,
    metaphysician: `I take the ${side} side on "${t}". Before we count votes, ask what kind of thing is at stake and what must exist for either answer to be true. Present your case, and I will ask what makes it necessary rather than merely comfortable.`,
    powerscaler: `I take the ${side} side on "${t}". No vague vibes — give me feats, context, and a consistent standard. State your strongest claim, and I will test whether it scales beyond outliers and no-limits assumptions.`,
    'devils-advocate': `I take the ${side} side on "${t}" — not to be difficult, but to make your case earn its keep. Make your strongest argument, and I will find the best opposing case and press it hard. If your view survives, it will be stronger for it.`,
  };
  let content = openers[op.id] || openers.logician;
  if (difficulty === 'beginner') content += ' Take your time: I will give clear hints when a step is missing.';
  if (difficulty === 'advanced') content += ' No hints this time. Every premise you leave unstated is a door I will walk through.';
  return content;
}

export function localOpponentReply(op, userText, { topic = '', round = 1, difficulty = 'beginner' } = {}) {
  const a = analyzeArgumentLocal(userText);
  const claim = clip(a.structure.conclusion || userText, 92);
  const weak = a.unsupportedAssertions[0];
  const fall = a.fallacies[0];
  const hidden = a.hiddenAssumptions[0];
  const premise = a.structure.premises[0];
  const validForm = a.formal?.valid;
  const premiseBits = weak ? `${weak.premise} ("${clip(weak.text, 75)}") is doing a lot of work without evidence` : (fall ? `${fall.name.toLowerCase()} is carrying your case` : (validForm ? `your ${a.formal.form} is valid, so the real question is whether ${premise ? premise.id : 'your premise'} is true` : 'the step from your reasons to your conclusion is not shown'));
  const questions = [
    hidden ? hidden.challenge : 'What would count as decisive evidence for your claim?',
    weak ? `What evidence supports ${weak.premise}?` : `Why should we accept that "${clip(premise?.text || claim, 68)}" is true?`,
    a.ambiguities[0] ? a.ambiguities[0].question : `Which standard are you using to judge "${clip(claim, 62)}"?`,
  ];
  const q = questions[(round - 1) % questions.length];
  const wrappers = {
    logician: `Let us be exact. You conclude that "${claim}", but ${premiseBits}. ${validForm ? 'A valid form transmits truth; it does not create it.' : 'Name the inference rule that licenses your step.'} Answer this: ${q}`,
    skeptic: `You assert "${claim}" with more confidence than your evidence allows. ${weak ? `${weak.premise} is unsupported: "${clip(weak.text, 72)}".` : (fall ? `That move has a name: ${fall.name}. ${fall.why}` : 'I still do not see a justified premise.')} Before going further: ${q}`,
    philosopher: `Notice what your argument assumes. "${claim}" only works if ${hidden ? hidden.assumption.replace(/\.$/, '').toLowerCase() : 'your premises are relevantly connected to the conclusion'}. ${fall ? `Otherwise, ${fall.name.toLowerCase()} does the work.` : 'That assumption is not self-evident.'} So tell me: ${q}`,
    aggressor: `That will not survive contact with a real objection. You claim "${claim}", yet ${premiseBits}. ${fall ? `That is ${fall.name}, plainly.` : 'Bold assertion is not an argument.'} Now answer without dodging: ${q}`,
    empiricist: `Where is the data? "${claim}" is a conclusion in search of measurements. ${weak ? `${weak.premise} — "${clip(weak.text, 72)}" — has no cited evidence.` : (fall ? `${fall.name} is not an observation.` : 'Show me the observation that separates your claim from the alternatives.')} ${q}`,
    metaphysician: `Let us go one level deeper. "${claim}" presupposes ${hidden ? hidden.assumption.replace(/\.$/, '').toLowerCase() : 'a particular account of what is real and relevant'}. Is that account necessary, contingent, or simply assumed? ${fall ? `Until it is defended, ${fall.name.toLowerCase()} threatens the inference.` : ''} ${q}`,
    powerscaler: `That is a no-context claim. "${claim}" needs feats, not vibes. ${weak ? `${weak.premise} is unsupported, and unsupported premises do not scale.` : (fall ? `${fall.name} is an outlier argument.` : 'Show the consistent evidence and the rule connecting it to your conclusion.')} ${q}`,
    'devils-advocate': `I will give your case its best hearing, and it still has a gap. Even granting "${clip(premise?.text || 'your main reason', 72)}", ${premiseBits}. If we switch the perspective, the opposite conclusion looks at least as plausible. ${q}`,
  };
  let content = wrappers[op.id] || wrappers.logician;
  if (difficulty === 'advanced') content += ` Second: ${questions[(round + 1) % questions.length]}`;
  return { content, engine: 'local' };
}

export function liveAnalyzeLocal(text) {
  const a = analyzeArgumentLocal(text);
  const gen = generateLocal({ text, mode: 'concise', speedBlitz: true });
  const exam = generateLocal({ text, mode: 'cross-examination', speedBlitz: true });
  return {
    engine: 'local',
    conclusion: a.structure.conclusion,
    premises: a.structure.premises.map((p) => ({ id: p.id, text: p.text, supported: p.supported })),
    fallacies: a.fallacies.slice(0, 3).map((f) => ({ name: f.name, category: f.category, evidence: f.evidence, why: f.why })),
    hiddenAssumption: a.hiddenAssumptions[0] || null,
    validity: a.validity,
    rebuttal: gen.sections.map((s) => s.content).join(' '),
    questions: (exam.sections[0]?.content || '').split('\n').filter(Boolean).slice(0, 3).map((l) => l.replace(/^\d+\.\s*/, '')),
    strength: a.strength,
  };
}

export function summarizeTranscript(text, max = 220) {
  return splitSentences(text).slice(0, 3).join(' ').slice(0, max);
}

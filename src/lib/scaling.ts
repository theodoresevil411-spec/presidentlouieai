// Scaling Lab helpers: unit conversion, feat calculators, tier ladder, glossary, verdict builder.
// All calculators are client-side and show their assumptions.

export const C_LIGHT = 299792458; // m/s, exact
export const MACH_AIR_20C = 343; // m/s, approximate at 20 °C
export const TNT_J_PER_G = 4184;
export const TNT_J_PER_TON = 4.184e9;
export const NL = String.fromCharCode(10);

export const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '+': '' };

export function toNumber(value: string | number): number {
  if (typeof value === 'number') return value;
  const cleaned = String(value || '').replace(/,/g, '').replace(/×/g, 'x').trim();
  const m = cleaned.match(/^(-?\d*\.?\d+)\s*x\s*10\s*\^?\s*(-?\d+)$/i);
  if (m) return Number(m[1]) * Math.pow(10, Number(m[2]));
  return Number(cleaned);
}

export function fmtNum(n: number, sig = 3): string {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e6 || abs < 1e-3) return fmtSci(n, sig);
  return Number(n.toPrecision(sig)).toLocaleString('en-US', { maximumFractionDigits: 4 });
}

export function fmtSci(n: number, sig = 3): string {
  if (!Number.isFinite(n)) return '—';
  if (n === 0) return '0';
  const exp = Math.floor(Math.log10(Math.abs(n)));
  let mant = n / Math.pow(10, exp);
  let e = exp;
  // rounding can push 9.999 to 10.00
  if (Math.abs(Number(mant.toPrecision(sig))) >= 10) { mant /= 10; e += 1; }
  const expStr = String(e).split('').map((c) => SUP[c] || c).join('');
  return `${Number(mant.toPrecision(sig))} × 10${expStr}`;
}

export function fmtJoules(j: number): string {
  return Number.isFinite(j) ? `${fmtSci(j)} J` : '—';
}

const TNT_UNITS: [string, number][] = [['t', 1], ['kt', 1e3], ['Mt', 1e6], ['Gt', 1e9], ['Tt', 1e12], ['Pt', 1e15], ['Et', 1e18], ['Zt', 1e21], ['Yt', 1e24], ['Rt', 1e27], ['Qt', 1e30]];

export function formatTNT(joules: number): string {
  if (!Number.isFinite(joules) || joules <= 0) return '0 g TNT';
  const tons = joules / TNT_J_PER_TON;
  if (tons < 1e-3) return `${fmtNum(joules / TNT_J_PER_G)} g TNT`;
  if (tons < 1) return `${fmtNum(tons * 1e3)} kg TNT`;
  let best = TNT_UNITS[0];
  for (const u of TNT_UNITS) if (tons >= u[1]) best = u;
  const v = tons / best[1];
  return `${v >= 1000 ? fmtSci(v) : fmtNum(v)} ${best[0]} TNT`;
}

export interface EnergyBand {
  id: string; label: string; min: number; max: number; range: string; example: string; tone: string;
}

// Approximate teaching bands, not official tiers. Fan communities use different labels and cutoffs.
export const ENERGY_BANDS: EnergyBand[] = [
  { id: 'everyday', label: 'Everyday motion', min: 0, max: 1e2, range: '< 10² J', example: 'Lifting an apple 1 m (≈ 1 J). A slow step.', tone: '#8fa3c4' },
  { id: 'athlete', label: 'Human & athlete', min: 1e2, max: 1e4, range: '10² – 10⁴ J', example: 'A punch or a sprint: 70 kg at 10 m/s ≈ 3,500 J.', tone: '#42d392' },
  { id: 'wall', label: 'Wall & street', min: 1e4, max: 1e7, range: '10⁴ – 10⁷ J', example: 'Car at 50 km/h ≈ 1.5 × 10⁵ J. 1 kg TNT = 4.184 × 10⁶ J.', tone: '#46d9e8' },
  { id: 'building', label: 'Building', min: 1e7, max: 1e9, range: '10⁷ – 10⁹ J', example: 'Tens to hundreds of kg of TNT; a small building or large tree.', tone: '#4d8dff' },
  { id: 'block', label: 'City block & town', min: 1e9, max: 1e12, range: '10⁹ – 10¹² J', example: '1 ton TNT = 4.184 × 10⁹ J. Lightning ≈ 10⁹ – 10¹⁰ J.', tone: '#6c8cff' },
  { id: 'city', label: 'City', min: 1e12, max: 1e15, range: '10¹² – 10¹⁵ J', example: '1 kt TNT = 4.184 × 10¹² J. Hiroshima (15 kt) ≈ 6.3 × 10¹³ J.', tone: '#a78bfa' },
  { id: 'mountain', label: 'Mountain & island', min: 1e15, max: 1e19, range: '10¹⁵ – 10¹⁹ J', example: '1 Mt TNT = 4.184 × 10¹⁵ J. 1 Gt TNT = 4.184 × 10¹⁸ J.', tone: '#c084fc' },
  { id: 'region', label: 'Country & continent', min: 1e19, max: 1e24, range: '10¹⁹ – 10²⁴ J', example: 'Continent-scale destruction; estimates vary widely with method.', tone: '#f472b6' },
  { id: 'moon', label: 'Moon & dwarf planet', min: 1e24, max: 1e30, range: '10²⁴ – 10³⁰ J', example: 'Chicxulub impact ≈ 10²³ – 10²⁴ J. Moon’s binding energy ≈ 1.2 × 10²⁹ J.', tone: '#fb7185' },
  { id: 'planet', label: 'Planet', min: 1e30, max: 1e36, range: '10³⁰ – 10³⁶ J', example: 'Earth’s gravitational binding energy ≈ 2.2 × 10³² J.', tone: '#f2c14e' },
  { id: 'star', label: 'Star', min: 1e36, max: 1e42, range: '10³⁶ – 10⁴² J', example: 'The Sun’s gravitational binding energy ≈ 2.3 × 10⁴¹ J.', tone: '#fbbf24' },
  { id: 'system', label: 'Star system & supernova', min: 1e42, max: 1e50, range: '10⁴² – 10⁵⁰ J', example: 'Typical supernova ≈ 10⁴⁴ J (estimates vary).', tone: '#fb923c' },
  { id: 'galaxy', label: 'Galaxy', min: 1e50, max: 1e60, range: '10⁵⁰ – 10⁶⁰ J', example: 'Galaxy-scale binding energy, order 10⁵³ J (rough estimate).', tone: '#f87171' },
  { id: 'universe', label: 'Universe & beyond', min: 1e60, max: Infinity, range: '≥ 10⁶⁰ J', example: 'Mass-energy of the observable universe ≈ 4 × 10⁶⁹ J. Beyond this, energy scaling breaks down.', tone: '#ff4d5a' },
];

export function bandFor(joules: number): EnergyBand {
  if (!Number.isFinite(joules) || joules <= 0) return ENERGY_BANDS[0];
  return ENERGY_BANDS.find((b) => joules >= b.min && joules < b.max) || ENERGY_BANDS[ENERGY_BANDS.length - 1];
}

// ---------- Kinetic energy ----------
export interface KeResult {
  valid: boolean; ke: number; classical: number; gamma: number; beta: number;
  wasRelativistic: boolean; warning: string;
}

export function kineticEnergy(massKg: number, speedMs: number): KeResult {
  const empty: KeResult = { valid: false, ke: 0, classical: 0, gamma: 1, beta: 0, wasRelativistic: false, warning: 'Enter a positive mass and speed.' };
  if (!Number.isFinite(massKg) || !Number.isFinite(speedMs) || massKg <= 0 || speedMs <= 0) return empty;
  const beta = speedMs / C_LIGHT;
  const classical = 0.5 * massKg * speedMs * speedMs;
  if (beta >= 1) {
    return { valid: false, ke: 0, classical, gamma: Infinity, beta, wasRelativistic: false, warning: 'At or above light speed, relativistic kinetic energy is undefined for a massive object. A slower-than-light speed feat is needed for a KE calculation.' };
  }
  let gamma = 1 / Math.sqrt(1 - beta * beta);
  let ke: number;
  if (beta < 1e-3) { gamma = 1 + 0.5 * beta * beta; ke = classical * (1 + 0.75 * beta * beta); }
  else ke = (gamma - 1) * massKg * C_LIGHT * C_LIGHT;
  const wasRelativistic = beta >= 0.1;
  const warning = beta >= 0.1 && beta < 1
    ? 'Speed is 10% of light or more. The result uses relativistic kinetic energy (γ − 1)mc²; the simple ½mv² answer would be too low.'
    : '';
  return { valid: true, ke, classical, gamma, beta, wasRelativistic, warning };
}

// Mass units -> kg
export const MASS_UNITS: { value: string; label: string; factor: number }[] = [
  { value: 'kg', label: 'kg', factor: 1 },
  { value: 'g', label: 'g', factor: 0.001 },
  { value: 't', label: 'metric tons', factor: 1000 },
  { value: 'lb', label: 'lb', factor: 0.45359237 },
  { value: 'kt', label: 'kilotons (10⁶ kg)', factor: 1e6 },
  { value: 'Mt', label: 'megatons (10⁹ kg)', factor: 1e9 },
];

export const MASS_PRESETS: { label: string; kg: number }[] = [
  { label: 'Human (70 kg)', kg: 70 },
  { label: 'Car (1,500 kg)', kg: 1500 },
  { label: 'Elephant (6,000 kg)', kg: 6000 },
  { label: 'Blue whale (150,000 kg)', kg: 150000 },
  { label: 'Large building (1 × 10⁶ kg)', kg: 1e6 },
  { label: 'Mountain (1 × 10¹² kg)', kg: 1e12 },
  { label: 'Moon (7.342 × 10²² kg)', kg: 7.342e22 },
  { label: 'Earth (5.972 × 10²⁴ kg)', kg: 5.972e24 },
  { label: 'Sun (1.989 × 10³⁰ kg)', kg: 1.989e30 },
];

// Speed units -> m/s
export const SPEED_UNITS: { value: string; label: string; factor: number }[] = [
  { value: 'ms', label: 'm/s', factor: 1 },
  { value: 'kms', label: 'km/s', factor: 1000 },
  { value: 'kmh', label: 'km/h', factor: 1 / 3.6 },
  { value: 'mph', label: 'mph', factor: 0.44704 },
  { value: 'mach', label: 'Mach (air, 20 °C)', factor: MACH_AIR_20C },
  { value: 'c', label: '× light speed (c)', factor: C_LIGHT },
];

export const DIST_UNITS: { value: string; label: string; factor: number }[] = [
  { value: 'm', label: 'meters', factor: 1 },
  { value: 'km', label: 'kilometers', factor: 1000 },
  { value: 'cm', label: 'centimeters', factor: 0.01 },
  { value: 'mi', label: 'miles', factor: 1609.344 },
  { value: 'ft', label: 'feet', factor: 0.3048 },
];

export const TIME_UNITS: { value: string; label: string; factor: number }[] = [
  { value: 's', label: 'seconds', factor: 1 },
  { value: 'ms', label: 'milliseconds', factor: 0.001 },
  { value: 'min', label: 'minutes', factor: 60 },
  { value: 'h', label: 'hours', factor: 3600 },
  { value: 'day', label: 'days', factor: 86400 },
];

export const SPEED_PRESETS: { label: string; ms: number }[] = [
  { label: 'Human sprint (10 m/s)', ms: 10 },
  { label: 'Highway car (30 m/s ≈ 108 km/h)', ms: 30 },
  { label: 'Speed of sound (343 m/s)', ms: 343 },
  { label: 'Bullet, rifle (900 m/s)', ms: 900 },
  { label: 'ISS orbital speed (7,660 m/s)', ms: 7660 },
  { label: 'Earth escape velocity (11,186 m/s)', ms: 11186 },
  { label: '0.01 c (2,998 km/s)', ms: 0.01 * C_LIGHT },
  { label: '0.1 c', ms: 0.1 * C_LIGHT },
  { label: '0.5 c', ms: 0.5 * C_LIGHT },
  { label: '0.9 c', ms: 0.9 * C_LIGHT },
];

export function speedConversions(ms: number) {
  return {
    ms,
    kmh: ms * 3.6,
    kmhMach: ms / MACH_AIR_20C,
    mph: ms * 2.2369362920544,
    cFrac: ms / C_LIGHT,
    cPercent: (ms / C_LIGHT) * 100,
  };
}

export function formatSpeed(ms: number): { ms: string; kmh: string; mach: string; c: string } {
  return {
    ms: `${fmtNum(ms)} m/s`,
    kmh: `${fmtNum(ms * 3.6)} km/h (${fmtNum(ms * 2.2369362920544)} mph)`,
    mach: `Mach ${fmtNum(ms / MACH_AIR_20C)}`,
    c: ms / C_LIGHT >= 0.001 ? `${fmtNum((ms / C_LIGHT) * 100)}% c` : `${fmtSci(ms / C_LIGHT)} c`,
  };
}

// ---------- Pixel scaling ----------
export interface PixelResult {
  valid: boolean; targetM: number; ratio: number; speedMs: number | null; message: string;
}

export function pixelScale(knownM: number, knownPx: number, targetPx: number, distPx?: number, timeS?: number): PixelResult {
  if (!Number.isFinite(knownM) || !Number.isFinite(knownPx) || !Number.isFinite(targetPx) || knownM <= 0 || knownPx <= 0 || targetPx <= 0) {
    return { valid: false, targetM: 0, ratio: 0, speedMs: null, message: 'Enter a positive reference size, reference pixels, and target pixels.' };
  }
  const ratio = knownM / knownPx;
  const targetM = targetPx * ratio;
  let speedMs: number | null = null;
  if (Number.isFinite(distPx as number) && Number.isFinite(timeS as number) && (distPx as number) > 0 && (timeS as number) > 0) {
    speedMs = ((distPx as number) * ratio) / (timeS as number);
  }
  return { valid: true, targetM, ratio, speedMs, message: '' };
}

// ---------- Verdict builder ----------
export const VERDICT_CATEGORIES: { key: string; label: string; hint: string }[] = [
  { key: 'ap', label: 'Attack potency', hint: 'Best damage feat or scaling, with tier anchor.' },
  { key: 'speed', label: 'Speed', hint: 'Travel, combat, reaction — name which one.' },
  { key: 'durability', label: 'Durability', hint: 'What they tanked, survived, or resisted.' },
  { key: 'stamina', label: 'Stamina & range', hint: 'Duration, endurance, reach, and area.' },
  { key: 'hax', label: 'Hax & abilities', hint: 'Activation, range, duration, resistances.' },
  { key: 'skill', label: 'Skill & intelligence', hint: 'Tactics, experience, preparation.' },
];

export const WIN_CONDITIONS = ['Knockout', 'Incapacitation', 'Death', 'Ring-out', 'Surrender / BFR'];

export function emptyVerdictDraft() {
  return {
    fighterA: '', fighterB: '', rules: '',
    rows: Object.fromEntries(VERDICT_CATEGORIES.map((c) => [c.key, { a: '', b: '' }])) as Record<string, { a: string; b: string }>,
    winner: 'A' as 'A' | 'B' | 'Draw' | 'Inconclusive',
    winCondition: 'Knockout',
    confidence: 'Medium' as 'Low' | 'Medium' | 'High',
    reasoning: '',
  };
}

export type VerdictDraft = ReturnType<typeof emptyVerdictDraft>;

export function sampleVerdictDraft(): VerdictDraft {
  return {
    fighterA: 'Kira', fighterB: 'Dax',
    rules: 'Latest canon versions · manga sources only · speed not equalized · open stone arena · 20 m apart · in character · standard gear · win by knockout or incapacitation',
    rows: {
      ap: { a: 'Street-level strikes; enough to hurt Dax if she lands a clean hit.', b: 'City-level blast magic; one clean hit likely ends the fight.' },
      speed: { a: 'High; closes short gaps quickly.', b: 'Low; relies on the shield to buy time.' },
      durability: { a: 'Street-level; one blast is too much.', b: 'Shield blocks city-level attacks while raised; two seconds to cast.' },
      stamina: { a: 'Good stamina; time-slow lasts 3 seconds in a 5 m zone.', b: 'Shield costs mana; can hold it for about a minute.' },
      hax: { a: 'Time-slow (3 s, 5 m zone) — strong opening tool, short duration.', b: 'Shield spell — strong defense but a slow activation.' },
      skill: { a: 'Aggressive, reacts fast, in character opens with a rush.', b: 'Careful caster who wants distance before casting.' },
    },
    winner: 'A', winCondition: 'Knockout', confidence: 'Medium',
    reasoning: 'Speed and time-slow favor Kira, while power and defense favor Dax. Kira’s win path is to close 20 m, activate time-slow, and knock Dax out before the two-second shield completes. Dax’s win path is to finish the shield and land one city-level blast. In character, Kira’s fast opening makes the interruption more likely, but one mistake loses her the match. If the starting distance were 100 m, the verdict flips to Dax.',
  };
}

export function buildVerdictMarkdown(d: VerdictDraft): string {
  const nameA = d.fighterA.trim() || 'Fighter A';
  const nameB = d.fighterB.trim() || 'Fighter B';
  const lines: string[] = [];
  lines.push(`# ${nameA} vs ${nameB} — Matchup Verdict`);
  lines.push('');
  if (d.rules.trim()) { lines.push(`**Rules:** ${d.rules.trim()}`); lines.push(''); }
  lines.push('## Category comparison');
  lines.push(`| Category | ${nameA} | ${nameB} |`);
  lines.push('| --- | --- | --- |');
  for (const c of VERDICT_CATEGORIES) {
    const row = d.rows[c.key] || { a: '', b: '' };
    lines.push(`| ${c.label} | ${(row.a || '—').replace(/\|/g, '/').replace(/\n/g, ' ')} | ${(row.b || '—').replace(/\|/g, '/').replace(/\n/g, ' ')} |`);
  }
  lines.push('');
  lines.push('## Verdict');
  const winnerName = d.winner === 'A' ? nameA : d.winner === 'B' ? nameB : d.winner === 'Draw' ? 'Draw' : 'Inconclusive';
  lines.push(`- **Winner:** ${winnerName}`);
  lines.push(`- **Win condition:** ${d.winCondition}`);
  lines.push(`- **Confidence:** ${d.confidence}`);
  lines.push('');
  lines.push('## Reasoning');
  lines.push(d.reasoning.trim() || 'Add your reasoning: win paths, key interactions, and what would change the verdict.');
  return lines.join(NL);
}

export function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}

function fallbackCopy(text: string): boolean {
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

// ---------- Field guide glossary ----------
export interface GlossaryEntry { term: string; category: string; def: string; }

export const GLOSSARY_CATEGORIES = ['All', 'Feats & evidence', 'Energy & math', 'Speed & stats', 'Abilities & rules'];

export const GLOSSARY: GlossaryEntry[] = [
  { term: 'Power scaling', category: 'Feats & evidence', def: 'Comparing fictional characters by their feats, context, abilities, and agreed rules.' },
  { term: 'Feat', category: 'Feats & evidence', def: 'A capability shown directly in the work, such as surviving a blast or crossing a distance.' },
  { term: 'Statement', category: 'Feats & evidence', def: 'Dialogue, narration, or author comment that describes a capability without showing it. Test speaker, knowledge, consistency, and tone.' },
  { term: 'Canon', category: 'Feats & evidence', def: 'The sources agreed as authoritative for a matchup. State the list before debating.' },
  { term: 'Key', category: 'Feats & evidence', def: 'A named version of a character at a particular point in the story, with its own feats and gear.' },
  { term: 'Composite', category: 'Feats & evidence', def: 'A character that combines feats or abilities from several versions or canons. Fair only when agreed for both sides.' },
  { term: 'Outlier', category: 'Feats & evidence', def: 'A showing that sharply conflicts with the character’s consistent portrayal. Needs a pattern and a reason, not just dislike.' },
  { term: 'Anti-feat', category: 'Feats & evidence', def: 'A low showing, such as being hurt by a weak attack. Check context, then weigh it with other feats.' },
  { term: 'Scaling chain', category: 'Feats & evidence', def: 'Inferring power through links such as A matched B, and B broke a wall. Valid only when each link compares the same ability under fair conditions.' },
  { term: 'Burden of proof', category: 'Feats & evidence', def: 'The duty to give evidence for a claim. It belongs to the person making the claim.' },
  { term: 'No Limits Fallacy', category: 'Feats & evidence', def: 'Claiming a being has no limit because no limit has been shown. “No limit shown” means unknown, not unlimited.' },
  { term: 'Hyperbole', category: 'Feats & evidence', def: 'Exaggerated speech not meant as a literal measurement, such as “I will destroy everything.”' },

  { term: 'Attack potency (AP)', category: 'Energy & math', def: 'The power an attack brings onto a target, even if the damage is focused in a small area.' },
  { term: 'Destructive capacity (DC)', category: 'Energy & math', def: 'The total scale of environmental destruction an attack causes. Different from potency.' },
  { term: 'Area of effect (AoE)', category: 'Energy & math', def: 'The space an attack covers. Large area does not by itself prove high potency against one target.' },
  { term: 'Joule (J)', category: 'Energy & math', def: 'The SI unit of energy. Lifting an apple about 1 m takes roughly 1 J. 1 J = 1 N·m = 1 kg·m²/s².' },
  { term: 'Watt (W)', category: 'Energy & math', def: 'A unit of power: one joule per second. Not the same as energy.' },
  { term: 'TNT equivalent', category: 'Energy & math', def: 'Energy unit defined as 4,184 J per gram. 1 ton TNT = 4.184 × 10⁹ J; 1 kt = 4.184 × 10¹² J; 1 Mt = 4.184 × 10¹⁵ J; 1 Gt = 4.184 × 10¹⁸ J.' },
  { term: 'Kinetic energy', category: 'Energy & math', def: 'Energy of motion: KE = ½mv² at ordinary speeds, with mass in kg and speed in m/s. Double speed → four times energy.' },
  { term: 'Relativistic kinetic energy', category: 'Energy & math', def: 'KE = (γ − 1)mc², where γ = 1/√(1 − v²/c²). Needed near light speed; undefined for FTL massive objects.' },
  { term: 'Calc stacking', category: 'Energy & math', def: 'Using a calculated speed or energy as an input for another calculation as if it were measured. Multiplies uncertainty.' },
  { term: 'Pixel scaling', category: 'Energy & math', def: 'Unknown size = known size × (unknown pixels ÷ known pixels). Reliable only when both objects share a depth plane.' },
  { term: 'Square-cube law', category: 'Energy & math', def: 'If a shape grows by factor k, area grows by k² and volume (and mass at equal density) by k³.' },
  { term: 'Gravitational binding energy (GBE)', category: 'Energy & math', def: 'Energy needed to pull a body apart against its own gravity. Earth ≈ 2.2 × 10³² J; Sun ≈ 2.3 × 10⁴¹ J.' },
  { term: 'False precision', category: 'Energy & math', def: 'Giving an exact-looking number from rough estimates. Keep precision honest and give ranges.' },

  { term: 'Travel speed', category: 'Speed & stats', def: 'How fast a character crosses long distances. Does not automatically prove combat speed.' },
  { term: 'Combat speed', category: 'Speed & stats', def: 'How fast a character attacks, dodges, and moves in a fight.' },
  { term: 'Reaction time', category: 'Speed & stats', def: 'Time to notice a stimulus and begin responding. Linked to but separate from movement speed.' },
  { term: 'Blitz', category: 'Speed & stats', def: 'Attacking faster than the opponent can react. Depends on distance, awareness, and abilities as well as speed.' },
  { term: 'Mach number', category: 'Speed & stats', def: 'Speed divided by the speed of sound in the medium. Mach 1 ≈ 343 m/s in air at 20 °C; ≈ 1,480 m/s in water.' },
  { term: 'Light speed (c)', category: 'Speed & stats', def: '299,792,458 m/s exactly. 1% c ≈ 2,998 km/s.' },
  { term: 'Lifting strength', category: 'Speed & stats', def: 'How much mass a character can lift, carry, push, or pull. Separate from striking strength.' },
  { term: 'Striking strength', category: 'Speed & stats', def: 'The force or energy delivered in a blow. Separate from lifting strength.' },
  { term: 'Durability', category: 'Speed & stats', def: 'What a character can withstand. Tanking means little or no damage; surviving may mean serious injury.' },
  { term: 'Stamina', category: 'Speed & stats', def: 'How long a character can keep fighting or using powers at full output.' },
  { term: 'Regeneration', category: 'Speed & stats', def: 'Healing ability. Judge it by speed, what it restores, its limits, and the win condition.' },
  { term: 'Range', category: 'Speed & stats', def: 'How far an attack, sense, or ability reaches. Range is reach, not power.' },

  { term: 'Hax', category: 'Abilities & rules', def: 'Special abilities that change a fight through their effect rather than raw force, such as time stop or mind control.' },
  { term: 'Resistance', category: 'Abilities & rules', def: 'Evidence that a character can avoid, endure, or recover from a specific ability. Resistance is specific, not general.' },
  { term: 'Layer', category: 'Abilities & rules', def: 'One step in a chain of abilities and resistances. Count only the layers actually supported by evidence.' },
  { term: 'Passive ability', category: 'Abilities & rules', def: 'An ability that is always active and needs no deliberate action.' },
  { term: 'Verse equalization', category: 'Abilities & rules', def: 'A stated rule letting abilities from different settings interact, applied evenly to both fighters.' },
  { term: 'Speed equalization', category: 'Abilities & rules', def: 'A rule that makes both fighters equal in speed so reactions, skill, and abilities decide the match.' },
  { term: 'Win condition', category: 'Abilities & rules', def: 'What counts as a win: knockout, incapacitation, death, ring-out, or surrender.' },
  { term: 'Bloodlusted', category: 'Abilities & rules', def: 'A mindset rule: the character tries to win efficiently with full power, without usual hesitation.' },
  { term: 'In character', category: 'Abilities & rules', def: 'The character acts as they usually do, including habits, morals, and mistakes.' },
  { term: 'Win path', category: 'Abilities & rules', def: 'A realistic plan by which a fighter can achieve the win condition against this opponent.' },
  { term: 'Dimensional scaling', category: 'Abilities & rules', def: 'Using higher-dimensional or cosmological claims in scaling. Requires definitions; fan conventions are not physics.' },
];

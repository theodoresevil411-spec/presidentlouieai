import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, GraduationCap, HelpCircle, Home, RotateCcw, Shield, Sparkles, Target } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get } from '../lib/api';
import { EagleEmblem } from '../components/Logo';
import { ErrorBox, Loading, Spinner } from '../components/UI';
import type { Difficulty, SkillLevelOption } from '../types';

const PLACEMENT = [
  {
    q: 'Which part of an argument is the claim the speaker wants you to accept?',
    options: ['The premise', 'The conclusion', 'The example', 'The definition'],
    answer: 1,
  },
  {
    q: '“All cats are mammals. Some mammals swim. What follows about cats?”',
    options: ['All cats swim', 'No cats swim', 'Nothing definite follows about cats swimming', 'Some cats are not mammals'],
    answer: 2,
  },
  {
    q: 'What is a counterexample?',
    options: ['A repeated claim', 'A case that shows a general claim is false', 'A famous expert’s opinion', 'A longer version of the argument'],
    answer: 1,
  },
];

const LEVEL_ICON: Record<string, any> = { beginner: Shield, intermediate: Target, advanced: GraduationCap };

export function SkillLevelPage() {
  const { user, settings, chooseSkillLevel, toast } = useApp();
  const navigate = useNavigate();
  const [levels, setLevels] = useState<SkillLevelOption[]>([]);
  const [current, setCurrent] = useState<Difficulty>('beginner');
  const [chosen, setChosen] = useState(false);
  const [selected, setSelected] = useState<Difficulty>((settings?.skillLevel as Difficulty) || 'beginner');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const [answers, setAnswers] = useState<number[]>(PLACEMENT.map(() => -1));
  const [quizDone, setQuizDone] = useState(false);

  const load = async () => {
    setError('');
    try {
      const d = await get<{ levels: SkillLevelOption[]; current: Difficulty; chosen: boolean }>('/api/skill-levels');
      setLevels(d.levels || []);
      setCurrent(d.current);
      setChosen(Boolean(d.chosen));
      setSelected(d.current || 'beginner');
    } catch (e: any) {
      setError(e.message || 'Could not load skill levels.');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const recommended = useMemo<Difficulty | null>(() => {
    if (!quizDone) return null;
    const correct = PLACEMENT.reduce((n, item, i) => n + (answers[i] === item.answer ? 1 : 0), 0);
    return correct >= 3 ? 'advanced' : correct === 2 ? 'intermediate' : 'beginner';
  }, [answers, quizDone]);

  const answerQuiz = (qi: number, oi: number) => {
    const next = answers.slice();
    next[qi] = oi;
    setAnswers(next);
    if (next.every((a) => a >= 0)) setQuizDone(true);
  };
  const resetQuiz = () => { setAnswers(PLACEMENT.map(() => -1)); setQuizDone(false); };

  const applyRecommendation = () => {
    if (!recommended) return;
    setSelected(recommended);
    setShowQuiz(false);
    toast(`Placement check suggests ${recommended.charAt(0).toUpperCase() + recommended.slice(1)}. Review it, then confirm.`, 'gold');
  };

  const confirm = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await chooseSkillLevel(selected);
      toast(res.message, 'success');
      navigate('/home', { replace: true });
    } catch (e: any) {
      toast(e.message || 'Could not save your skill level.', 'error');
    } finally { setSaving(false); }
  };

  if (loading) return <div className="welcome-screen"><div className="card welcome-card"><Loading label="Preparing your path…" /></div></div>;
  if (error) return <div className="welcome-screen"><div className="card welcome-card"><ErrorBox onRetry={() => void load()}>{error}</ErrorBox></div></div>;

  return (
    <div className="welcome-screen">
      <div className="welcome-backdrop" />
      <div className="welcome-inner">
        <header className="welcome-head">
          <div className="row gap-12">
            <EagleEmblem size={58} />
            <div>
              <div className="eyebrow">PRESIDENT LOUIE AI · NEW RECRUIT SETUP</div>
              <h1 className="welcome-title">{chosen ? 'Change your skill level' : `Welcome, ${user?.displayName || 'scholar'}. Pick your skill level.`}</h1>
              <p className="muted welcome-sub">Your level unlocks lessons on the Main Path right away. Master a lesson and the next one opens. You can change your level later in Settings.</p>
            </div>
          </div>
          {chosen && <Link to="/home" className="btn btn-ghost"><Home size={15} /> Back to Home</Link>}
        </header>

        <div className="welcome-levels" role="radiogroup" aria-label="Skill levels">
          {levels.map((lv) => {
            const Icon = LEVEL_ICON[lv.id] || Shield;
            const active = selected === lv.id;
            return (
              <button key={lv.id} type="button" role="radio" aria-checked={active} className={`welcome-level ${lv.id} ${active ? 'active' : ''}`} onClick={() => setSelected(lv.id)}>
                <div className="welcome-level-top">
                  <span className="welcome-level-ico"><Icon size={24} /></span>
                  <div className="grow min0">
                    <div className="welcome-level-badge">{lv.badge}</div>
                    <h2>{lv.name}</h2>
                    <div className="tiny muted">{lv.tagline}</div>
                  </div>
                  {active ? <CheckCircle2 size={22} className="accent-green" /> : <span className="welcome-radio" />}
                </div>
                <p className="small muted">{lv.description}</p>
                <div className="welcome-unlock"><Sparkles size={13} /> Unlocks {lv.unlocksCount} Main Path {lv.unlocksCount === 1 ? 'lesson' : 'lessons'}</div>
                {lv.id === current && chosen && <div className="welcome-current">Current level</div>}
                {recommended === lv.id && <div className="welcome-reco">Placement check suggests this level</div>}
              </button>
            );
          })}
        </div>

        <div className="welcome-actions">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => void confirm()} disabled={saving}>
            {saving ? <Spinner size={18} /> : <CheckCircle2 size={18} />} Start as {levels.find((l) => l.id === selected)?.name || selected} <ArrowRight size={16} />
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setShowQuiz((v) => !v)}>
            <HelpCircle size={16} /> {showQuiz ? 'Hide placement check' : 'Not sure? Take the 3-question placement check'}
          </button>
        </div>

        {showQuiz && (
          <section className="card welcome-quiz">
            <div className="card-head">
              <div><div className="eyebrow">Optional placement check</div><h3>Three quick questions</h3></div>
              {quizDone && <button className="link-btn" onClick={resetQuiz}><RotateCcw size={12} /> Try again</button>}
            </div>
            {PLACEMENT.map((item, qi) => (
              <div key={item.q} className="welcome-q">
                <div className="small"><strong>{qi + 1}.</strong> {item.q}</div>
                <div className="welcome-q-opts">
                  {item.options.map((opt, oi) => {
                    const picked = answers[qi] === oi;
                    const state = quizDone ? (oi === item.answer ? 'right' : picked ? 'wrong' : '') : picked ? 'picked' : '';
                    return (
                      <button key={opt} type="button" className={`welcome-opt ${state}`} onClick={() => answerQuiz(qi, oi)} disabled={quizDone}>
                        <span className="welcome-opt-letter">{String.fromCharCode(65 + oi)}</span> {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {quizDone && recommended && (
              <div className="welcome-quiz-result">
                <div>
                  <strong>Suggested level: {levels.find((l) => l.id === recommended)?.name || recommended}</strong>
                  <div className="tiny muted">This is only a suggestion. You stay in control of your choice.</div>
                </div>
                <button type="button" className="btn btn-primary btn-sm" onClick={applyRecommendation}>Use this level</button>
              </div>
            )}
          </section>
        )}

        <div className="welcome-foot tiny muted">
          <span><CheckCircle2 size={12} /> The Philosophy track and the first PowerScaler lesson are always open.</span>
          <span><CheckCircle2 size={12} /> Your progress is saved to your account.</span>
          <span><CheckCircle2 size={12} /> After setup, take the Skill Quiz for a rank from T5 (lowest) to T0 (top).</span>
        </div>
      </div>
    </div>
  );
}

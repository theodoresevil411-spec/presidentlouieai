import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Play, Pause, SkipBack, SkipForward, RotateCcw, Mic, Square, Send, Lightbulb, BookOpen, CheckCircle2, Circle, Lock, GraduationCap, ZoomIn, ZoomOut, Volume2, VolumeX, Sparkles, Brain, Target, Trophy, MessageSquare, ChevronRight, Eraser, Swords, Zap, Image as ImageIcon,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, cx, engineLabel } from '../lib/api';
import { Lesson, LessonProgress, WBElement, WBView } from '../types';
import { BASE_VIEW, applyOps, exportPNG, getTransform, normalizeOps } from '../lib/whiteboard';
import { buildFocusPlan } from '../lib/lesson-focus';
import { sfxDing, sfxFanfare, sfxTick, sfxWhoosh } from '../lib/sfx';
import { fireConfetti } from '../lib/ui-fx';
import { primeSpeechAndSound } from '../lib/audio-unlock';
import { Whiteboard } from '../components/Whiteboard';
import { LouieCharacter } from '../components/LouieCharacter';
import { Badge, ErrorBox, Loading, Modal, ScoreRing, Spinner, Tabs } from '../components/UI';
import { useNarrator } from '../hooks/useNarrator';
import { useMicToText } from '../hooks/useMicToText';

const KIND_LABEL: Record<string, string> = { simpler: 'Explain it simpler.', analogy: 'Give me an analogy.', example: 'Give me a real example.', redraw: 'Redraw this step.' };

function Highlighted({ text, charIndex }: { text: string; charIndex: number }) {
  if (charIndex < 0 || charIndex >= text.length) return <>{text}</>;
  let start = charIndex; while (start > 0 && !/\s/.test(text[start - 1])) start--;
  let end = charIndex; while (end < text.length && !/\s/.test(text[end])) end++;
  if (end === start) end = Math.min(text.length, start + 1);
  return <>{text.slice(0, start)}<mark className="word-mark">{text.slice(start, end)}</mark>{text.slice(end)}</>;
}

// Each step starts on a clean board. Louie wipes the old drawing first, so diagrams never pile up.
function baseFor(): WBElement[] {
  return [];
}
function stepSpeech(s: { narration: string; debate?: string } | undefined): string {
  if (!s) return '';
  return s.debate ? `${s.narration} In a debate: ${s.debate}` : s.narration;
}
const DONE_POPS = ['Ta-da!', 'Whoosh!', 'Nice!', 'Boom — drawn!', 'Got it!', 'Look at that!'];
function fullStep(lesson: Lesson, idx: number): WBElement[] {
  const steps = lesson.content.steps || [];
  if (!steps[idx]) return [];
  return applyOps(baseFor(), normalizeOps(steps[idx].ops));
}

export function LessonPage() {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const isPreview = params.get('preview') === '1';
  const navigate = useNavigate();
  const { settings, toast, refreshMe } = useApp();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [progress, setProgress] = useState<LessonProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);

  const [stepIndex, setStepIndex] = useState(0);
  const [elements, setElements] = useState<WBElement[]>([]);
  const [overlay, setOverlay] = useState<WBElement[]>([]);
  const [view, setView] = useState<WBView>(BASE_VIEW);
  const [playing, setPlaying] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [activeChar, setActiveChar] = useState(-1);
  const [tab, setTab] = useState<'lesson' | 'ask' | 'mastery'>('lesson');
  const [messages, setMessages] = useState<any[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [lastAnswer, setLastAnswer] = useState('');
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [celebrate, setCelebrate] = useState(false);
  const [fx, setFx] = useState<{ id: number; kind: 'erase' | 'done'; label?: string } | null>(null);
  const [boardSize, setBoardSize] = useState({ w: 0, h: 0 });
  const elementsRef = useRef<WBElement[]>([]);
  elementsRef.current = elements;
  const fxSeqRef = useRef(0);
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Array<{ el: WBElement; t: number }>>([]);
  const eraseRef = useRef<{ els: WBElement[]; t0: number } | null>(null);
  const loopRef = useRef(false);
  const playRef = useRef(false);
  const autoRef = useRef(false);
  const stepRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const rafsRef = useRef<number[]>([]);
  const askPanelRef = useRef<HTMLDivElement>(null);

  const voiceEnabled = settings?.voiceEnabled !== false;
  // Slower default so every idea lands. Users can change the speed in Settings.
  const narrator = useNarrator({ enabled: voiceEnabled, rate: settings?.speechRate || 0.82, pitch: settings?.voicePitch || 0.84, preload: true });

  const clearScene = useCallback(() => {
    for (const t of timersRef.current) window.clearTimeout(t); timersRef.current = [];
    for (const r of rafsRef.current) cancelAnimationFrame(r); rafsRef.current = [];
    loopRef.current = false; eraseRef.current = null; sceneRef.current = [];
  }, []);

  // One central animation loop. Every element keeps its own start time, so strokes never reset or vanish.
  const startLoop = useCallback(() => {
    if (loopRef.current) return;
    loopRef.current = true;
    const tick = () => {
      const now = performance.now();
      const er = eraseRef.current;
      if (er) {
        const k = Math.min(1, (now - er.t0) / 420);
        if (k < 1) {
          setElements(er.els.map((e) => ({ ...e, anim: Math.max(0, 1 - k) })));
          rafsRef.current.push(requestAnimationFrame(tick));
          return;
        }
        eraseRef.current = null;
      }
      let still = false;
      const out = sceneRef.current.map(({ el, t }) => {
        const k = Math.min(1, (now - t) / 800);
        if (k < 1) still = true;
        return { ...el, anim: k < 1 ? 1 - Math.pow(1 - k, 3) : 1 };
      });
      setElements(out);
      if (still) rafsRef.current.push(requestAnimationFrame(tick));
      else loopRef.current = false;
    };
    rafsRef.current.push(requestAnimationFrame(tick));
  }, []);

  const interrupt = useCallback(() => {
    playRef.current = false; setPlaying(false); setFx(null);
    clearScene(); narrator.cancel(); setActiveChar(-1);
    if (lesson) setElements(fullStep(lesson, stepRef.current).map((e) => ({ ...e, anim: 1 })));
  }, [clearScene, narrator, lesson]);

  // Load lesson and conversation.
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setLesson(null); setLoadError(null); setStepIndex(0); setElements([]); setOverlay([]); setFx(null); setMessages([]); setConversationId(null); setTab('lesson'); setLastAnswer(''); setFollowUps([]); setActiveChar(-1); sceneRef.current = []; eraseRef.current = null; loopRef.current = false;
    (async () => {
      try {
        const d = await get<{ lesson: Lesson }>(`/api/lessons/${id}`);
        if (cancelled) return;
        const l = d.lesson; setLesson(l); setProgress(l.progress); stepRef.current = 0;
        setElements(fullStep(l, 0));
        if (!isPreview) {
          try {
            const s = await post<{ progress: LessonProgress }>(`/api/lessons/${id}/start`, {});
            if (!cancelled) { setProgress((p) => ({ ...(p as LessonProgress), ...s.progress })); setLesson((prev) => prev ? { ...prev, progress: { ...prev.progress, ...s.progress } } : prev); }
          } catch { /* keep lesson usable */ }
        }
        try {
          const conv = await get<any>(`/api/conversations?context=lesson:${id}`);
          if (!cancelled) {
            setConversationId(conv.conversation?.id || null);
            setMessages((conv.messages || []).map((m: any) => ({ role: m.role, content: m.content, engine: m.engine })));
          }
        } catch { /* ignore */ }
      } catch (e: any) {
        if (!cancelled) setLoadError({ status: e?.status || 0, message: e?.message || 'Could not load this lesson.' });
      } finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; playRef.current = false; clearScene(); narrator.cancel(); };
  }, [id, isPreview]);

  const animateOverlay = useCallback((list: WBElement[]) => {
    setOverlay(list.map((e) => ({ ...e, anim: 0 })));
    const start = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - start) / 800);
      const e = 1 - Math.pow(1 - k, 3);
      setOverlay(list.map((el) => ({ ...el, anim: e })));
      if (k < 1) rafsRef.current.push(requestAnimationFrame(tick));
    };
    rafsRef.current.push(requestAnimationFrame(tick));
  }, []);

  const runStep = useCallback((idx: number, opts: { auto?: boolean } = {}) => {
    if (!lesson) return;
    const steps = lesson.content.steps || [];
    if (!steps.length) return;
    const safe = Math.max(0, Math.min(steps.length - 1, idx));
    autoRef.current = Boolean(opts.auto);
    clearScene(); narrator.cancel(); setOverlay([]); setActiveChar(-1);
    stepRef.current = safe; setStepIndex(safe); setAutoPlay(Boolean(opts.auto));
    const step = steps[safe];
    const ops = normalizeOps(step.ops);
    const oldScene = elementsRef.current.map((e) => ({ ...e }));
    let delay = 0;
    const DUR = 680, STAG = 170, ERASE_MS = 420;
    if (oldScene.length > 0) {
      // Wipe what Louie used: un-draw the old diagram under a fun swoosh, then start clean.
      fxSeqRef.current += 1; setFx({ id: fxSeqRef.current, kind: 'erase' });
      sfxWhoosh(voiceEnabled, 'erase');
      eraseRef.current = { els: oldScene, t0: performance.now() };
      startLoop();
      delay = ERASE_MS + 90;
      timersRef.current.push(window.setTimeout(() => setFx((cur) => (cur?.kind === 'erase' ? null : cur)), delay + 60));
    } else {
      setElements([]);
    }
    const drawAt = (now: number) => sceneRef.current.map(({ el, t }) => {
      const k = Math.min(1, (now - t) / 800);
      return { ...el, anim: k < 1 ? 1 - Math.pow(1 - k, 3) : 1 };
    });
    ops.forEach((op, j) => {
      const timer = window.setTimeout(() => {
        if (stepRef.current !== safe) return;
        eraseRef.current = null;
        if (op.type === 'add' && op.el) {
          sceneRef.current = [...sceneRef.current, { el: { ...op.el }, t: performance.now() }];
          setElements(drawAt(performance.now()));
          startLoop();
        } else if (op.type === 'remove') {
          sceneRef.current = sceneRef.current.filter((s) => s.el.id !== op.id);
          setElements(sceneRef.current.map(({ el }) => ({ ...el, anim: 1 })));
        } else if (op.type === 'clear') {
          sceneRef.current = []; setElements([]);
        }
      }, delay + j * STAG);
      timersRef.current.push(timer);
    });
    // Fun pop and a small whoosh when the last stroke lands. Also settle every element fully drawn.
    const finishAt = delay + Math.max(0, ops.length - 1) * STAG + DUR + 220;
    timersRef.current.push(window.setTimeout(() => {
      if (stepRef.current !== safe) return;
      eraseRef.current = null;
      setElements(sceneRef.current.map(({ el }) => ({ ...el, anim: 1 })));
      fxSeqRef.current += 1;
      setFx({ id: fxSeqRef.current, kind: 'done', label: DONE_POPS[safe % DONE_POPS.length] });
      sfxWhoosh(voiceEnabled, 'done');
      timersRef.current.push(window.setTimeout(() => setFx((cur) => (cur?.kind === 'done' ? null : cur)), 1800));
    }, finishAt));
    // Start speech after the board is clean, at the same moment as the first stroke.
    timersRef.current.push(window.setTimeout(() => {
      if (stepRef.current !== safe) return;
      narrator.speak(stepSpeech(step), {
        onWord: (c) => setActiveChar(c),
        onEnd: () => {
          setActiveChar(-1);
          if (autoRef.current && playRef.current && stepRef.current === safe) {
            const atEnd = safe >= steps.length - 1;
            const next = window.setTimeout(() => {
              if (!playRef.current) return;
              if (!atEnd) runStep(safe + 1, { auto: true });
              else { playRef.current = false; setPlaying(false); autoRef.current = false; setAutoPlay(false); toast('Walkthrough complete. Open the Check yourself tab to earn your skill badge.', 'success'); }
            }, 750);
            timersRef.current.push(next);
          }
        },
      });
    }, delay));
  }, [lesson, narrator, clearScene, toast, voiceEnabled, startLoop]);

  const startPlay = () => {
    if (!lesson) return;
    primeSpeechAndSound();
    sfxTick(voiceEnabled);
    playRef.current = true; setPlaying(true); autoRef.current = true;
    runStep(stepIndex, { auto: true });
  };
  const pause = () => {
    playRef.current = false; setPlaying(false); autoRef.current = false;
    clearScene(); narrator.cancel(); setActiveChar(-1); setFx(null);
    if (lesson) {
      const steps = lesson.content.steps || [];
      if (steps[stepIndex]) setElements(fullStep(lesson, stepIndex).map((e) => ({ ...e, anim: 1 })));
      setOverlay((prev) => prev.map((e) => ({ ...e, anim: 1 })));
    }
  };
  const selectStep = (idx: number) => {
    sfxTick(voiceEnabled);
    if (idx === stepIndex && !playRef.current) { runStep(idx, { auto: false }); return; }
    playRef.current = false; setPlaying(false);
    runStep(idx, { auto: false });
  };
  const nextStep = () => { playRef.current = false; setPlaying(false); runStep(Math.min((lesson?.content.steps.length || 1) - 1, stepIndex + 1), { auto: false }); };
  const prevStep = () => { playRef.current = false; setPlaying(false); runStep(Math.max(0, stepIndex - 1), { auto: false }); };

  const ask = async (text: string, kind?: string) => {
    if (!lesson || asking) return;
    const trimmed = text.trim();
    if (!trimmed && !kind) return;
    interrupt();
    setTab('ask'); setAsking(true); setQuestion('');
    const shown = kind ? (KIND_LABEL[kind] || kind) : trimmed;
    setMessages((prev) => [...prev, { role: 'user', content: shown, pending: true }]);
    try {
      const res = await post<any>(`/api/lessons/${lesson.id}/ask`, { question: trimmed || (kind ? KIND_LABEL[kind] : '') || 'Please explain this step.', stepIndex, kind, conversationId });
      setConversationId(res.conversationId || conversationId);
      setMessages((prev) => {
        const next = prev.slice(); next[next.length - 1] = { role: 'user', content: shown, pending: false };
        next.push({ role: 'assistant', content: res.answer, engine: res.engine });
        return next;
      });
      setLastAnswer(res.answer); setFollowUps(res.followUps || []);
      if (Array.isArray(res.overlay) && res.overlay.length) animateOverlay(res.overlay);
      setAsking(false);
      if (voiceEnabled) narrator.speak(res.answer);
      setTimeout(() => askPanelRef.current?.scrollTo({ top: askPanelRef.current.scrollHeight, behavior: 'smooth' }), 80);
    } catch (e: any) {
      setAsking(false);
      setMessages((prev) => {
        const next = prev.slice(); next[next.length - 1] = { role: 'user', content: shown, pending: false };
        next.push({ role: 'assistant', content: e.message || 'Professor Louie could not answer right now.', error: true });
        return next;
      });
      toast(e.message || 'Professor Louie could not answer right now.', 'error');
    }
  };

  const mic = useMicToText((text) => { setQuestion(text); setTab('ask'); }, {
    onInterrupt: () => { if (playRef.current || narrator.speaking) { pause(); } },
    disabled: asking,
  });

  const steps = lesson?.content.steps || [];
  const step = steps[stepIndex];
  const reqs = useMemo(() => ({ quiz: progress?.quizScore || 0, tb: progress?.teachbackScore || 0, app: progress?.applicationScore || 0 }), [progress]);
  const isMastered = progress?.status === 'mastered';
  const statusText = asking ? 'Thinking…' : narrator.speaking ? 'Speaking…' : playing ? 'Teaching…' : 'Ready';

  // Pointer plan: one target per spoken sentence, mapped to real board elements.
  const focusPlan = useMemo(() => (step ? buildFocusPlan(stepSpeech(step), normalizeOps(step.ops), step.focus || []) : []), [step]);
  const activeFocus = useMemo(() => {
    if (activeChar < 0 || overlay.length > 0 || !focusPlan.length) return null;
    return focusPlan.find((g) => activeChar >= g.start && activeChar < g.end) || focusPlan[focusPlan.length - 1];
  }, [activeChar, focusPlan, overlay.length]);
  const focusRect = useMemo(() => {
    if (!activeFocus || !boardSize.w || !boardSize.h) return null;
    const tf = getTransform(boardSize.w, boardSize.h, view);
    return {
      left: activeFocus.x * tf.scale + tf.offsetX,
      top: activeFocus.y * tf.scale + tf.offsetY,
      width: activeFocus.w * tf.scale,
      height: activeFocus.h * tf.scale,
    };
  }, [activeFocus, boardSize, view]);
  const pointerPos = focusRect ? {
    left: Math.min(Math.max(focusRect.left - 2, 4), Math.max(4, boardSize.w - 46)),
    top: Math.min(Math.max(focusRect.top - 2, 4), Math.max(4, boardSize.h - 46)),
  } : null;

  useEffect(() => {
    const el = boardWrapRef.current; if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width), h = Math.round(r.height);
      setBoardSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    const ro = new ResizeObserver(update); ro.observe(el);
    return () => ro.disconnect();
  }, [loading, lesson?.id]);

  // Keep the spoken words in view inside the caption box.
  useEffect(() => {
    if (activeChar < 0 || !captionRef.current) return;
    const box = captionRef.current;
    const mark = box.querySelector('.word-mark') as HTMLElement | null;
    if (!mark) return;
    const m = mark.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (m.bottom > b.bottom - 10) box.scrollTop += m.bottom - b.bottom + 18;
    else if (m.top < b.top + 10) box.scrollTop -= (b.top - m.top) + 18;
  }, [activeChar]);

  if (loading) return <div className="page-content"><Loading label="Opening the lesson…" /></div>;
  if (loadError) {
    return (
      <div className="page-content">
        <div className="card denied-card">
          {loadError.status === 403 ? <Lock size={46} /> : <BookOpen size={46} />}
          <h2>{loadError.status === 403 ? 'This lesson is locked' : 'Lesson unavailable'}</h2>
          <p className="muted">{loadError.message}</p>
          <div className="row gap-8 center">
            <Link to="/teachmap" className="btn btn-primary"><GraduationCap size={16} /> Open Teach Map</Link>
            <Link to="/learn" className="btn btn-ghost">Back to Learn</Link>
          </div>
        </div>
      </div>
    );
  }
  if (!lesson) return null;

  const refreshProgress = (res: any) => {
    if (res?.progress) {
      setProgress((p) => ({ ...(p as LessonProgress), ...res.progress }));
      setLesson((prev) => prev ? { ...prev, progress: { ...prev.progress, ...res.progress } } : prev);
    }
    if (res?.newlyMastered) { setCelebrate(true); sfxFanfare(voiceEnabled); fireConfetti(); void refreshMe(); }
  };

  return (
    <div className="page-content lesson-page">
      <div className="lesson-topline">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/learn')}><ArrowLeft size={15} /> Learn</button>
        <div className="lesson-breadcrumb">
          <span className="branch-dot" style={{ background: lesson.branchColor }} />
          <span>{lesson.branch}</span><ChevronRight size={13} /><span className="muted">{lesson.title}</span>
          {lesson.branch === 'Powerscaling' && <Link to="/packs/powerscaler" className="chip lesson-pack-chip"><Zap size={12} /> PowerScaler Pack</Link>}
          {isPreview && <Badge tone="gold">OWNER PREVIEW</Badge>}
          {isMastered ? <Badge tone="green"><CheckCircle2 size={12} /> SKILL MASTERED</Badge> : progress?.status === 'learning' ? <Badge tone="blue">STILL LEARNING</Badge> : <Badge tone="gray">NOT STARTED</Badge>}
        </div>
        <div className="grow" />
        <div className="lesson-top-actions">
          <Badge tone={voiceEnabled ? 'blue' : 'gray'}>{voiceEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}{narrator.supported ? (voiceEnabled ? 'Voice On' : 'Voice Off') : 'Silent Timeline'}</Badge>
          <Badge tone="gold"><Trophy size={12} /> {reqs.quiz >= 75 && reqs.tb >= 60 && reqs.app >= 60 ? 'Mastered' : 'In Progress'}</Badge>
        </div>
      </div>

      {celebrate && (
        <div className="mastered-banner">
          <div className="mastered-emoji">🏅</div>
          <div className="grow"><strong>SKILL MASTERED — {lesson.title}</strong><div className="small">You passed the quiz, taught the concept back, and applied it. Your Teach Map has been updated.</div></div>
          <button className="btn btn-primary btn-sm" onClick={() => { setCelebrate(false); navigate('/teachmap'); }}>See Teach Map</button>
          <button className="icon-btn" onClick={() => setCelebrate(false)} aria-label="Dismiss">✕</button>
        </div>
      )}

      <div className="lesson-grid">
        {/* LEFT: character and live caption */}
        <section className="card louie-stage-card">
          <div className="stage-glow" />
          <div className="stage-head">
            <div><div className="eyebrow">Professor</div><h3 className="stage-name">President Louie</h3></div>
            <span className={cx('speak-pill', asking ? 'thinking' : narrator.speaking ? 'speaking' : playing ? 'teaching' : '')}>{asking ? <Brain size={13} /> : <Sparkles size={13} />}{statusText}</span>
          </div>
          <div className="louie-stage">
            <div className="louie-halo" />
            <LouieCharacter size="100%" speaking={narrator.speaking} thinking={asking} teaching={playing || narrator.speaking} mood={isMastered ? 'proud' : 'happy'} />
          </div>
          <div className="speech-caption" ref={captionRef}>
            {asking ? (
              <p className="speech-text thinking-text">Hmm… let me think about that. <span className="dots" /></p>
            ) : (
              <p className="speech-text">{step ? <Highlighted text={stepSpeech(step)} charIndex={activeChar} /> : 'Pick a lesson step to begin.'}</p>
            )}
            <div className="speech-foot">
              <span>{narrator.speaking ? <><Volume2 size={12} /> Voice playing</> : <><MessageSquare size={12} /> Step {stepIndex + 1} of {steps.length}</>}</span>
              {(playing || narrator.speaking) && <button className="link-btn" onClick={() => { interrupt(); if (tab !== 'ask') setTab('ask'); }}><Square size={11} /> Interrupt</button>}
            </div>
          </div>
          <div className="ask-quick">
            <button className="chip" onClick={() => void ask('', 'simpler')} disabled={asking}><Lightbulb size={13} /> Simpler</button>
            <button className="chip" onClick={() => void ask('', 'analogy')} disabled={asking}>Analogy</button>
            <button className="chip" onClick={() => void ask('', 'example')} disabled={asking}>Example</button>
            <button className="chip" onClick={() => void ask('', 'redraw')} disabled={asking}>Redraw</button>
          </div>
          {!narrator.supported && <div className="tiny muted stage-note">Speech voices are not available in this browser. The board still plays with a silent timeline.</div>}
        </section>

        {/* CENTER: whiteboard + playback */}
        <section className="lesson-board-col">
          <div className="card board-card">
            <div className="board-head">
              <div className="row gap-8 min0">
                <span className="step-num">{String(stepIndex + 1).padStart(2, '0')}</span>
                <div className="min0"><div className="strong ellipsis">{step?.title || 'Whiteboard'}</div><div className="tiny muted">Louie draws, explains, then wipes the board clean for the next step.</div></div>
              </div>
              <div className="row gap-4">
                <button className="btn btn-ghost btn-xs board-png" title="Download this whiteboard step as a PNG image" onClick={() => { const merged = [...elements, ...overlay]; if (!merged.length) { toast('Step onto the board first, then export it.', 'info'); return; } exportPNG(merged, `louie-${lesson?.id || 'board'}-step-${stepIndex + 1}.png`); toast('Whiteboard image downloaded as PNG.', 'success'); }}><ImageIcon size={14} /> PNG</button>
                <button className="icon-btn" title="Zoom out" onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.5, (v.zoom || 1) - 0.15) }))}><ZoomOut size={16} /></button>
                <button className="btn btn-ghost btn-xs" onClick={() => setView(BASE_VIEW)}>{Math.round((view.zoom || 1) * 100)}%</button>
                <button className="icon-btn" title="Zoom in" onClick={() => setView((v) => ({ ...v, zoom: Math.min(2.5, (v.zoom || 1) + 0.15) }))}><ZoomIn size={16} /></button>
              </div>
            </div>
            <div className="board-mobile-tip">Pinch the board to zoom. Drag with one finger to move.</div>
            <div className="lesson-board-wrap" ref={boardWrapRef}>
              <Whiteboard elements={[...elements, ...overlay]} view={view} setView={setView} readOnly grid={true} className="lesson-board" emptyHint="Press Play below and President Louie will build this diagram line by line." />
              {focusRect && (
                <div className="board-focus" data-target={activeFocus?.label || ''} style={{ left: focusRect.left, top: focusRect.top, width: focusRect.width, height: focusRect.height }} aria-hidden="true" />
              )}
              {pointerPos && (
                <div className="board-pointer" style={{ left: pointerPos.left, top: pointerPos.top }} title="Louie's pointer" aria-hidden="true">
                  <svg viewBox="0 0 44 44" width="44" height="44">
                    <line x1="33" y1="33" x2="10" y2="10" stroke="#ffd76a" strokeWidth="5.5" strokeLinecap="round" />
                    <path d="M3 3 L21 8.5 L14.5 14.5 L8.5 21 Z" fill="#fff3c4" stroke="#6b4300" strokeWidth="1.6" strokeLinejoin="round" />
                    <circle cx="34" cy="34" r="7" fill="#ff4d5a" stroke="#f4f7ff" strokeWidth="2" />
                    <circle cx="31.5" cy="31.5" r="2" fill="#ffd9dc" />
                  </svg>
                </div>
              )}
              <span className="board-doodle d1" aria-hidden="true">✦</span>
              <span className="board-doodle d2" aria-hidden="true">✎</span>
              {fx?.kind === 'erase' && (
                <div key={fx.id} className="board-swoosh" aria-hidden="true">
                  <span className="swoosh-band b1" /><span className="swoosh-band b2" /><span className="swoosh-band b3" />
                  <span className="swoosh-eraser"><Eraser size={13} /> Erasing…</span>
                </div>
              )}
              {fx?.kind === 'done' && <div key={fx.id} className="board-pop" aria-hidden="true"><Sparkles size={14} /> {fx.label}</div>}
              {overlay.length > 0 && <div className="overlay-tag"><Sparkles size={12} /> Louie's answer is sketched on the board</div>}
            </div>
            <div className="playback-bar">
              <div className="row gap-6">
                <button className="icon-btn" onClick={prevStep} disabled={stepIndex === 0} title="Previous step"><SkipBack size={17} /></button>
                {playing ? (
                  <button className="btn btn-primary play-btn" onClick={pause}><Pause size={17} /> Pause</button>
                ) : (
                  <button className="btn btn-primary play-btn" onClick={startPlay}><Play size={17} /> {autoPlay ? 'Replay from here' : stepIndex === 0 ? 'Play Louie' : 'Play from here'}</button>
                )}
                <button className="icon-btn" onClick={nextStep} disabled={stepIndex >= steps.length - 1} title="Next step"><SkipForward size={17} /></button>
                <button className="icon-btn" onClick={() => { playRef.current = false; setPlaying(false); runStep(stepIndex, { auto: false }); }} title="Replay this step"><RotateCcw size={16} /></button>
              </div>
              <div className="step-dots" aria-label="Lesson steps">
                {steps.map((s, i) => (
                  <button key={i} title={`${i + 1}. ${s.title}`} className={cx('step-dot', i === stepIndex && 'active', i < stepIndex && 'done')} onClick={() => selectStep(i)} />
                ))}
              </div>
              <div className="tiny muted">{stepIndex + 1} / {steps.length}</div>
            </div>
            {playing && autoPlay && <div className="autoplay-strip"><span className="pulse-dot" /> Auto-advance is on. Ask a question at any time to interrupt.</div>}
          </div>
          <div className="card lesson-why">
            <div className="row between gap-8">
              <div className="row gap-8"><Lightbulb size={16} className="accent-gold" /><strong className="small">In simple words</strong></div>
              <span className="tiny muted nowrap">Step {stepIndex + 1} of {steps.length}</span>
            </div>
            <p className="small muted">{step?.simpler || lesson.description}</p>
            {step?.example && <p className="small lesson-example"><strong>Example: </strong>{step.example}</p>}
            {step?.debate && (
              <div className="lesson-debate">
                <strong><Swords size={14} /> In a debate</strong>
                <p className="small">{step.debate}</p>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT: tabs */}
        <section className="card lesson-side">
          <Tabs
            value={tab} onChange={(t) => setTab(t)}
            tabs={[
              { value: 'lesson', label: <><BookOpen size={14} /> Learn</> },
              { value: 'ask', label: <><MessageSquare size={14} /> Ask Louie</> },
              { value: 'mastery', label: <><Target size={14} /> Checks</> },
            ]}
          />
          <div className="lesson-tab-help">{tab === 'lesson' ? 'Read and watch. Press “Play Louie” to hear the step and see the board.' : tab === 'ask' ? 'Ask Louie anything about this lesson. He answers and draws on the board.' : 'Finish three small checks to master this lesson. You can try again as often as you like.'}</div>
          {tab === 'lesson' && (
            <div className="side-scroll">
              <div className="side-block">
                <div className="eyebrow">What you will learn</div>
                <ul className="obj-list">{(lesson.content.objectives || []).map((o, i) => <li key={i}><CheckCircle2 size={13} />{o}</li>)}</ul>
              </div>
              {(lesson.content.glossary || []).length > 0 && (
                <div className="side-block">
                  <div className="eyebrow">Words to know</div>
                  <dl className="glossary-list">
                    {(lesson.content.glossary || []).map((g) => <div key={g.term} className="glossary-item"><dt>{g.term}</dt><dd>{g.plain}</dd></div>)}
                  </dl>
                </div>
              )}
              <div className="side-block">
                <div className="eyebrow">Steps — tap one to jump</div>
                <div className="step-list">
                  {steps.map((s, i) => (
                    <button key={i} className={cx('step-item', i === stepIndex && 'active current')} onClick={() => { interrupt(); selectStep(i); }}>
                      <span className="step-item-num">{i + 1}</span>
                      <span className="grow min0"><strong className="small">{s.title}</strong><span className="tiny muted block ellipsis">{s.narration}</span></span>
                      {i < stepIndex ? <CheckCircle2 size={15} className="accent-green" /> : i === stepIndex ? <Circle size={14} className="accent-blue" /> : <Circle size={14} className="muted-soft" />}
                    </button>
                  ))}
                </div>
              </div>
              <div className="side-block">
                <div className="eyebrow">About this lesson</div>
                <p className="small muted">{lesson.description}</p>
                {lesson.prereqTitles && lesson.prereqTitles.length > 0 && <div className="prereq-line"><span className="tiny muted">Builds on:</span> {lesson.prereqTitles.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
              </div>
              <div className="ready-cta">
                <strong className="small">Ready to finish this lesson?</strong>
                <p className="tiny muted">Go to the three quick checks. You can retry them any time.</p>
                <button className="btn btn-primary btn-block" onClick={() => setTab('mastery')}><Target size={15} /> Start the checks <ChevronRight size={15} /></button>
              </div>
            </div>
          )}
          {tab === 'ask' && (
            <div className="ask-pane">
              <div className="ask-messages" ref={askPanelRef}>
                {messages.length === 0 && (
                  <div className="ask-empty">
                    <LouieCharacter size={120} teaching />
                    <strong>Ask Louie anything about this lesson.</strong>
                    <p className="muted small">Type a question or press the microphone. Louie stops talking, answers, and draws notes on the board.</p>
                    <div className="ask-suggest"><button className="chip" onClick={() => void ask('Why does the conclusion follow?')}>Why does the conclusion follow?</button><button className="chip" onClick={() => void ask('What does this symbol mean?')}>What does this symbol mean?</button><button className="chip" onClick={() => void ask('Give me a counterexample.')}>Give me a counterexample.</button></div>
                  </div>
                )}
                {messages.map((m, i) => (
                  <div key={i} className={cx('msg', m.role === 'user' ? 'msg-user' : 'msg-assistant', m.error && 'msg-error')}>
                    {m.role === 'assistant' && <div className="msg-avatar">L</div>}
                    <div className="msg-body">
                      <div className="msg-text">{m.pending ? <span className="thinking-inline"><Spinner size={13} /> Dr. Louie is thinking…</span> : m.content}</div>
                      {m.role === 'assistant' && !m.pending && m.engine && <div className="msg-meta">Engine: {engineLabel(m.engine)}</div>}
                    </div>
                  </div>
                ))}
                {asking && messages[messages.length - 1]?.pending && null}
              </div>
              {followUps.length > 0 && !asking && (
                <div className="follow-ups">{followUps.slice(0, 3).map((f) => <button key={f} className="chip" onClick={() => void ask(f)}>{f}</button>)}</div>
              )}
              {mic.error && <div className="mic-error">{mic.error}</div>}
              {mic.listening && <div className="mic-status"><span className="rec-dot" />{mic.interim ? `“${mic.interim}”` : 'Listening… speak, then press the square to stop.'}</div>}
              <form className="ask-input-row" onSubmit={(e) => { e.preventDefault(); void ask(question); }}>
                <textarea className="input ask-input" rows={2} placeholder={asking ? 'Professor Louie is answering…' : 'Ask about a symbol, a step, or the whole diagram…'} value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void ask(question); } }} disabled={asking} />
                <div className="ask-input-btns">
                  <button type="button" className={cx('icon-btn mic-btn', mic.listening && 'listening')} title={mic.listening ? 'Stop and transcribe' : 'Ask by voice'} onClick={mic.toggle} disabled={asking || mic.busy}>{mic.busy ? <Spinner size={16} /> : mic.listening ? <Square size={15} /> : <Mic size={17} />}</button>
                  <button type="submit" className="icon-btn send-btn" title="Send question" disabled={asking || !question.trim()}><Send size={16} /></button>
                </div>
              </form>
            </div>
          )}
          {tab === 'mastery' && (
            <MasteryPanel lesson={lesson} progress={progress} onResult={refreshProgress} onStudy={() => setTab('lesson')} />
          )}
        </section>
      </div>
    </div>
  );
}

function MasteryPanel({ lesson, progress, onResult, onStudy }: { lesson: Lesson; progress: LessonProgress | null; onResult: (res: any) => void; onStudy: () => void }) {
  const { toast, settings } = useApp();
  const sfxOn = settings?.voiceEnabled !== false;
  const quiz = lesson.content.quiz || [];
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizRes, setQuizRes] = useState<any>(null);
  const [tb, setTb] = useState(''); const [tbBusy, setTbBusy] = useState(false); const [tbRes, setTbRes] = useState<any>(null);
  const [ap, setAp] = useState(''); const [apBusy, setApBusy] = useState(false); const [apRes, setApRes] = useState<any>(null);
  const quizScore = progress?.quizScore || 0, tbScore = progress?.teachbackScore || 0, apScore = progress?.applicationScore || 0;
  const quizPassed = quizScore >= 75, tbPassed = tbScore >= 60, apPassed = apScore >= 60;
  const allPassed = quizPassed && tbPassed && apPassed;
  const allAnswered = quiz.length > 0 && quiz.every((_, i) => answers[i] !== undefined);

  const submitQuiz = async () => {
    if (!allAnswered) { toast('Answer every question first.', 'info'); return; }
    setQuizBusy(true);
    try {
      const res = await post<any>(`/api/lessons/${lesson.id}/quiz`, { answers: quiz.map((_, i) => answers[i]) });
      setQuizRes(res); onResult(res); sfxDing(sfxOn, res.score >= 75); toast(`Quiz score: ${res.score}%${res.passed !== false && res.score >= 75 ? ' — passed!' : ' — 75% needed to pass.'}`, res.score >= 75 ? 'success' : 'info');
    } catch (e: any) { toast(e.message || 'Could not submit quiz.', 'error'); }
    finally { setQuizBusy(false); }
  };
  const submitOpen = async (kind: 'teachback' | 'apply') => {
    const text = kind === 'teachback' ? tb : ap;
    if (text.trim().length < 12) { toast('Write a fuller answer first (at least 12 characters).', 'info'); return; }
    const setBusy = kind === 'teachback' ? setTbBusy : setApBusy;
    const setRes = kind === 'teachback' ? setTbRes : setApRes;
    setBusy(true);
    try {
      const res = await post<any>(`/api/lessons/${lesson.id}/${kind}`, { answer: text });
      setRes(res); onResult(res); sfxDing(sfxOn, Boolean(res.passed)); toast(res.passed ? `${kind === 'teachback' ? 'Teach Back' : 'Application'} passed with ${res.score}/100.` : `Score ${res.score}/100 — read the feedback and try again.`, res.passed ? 'success' : 'info');
    } catch (e: any) { toast(e.message || 'Could not evaluate answer.', 'error'); }
    finally { setBusy(false); }
  };

  return (
    <div className="side-scroll mastery-pane">
      <div className={cx('mastery-status', allPassed && 'complete')}>
        <ScoreRing score={Math.round((Math.min(100, quizScore) + Math.min(100, tbScore) + Math.min(100, apScore)) / 3)} size={78} label="Avg" />
        <div>
          <strong>{allPassed ? 'Skill Mastered' : 'Still Learning'}</strong>
          <p className="tiny muted">Finish all three checks to master this lesson. Pass marks: Quiz 75, Teach Back 60, Application 60.</p>
          <div className="req-row">
            <span className={cx('req-chip', quizPassed && 'ok')}>{quizPassed ? <CheckCircle2 size={12} /> : <Circle size={12} />}Quiz {quizScore || '—'}</span>
            <span className={cx('req-chip', tbPassed && 'ok')}>{tbPassed ? <CheckCircle2 size={12} /> : <Circle size={12} />}Teach Back {tbScore || '—'}</span>
            <span className={cx('req-chip', apPassed && 'ok')}>{apPassed ? <CheckCircle2 size={12} /> : <Circle size={12} />}Apply {apScore || '—'}</span>
          </div>
        </div>
      </div>

      <div className="mastery-section">
        <div className="eyebrow"><span className="stage-no">1</span> Quick quiz {quizPassed && <Badge tone="green">PASSED</Badge>}</div>
        <p className="tiny muted mastery-hint">Pick one answer for each question. You can retake the quiz.</p>
        {quiz.length === 0 && <p className="muted small">No quiz has been added to this lesson yet.</p>}
        {quiz.map((q, qi) => (
          <div key={qi} className="quiz-q">
            <div className="quiz-question">{qi + 1}. {q.question}</div>
            <div className="quiz-options">
              {q.options.map((opt, oi) => {
                const chosen = answers[qi] === oi;
                const result = quizRes?.results?.[qi];
                const cls = cx('quiz-opt', chosen && 'chosen', result && result.correctIndex === oi && 'correct', result && chosen && !result.correct && 'wrong');
                return (
                  <label key={oi} className={cls}>
                    <input type="radio" name={`q-${qi}`} checked={chosen} disabled={Boolean(quizRes)} onChange={() => setAnswers((a) => ({ ...a, [qi]: oi }))} />
                    <span className="opt-letter">{String.fromCharCode(65 + oi)}</span><span>{opt}</span>
                  </label>
                );
              })}
            </div>
            {quizRes?.results?.[qi] && <div className={cx('quiz-explain', quizRes.results[qi].correct ? 'ok' : 'bad')}>{quizRes.results[qi].correct ? 'Correct. ' : `Not quite — the answer is ${String.fromCharCode(65 + quizRes.results[qi].correctIndex)}. `}{quizRes.results[qi].explain}</div>}
          </div>
        ))}
        {quiz.length > 0 && (
          quizRes ? (
            <button className="btn btn-ghost btn-block" onClick={() => { setQuizRes(null); setAnswers({}); }}><RotateCcw size={15} /> Retake quiz</button>
          ) : (
            <button className="btn btn-primary btn-block" onClick={() => void submitQuiz()} disabled={quizBusy || !allAnswered}>{quizBusy ? <Spinner size={15} /> : <CheckCircle2 size={15} />} Submit quiz ({Object.keys(answers).length}/{quiz.length})</button>
          )
        )}
      </div>

      <div className="mastery-section">
        <div className="eyebrow"><span className="stage-no">2</span> Explain it back {tbPassed && <Badge tone="green">PASSED {tbScore}</Badge>}</div>
        <p className="tiny muted mastery-hint">Write 2 or 3 sentences in your own words. Do not copy the lesson.</p>
        <p className="small prompt-text">{lesson.content.teachBack?.prompt || 'Explain this lesson in your own words.'}</p>
        <textarea className="input" rows={4} placeholder="Teach the idea back in your own words, as if explaining to a friend…" value={tb} onChange={(e) => setTb(e.target.value)} />
        {tbRes && <ResultFeedback res={tbRes} />}
        <button className="btn btn-primary btn-block" onClick={() => void submitOpen('teachback')} disabled={tbBusy}>{tbBusy ? <Spinner size={15} /> : <MessageSquare size={15} />} {tbRes ? 'Submit improved answer' : 'Check my explanation'}</button>
      </div>

      <div className="mastery-section">
        <div className="eyebrow"><span className="stage-no">3</span> Use it in a debate {apPassed && <Badge tone="green">PASSED {apScore}</Badge>}</div>
        <p className="tiny muted mastery-hint">Show the idea in a short example.</p>
        <p className="small prompt-text">{lesson.content.application?.prompt || 'Apply this lesson to a real argument.'}</p>
        <textarea className="input" rows={4} placeholder="Apply the idea to a practical debate example…" value={ap} onChange={(e) => setAp(e.target.value)} />
        {apRes && <ResultFeedback res={apRes} />}
        <button className="btn btn-primary btn-block" onClick={() => void submitOpen('apply')} disabled={apBusy}>{apBusy ? <Spinner size={15} /> : <Target size={15} />} {apRes ? 'Submit improved application' : 'Check my application'}</button>
      </div>
      {allPassed ? (
        <Link to="/learn" className="btn btn-primary btn-block"><CheckCircle2 size={15} /> Lesson done — back to lessons</Link>
      ) : (
        <button className="btn btn-ghost btn-block btn-sm" onClick={onStudy}><BookOpen size={14} /> Return to the board</button>
      )}
    </div>
  );
}

function ResultFeedback({ res }: { res: any }) {
  return (
    <div className={cx('result-feedback', res.passed ? 'ok' : 'bad')}>
      <div className="row between"><strong>{res.passed ? 'Passed' : 'Not yet'} · {res.score}/100</strong><span className="tiny muted">Pass mark 60</span></div>
      <div className="small">{res.feedback}</div>
      {Array.isArray(res.missing) && res.missing.length > 0 && <div className="tiny muted">Ideas to add: {res.missing.slice(0, 5).join(', ')}</div>}
    </div>
  );
}

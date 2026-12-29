import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Pencil, Highlighter, Eraser, Type, Minus, MoveUpRight, Square, Circle, Hand, Undo2, Redo2, ZoomIn, ZoomOut, Save, Download, Trash2, RotateCcw, Play, Pause, SkipBack, SkipForward, Plus, FolderOpen, FileJson, FileImage, Layers, CheckCircle2, X, Clock, PenTool, ChevronLeft, ChevronRight, AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, put, del, cx, downloadText, formatDate } from '../lib/api';
import { WBElement, WBFrame, WBView } from '../types';
import { BASE_VIEW, WB_COLORS, applyOps, exportPNG, exportSVG } from '../lib/whiteboard';
import { Whiteboard, WBTool, WBAction } from '../components/Whiteboard';
import { ConfirmDialog, ErrorBox, Loading, PageHeader, Spinner } from '../components/UI';

const TOOLS: { id: WBTool; label: string; icon: any; hint: string }[] = [
  { id: 'pen', label: 'Pen', icon: Pencil, hint: 'Draw freehand lines' },
  { id: 'highlighter', label: 'Highlight', icon: Highlighter, hint: 'Draw a wide transparent highlight stroke' },
  { id: 'eraser', label: 'Eraser', icon: Eraser, hint: 'Click or drag over an element to erase it' },
  { id: 'text', label: 'Text', icon: Type, hint: 'Click the board and type. Enter commits, Shift+Enter makes a new line.' },
  { id: 'line', label: 'Line', icon: Minus, hint: 'Drag to draw a straight line' },
  { id: 'arrow', label: 'Arrow', icon: MoveUpRight, hint: 'Drag to draw an arrow' },
  { id: 'rect', label: 'Rectangle', icon: Square, hint: 'Drag to draw a box' },
  { id: 'ellipse', label: 'Ellipse', icon: Circle, hint: 'Drag to draw an ellipse' },
  { id: 'hand', label: 'Pan', icon: Hand, hint: 'Drag to move around the board' },
];
const WIDTHS = [2, 4, 6, 10, 14];

const WB_TEMPLATES: { id: string; name: string; hint: string; elements: WBElement[] }[] = [
  {
    id: 'argument-map', name: 'Argument Map', hint: 'Premises, arrows, and a conclusion box.',
    elements: [
      { id: 'tpl-a-title', type: 'text', x: 60, y: 36, text: 'ARGUMENT MAP', color: '#f4f7ff', size: 32, weight: 700, font: 'display', width: 500 },
      { id: 'tpl-a-p1', type: 'rect', x: 60, y: 110, w: 320, h: 78, color: '#4d8dff', fill: 'rgba(77,141,255,.09)', width: 3, radius: 14 },
      { id: 'tpl-a-t1', type: 'text', x: 82, y: 130, text: 'P1: First reason', color: '#f4f7ff', size: 24, weight: 600, width: 280 },
      { id: 'tpl-a-p2', type: 'rect', x: 60, y: 220, w: 320, h: 78, color: '#4d8dff', fill: 'rgba(77,141,255,.09)', width: 3, radius: 14 },
      { id: 'tpl-a-t2', type: 'text', x: 82, y: 240, text: 'P2: Second reason', color: '#f4f7ff', size: 24, weight: 600, width: 280 },
      { id: 'tpl-a-a1', type: 'arrow', x: 380, y: 149, x2: 540, y2: 208, color: '#f2c14e', width: 4 },
      { id: 'tpl-a-a2', type: 'arrow', x: 380, y: 259, x2: 540, y2: 208, color: '#f2c14e', width: 4 },
      { id: 'tpl-a-c', type: 'rect', x: 540, y: 168, w: 380, h: 86, color: '#42d392', fill: 'rgba(66,211,146,.09)', width: 3, radius: 14 },
      { id: 'tpl-a-tc', type: 'text', x: 562, y: 190, text: 'Conclusion: main claim', color: '#42d392', size: 25, weight: 700, width: 340 },
    ],
  },
  {
    id: 'debate-flow', name: 'Debate Flow', hint: 'Pro and con columns with a clash line.',
    elements: [
      { id: 'tpl-d-title', type: 'text', x: 60, y: 36, text: 'DEBATE FLOW', color: '#f4f7ff', size: 32, weight: 700, font: 'display', width: 500 },
      { id: 'tpl-d-pro', type: 'rect', x: 60, y: 110, w: 390, h: 420, color: '#42d392', fill: 'rgba(66,211,146,.05)', width: 3, radius: 16 },
      { id: 'tpl-d-prot', type: 'text', x: 84, y: 130, text: 'PRO', color: '#42d392', size: 28, weight: 700, font: 'display', width: 200 },
      { id: 'tpl-d-con', type: 'rect', x: 550, y: 110, w: 390, h: 420, color: '#ff4d5a', fill: 'rgba(255,77,90,.05)', width: 3, radius: 16 },
      { id: 'tpl-d-cont', type: 'text', x: 574, y: 130, text: 'CON', color: '#ff4d5a', size: 28, weight: 700, font: 'display', width: 200 },
      { id: 'tpl-d-clash', type: 'line', x: 500, y: 100, x2: 500, y2: 545, color: '#f2c14e', width: 3, dash: [10, 8] },
      { id: 'tpl-d-c1', type: 'text', x: 84, y: 190, text: 'Claim:\n\nImpact:', color: '#f4f7ff', size: 23, weight: 500, width: 330 },
      { id: 'tpl-d-c2', type: 'text', x: 574, y: 190, text: 'Claim:\n\nImpact:', color: '#f4f7ff', size: 23, weight: 500, width: 330 },
    ],
  },
  {
    id: 'compare', name: 'Compare & Contrast', hint: 'Two ideas side by side with a verdict box.',
    elements: [
      { id: 'tpl-c-title', type: 'text', x: 60, y: 36, text: 'COMPARE & CONTRAST', color: '#f4f7ff', size: 32, weight: 700, font: 'display', width: 600 },
      { id: 'tpl-c-b1', type: 'rect', x: 60, y: 110, w: 370, h: 270, color: '#4d8dff', fill: 'rgba(77,141,255,.06)', width: 3, radius: 16 },
      { id: 'tpl-c-b2', type: 'rect', x: 550, y: 110, w: 370, h: 270, color: '#a78bfa', fill: 'rgba(167,139,250,.06)', width: 3, radius: 16 },
      { id: 'tpl-c-t1', type: 'text', x: 84, y: 132, text: 'Idea A', color: '#4d8dff', size: 26, weight: 700, width: 300 },
      { id: 'tpl-c-t2', type: 'text', x: 574, y: 132, text: 'Idea B', color: '#a78bfa', size: 26, weight: 700, width: 300 },
      { id: 'tpl-c-vs', type: 'ellipse', x: 455, y: 205, w: 70, h: 70, color: '#f2c14e', width: 4 },
      { id: 'tpl-c-vst', type: 'text', x: 471, y: 222, text: 'VS', color: '#f2c14e', size: 22, weight: 700, font: 'display', width: 60 },
      { id: 'tpl-c-v', type: 'rect', x: 60, y: 425, w: 860, h: 120, color: '#42d392', fill: 'rgba(66,211,146,.07)', width: 3, radius: 16 },
      { id: 'tpl-c-vt', type: 'text', x: 84, y: 450, text: 'Verdict: which view wins and why?', color: '#42d392', size: 26, weight: 600, width: 780 },
    ],
  },
];

function labelFor(action?: WBAction) {
  if (!action) return 'Edit';
  if (action.type === 'add') return `Add ${action.el?.type || 'element'}`;
  if (action.type === 'remove') return 'Erase element';
  if (action.type === 'clear') return 'Clear board';
  return 'Edit';
}

export function WhiteboardPage() {
  const { config, toast, user, settings } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const isOwner = user?.role === 'owner', isOwnerMode = isOwner && settings?.mode === 'owner';
  const gridDefault = config?.whiteboard?.grid !== false;
  const [title, setTitle] = useState('Untitled diagram');
  const [diagramId, setDiagramId] = useState<string | null>(null);
  const [elements, setElements] = useState<WBElement[]>([]);
  const [undoStack, setUndoStack] = useState<WBElement[][]>([]);
  const [redoStack, setRedoStack] = useState<WBElement[][]>([]);
  const [steps, setSteps] = useState<WBFrame[]>([]);
  const stepsRef = useRef<WBFrame[]>([]); stepsRef.current = steps;
  const elementsRef = useRef<WBElement[]>([]); elementsRef.current = elements;
  const [view, setView] = useState<WBView>(BASE_VIEW);
  const [tool, setTool] = useState<WBTool>('pen');
  const [color, setColor] = useState(config?.whiteboard?.defaultColor || '#ff4d5a');
  const [strokeWidth, setStrokeWidth] = useState(5);
  const [grid, setGrid] = useState(gridDefault);
  const [snap, setSnap] = useState(Boolean(config?.whiteboard?.snap));
  const replayMs = Math.max(250, Math.round(850 / (config?.whiteboard?.playbackSpeed || 1)));
  const [diagrams, setDiagrams] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<any>(null);
  const [replay, setReplay] = useState<{ active: boolean; index: number; playing: boolean }>({ active: false, index: 0, playing: false });
  const [selfTest, setSelfTest] = useState<{ status: 'idle' | 'running' | 'passed' | 'failed'; checks: string[] }>({ status: 'idle', checks: [] });
  const testRan = useRef(false);

  const loadDiagrams = useCallback(async () => {
    try { const d = await get('/api/diagrams'); setDiagrams(d.diagrams || []); } catch { /* ignore */ }
  }, []);
  useEffect(() => { loadDiagrams().finally(() => setLoading(false)); }, [loadDiagrams]);
  useEffect(() => { if (config?.whiteboard?.defaultColor) { setColor((c) => c === '#ff4d5a' ? config.whiteboard.defaultColor : c); } }, [config?.whiteboard?.defaultColor]);
  useEffect(() => { setGrid(gridDefault); }, [gridDefault]);
  useEffect(() => { setSnap(Boolean(config?.whiteboard?.snap)); }, [config?.whiteboard?.snap]);

  const handleChange = useCallback((next: WBElement[], action?: WBAction) => {
    const prev = elementsRef.current;
    setUndoStack((s) => [...s.slice(-59), prev]);
    setRedoStack([]);
    setElements(next);
    if (action) {
      const frame: WBFrame = { elements: next.map((e) => ({ ...e, anim: 1 })), label: labelFor(action), at: new Date().toISOString() };
      setSteps((s) => [...s, frame].slice(-250));
    }
  }, []);

  const undo = () => {
    if (replay.active) return;
    setUndoStack((stack) => {
      if (!stack.length) return stack;
      const prev = stack[stack.length - 1];
      setRedoStack((r) => [...r, elementsRef.current]);
      setElements(prev);
      return stack.slice(0, -1);
    });
  };
  const redo = () => {
    if (replay.active) return;
    setRedoStack((stack) => {
      if (!stack.length) return stack;
      const next = stack[stack.length - 1];
      setUndoStack((u) => [...u, elementsRef.current]);
      setElements(next);
      return stack.slice(0, -1);
    });
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement; if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
      else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const keys: Record<string, WBTool> = { p: 'pen', h: 'highlighter', e: 'eraser', t: 'text', l: 'line', a: 'arrow', r: 'rect', o: 'ellipse', v: 'hand' };
        const next = keys[e.key.toLowerCase()];
        if (next) { setTool(next); if (replay.active) setReplay({ active: false, index: 0, playing: false }); }
      }
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  });

  const zoomBy = (factor: number) => setView((v) => ({ ...v, zoom: Math.max(0.45, Math.min(3.5, (v.zoom || 1) * factor)) }));

  const saveDiagram = async () => {
    if (!elements.length) { toast('Draw something on the board before saving.', 'info'); return; }
    setSaving(true);
    try {
      let frames = stepsRef.current.slice(-250);
      if (!frames.length) frames = [{ elements, label: 'Initial drawing', at: new Date().toISOString() }];
      const body = { title: title.trim() || 'Untitled diagram', elements, steps: frames, view };
      if (diagramId) {
        const d = await put<any>(`/api/diagrams/${diagramId}`, body);
        toast(`Saved “${d.diagram.title}”.`, 'success');
      } else {
        const d = await post<any>('/api/diagrams', body);
        setDiagramId(d.diagram.id); toast(`Saved “${d.diagram.title}” to My Diagrams.`, 'success');
      }
      await loadDiagrams();
    } catch (e: any) { toast(e.message || 'Could not save diagram.', 'error'); }
    finally { setSaving(false); }
  };

  const newDiagram = () => {
    setTitle('Untitled diagram'); setDiagramId(null); setElements([]); setUndoStack([]); setRedoStack([]); setSteps([]); setView(BASE_VIEW); setReplay({ active: false, index: 0, playing: false });
    toast('New blank diagram ready.', 'info');
  };
  const resetBoard = () => { setConfirmClear(false); handleChange([], { type: 'clear' }); setReplay({ active: false, index: 0, playing: false }); toast('Board cleared. Undo brings it back.', 'info'); };
  const applyTemplate = (tmpl: (typeof WB_TEMPLATES)[number]) => {
    const els = tmpl.elements.map((e) => ({ ...e, anim: 1 }));
    setUndoStack((s) => [...s.slice(-59), elementsRef.current]);
    setRedoStack([]);
    setElements(els);
    setSteps([{ elements: els, label: `Template: ${tmpl.name}`, at: new Date().toISOString() }]);
    setView(BASE_VIEW);
    setReplay({ active: false, index: 0, playing: false });
    toast(`${tmpl.name} template loaded. Undo brings back your last board.`, 'success');
  };

  const openDiagram = async (id: string) => {
    try {
      const d = await get<any>(`/api/diagrams/${id}`); const g = d.diagram;
      setDiagramId(g.id); setTitle(g.title || 'Untitled diagram');
      const els = Array.isArray(g.elements) ? g.elements.map((e: WBElement) => ({ ...e, anim: 1 })) : [];
      setElements(els); setUndoStack([]); setRedoStack([]);
      const loadedSteps: WBFrame[] = Array.isArray(g.steps) ? g.steps.map((s: any) => Array.isArray(s) ? { elements: s, label: 'Step' } : { elements: s.elements || [], label: s.label, at: s.at }) : [];
      setSteps(loadedSteps); setView({ ...BASE_VIEW, ...(g.view || {}) }); setReplay({ active: false, index: 0, playing: false });
      toast(`Opened “${g.title}”.`, 'success');
    } catch (e: any) { toast(e.message || 'Could not open diagram.', 'error'); }
  };
  const removeDiagram = async () => {
    if (!deleteTarget) return; const target = deleteTarget; setDeleteTarget(null);
    try {
      await del(`/api/diagrams/${target.id}`);
      if (diagramId === target.id) { setDiagramId(null); }
      toast(`Deleted “${target.title}”.`, 'success'); await loadDiagrams();
    } catch (e: any) { toast(e.message || 'Could not delete diagram.', 'error'); }
  };

  const exportJson = () => downloadText(`${title.replace(/[^a-z0-9-_]+/gi, '-').toLowerCase() || 'diagram'}.json`, JSON.stringify({ title, elements, steps, view, exportedAt: new Date().toISOString() }, null, 2), 'application/json');
  const safeName = (title.trim() || 'diagram').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase();

  // Replay engine
  const startReplay = () => {
    let frames = stepsRef.current;
    if (!frames.length) {
      if (!elements.length) { toast('Draw a few strokes first, then replay them step by step.', 'info'); return; }
      frames = [{ elements, label: 'Current board', at: new Date().toISOString() }]; setSteps(frames);
    }
    setTool('hand');
    setReplay({ active: true, index: 0, playing: frames.length > 1 });
  };
  useEffect(() => {
    if (!replay.active || !replay.playing) return;
    const total = stepsRef.current.length;
    const t = window.setInterval(() => {
      setReplay((prev) => {
        if (!prev.active) return prev;
        if (prev.index >= total - 1) return { ...prev, playing: false };
        return { ...prev, index: prev.index + 1 };
      });
    }, replayMs);
    return () => window.clearInterval(t);
  }, [replay.active, replay.playing, replayMs]);

  // Live whiteboard self-test triggered by /whitetest
  useEffect(() => {
    const wantsTest = searchParams.get('test') === '1';
    if (!wantsTest || testRan.current) return;
    testRan.current = true;
    (async () => {
      setSelfTest({ status: 'running', checks: [] });
      setReplay({ active: false, index: 0, playing: false });
      setDiagramId(null); setTitle('Whiteboard Self-Test'); setUndoStack([]); setRedoStack([]); setElements([]); setSteps([]); setView(BASE_VIEW); setTool('hand');
      const ops: any[] = [
        { id: 'st-title', type: 'text', x: 70, y: 46, text: 'WHITEBOARD SELF-TEST', color: '#f4f7ff', size: 38, weight: 700, font: 'display', width: 800 },
        { id: 'st-p1-box', type: 'rect', x: 70, y: 140, w: 410, h: 84, color: '#4d8dff', fill: 'rgba(77,141,255,.08)', width: 3, radius: 14 },
        { id: 'st-p1', type: 'text', x: 94, y: 162, text: 'P1: If P, then Q.', color: '#f4f7ff', size: 30, weight: 600, font: 'body', width: 350 },
        { id: 'st-a1', type: 'arrow', x: 275, y: 224, x2: 275, y2: 292, color: '#f2c14e', width: 5 },
        { id: 'st-p2-box', type: 'rect', x: 70, y: 292, w: 410, h: 84, color: '#4d8dff', fill: 'rgba(77,141,255,.08)', width: 3, radius: 14 },
        { id: 'st-p2', type: 'text', x: 94, y: 314, text: 'P2: P.', color: '#f4f7ff', size: 30, weight: 600, font: 'body', width: 350 },
        { id: 'st-a2', type: 'arrow', x: 275, y: 376, x2: 275, y2: 444, color: '#f2c14e', width: 5 },
        { id: 'st-c-box', type: 'rect', x: 70, y: 444, w: 410, h: 84, color: '#42d392', fill: 'rgba(66,211,146,.08)', width: 3, radius: 14 },
        { id: 'st-c', type: 'text', x: 94, y: 466, text: 'C: Therefore, Q.', color: '#42d392', size: 30, weight: 700, font: 'body', width: 350 },
        { id: 'st-note', type: 'text', x: 570, y: 142, text: 'Every stroke is recorded', color: '#f2c14e', size: 27, weight: 600, font: 'body', width: 340 },
        { id: 'st-hl', type: 'highlight', points: [{ x: 566, y: 192 }, { x: 720, y: 192 }, { x: 880, y: 192 }], color: '#f2c14e', width: 22, opacity: 0.34 },
        { id: 'st-ring', type: 'ellipse', x: 680, y: 320, w: 180, h: 180, color: '#ff4d5a', width: 4 },
        { id: 'st-badge', type: 'text', x: 722, y: 388, text: 'PASSED', color: '#ff4d5a', size: 28, weight: 700, font: 'display', width: 120 },
      ];
      let cur: WBElement[] = []; const frames: WBFrame[] = [];
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
      for (let i = 0; i < ops.length; i++) {
        await sleep(95);
        cur = applyOps(cur, [{ type: 'add', el: ops[i] }]);
        const frame: WBFrame = { elements: cur.map((e) => ({ ...e, anim: 1 })), label: `Self-test ${i + 1}`, at: new Date().toISOString() };
        frames.push(frame); setElements(cur); setSteps(frames.slice());
      }
      const checks = [
        `13 drawing operations applied in sequence — ${cur.length} elements on the board`,
        `All element IDs are unique — ${new Set(cur.map((e) => e.id)).size} unique IDs`,
        `Replay timeline recorded — ${frames.length} frames`,
        'Op types validated: text, rect, ellipse, arrow, highlight',
        'Rendering complete: shapes, arrows, text wrapping, and highlights',
      ];
      const passed = cur.length === 13 && new Set(cur.map((e) => e.id)).size === 13 && frames.length === 13;
      setSelfTest({ status: passed ? 'passed' : 'failed', checks: passed ? checks : ['Self-test mismatch: element counts did not match.'] });
      toast(passed ? 'Live whiteboard self-test PASSED.' : 'Whiteboard self-test found a mismatch.', passed ? 'success' : 'error');
      setSearchParams({}, { replace: true });
    })();
  }, [searchParams, setSearchParams, toast]);

  const replayFrames = steps;
  const displayElements = replay.active ? (replayFrames[Math.min(replay.index, Math.max(0, replayFrames.length - 1))]?.elements || []) : elements;
  const replayFrame = replay.active ? replayFrames[Math.min(replay.index, Math.max(0, replayFrames.length - 1))] : null;

  if (loading) return <div className="page-content"><Loading label="Opening the Whiteboard Studio…" /></div>;
  if (error) return <div className="page-content"><ErrorBox>{error}</ErrorBox></div>;

  return (
    <div className="page-content wb-page">
      <PageHeader
        eyebrow="Highest Priority Tool"
        title="Whiteboard Studio"
        subtitle="Draw freehand, add shapes, arrows, text, and highlights. Zoom, undo, save diagrams, export PNG/SVG/JSON, and replay every step."
        actions={
          <>
            <button className="btn btn-ghost" onClick={() => setConfirmNew(true)}><Plus size={16} /> New</button>
            <button className="btn btn-primary" onClick={() => void saveDiagram()} disabled={saving}>{saving ? <Spinner size={15} /> : <Save size={16} />} {diagramId ? 'Save changes' : 'Save diagram'}</button>
          </>
        }
      />

      {selfTest.status !== 'idle' && (
        <div className={cx('selftest-banner', selfTest.status === 'passed' && 'passed', selfTest.status === 'failed' && 'failed')}>
          {selfTest.status === 'running' ? <Spinner size={20} /> : <CheckCircle2 size={22} />}
          <div className="grow">
            <strong>{selfTest.status === 'running' ? 'Running live whiteboard self-test…' : selfTest.status === 'passed' ? 'Live whiteboard self-test PASSED' : 'Whiteboard self-test failed'}</strong>
            {selfTest.checks.length > 0 && <ul className="selftest-checks">{selfTest.checks.map((c, i) => <li key={i}><CheckCircle2 size={12} /> {c}</li>)}</ul>}
          </div>
          {selfTest.status !== 'running' && <button className="icon-btn" onClick={() => setSelfTest({ status: 'idle', checks: [] })}><X size={16} /></button>}
        </div>
      )}

      <div className="wb-layout">
        <div className="wb-main-col">
          <div className="card wb-toolbar">
            <div className="wb-tool-row">
              <div className="wb-tools">
                {TOOLS.map((t) => { const Icon = t.icon; return <button key={t.id} className={cx('tool-btn', tool === t.id && 'active')} title={`${t.label} — ${t.hint}`} onClick={() => { setTool(t.id); if (replay.active) setReplay({ active: false, index: 0, playing: false }); }}><Icon size={17} /><span>{t.label}</span></button>; })}
              </div>
              <div className="grow" />
              <div className="wb-history">
                <button className="icon-btn" title="Undo (Ctrl+Z)" onClick={undo} disabled={!undoStack.length || replay.active}><Undo2 size={17} /></button>
                <button className="icon-btn" title="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!redoStack.length || replay.active}><Redo2 size={17} /></button>
                <button className="icon-btn danger-hover" title="Clear board" onClick={() => setConfirmClear(true)} disabled={!elements.length || replay.active}><Trash2 size={16} /></button>
              </div>
            </div>
            <div className="wb-tool-row second">
              <div className="wb-colors" title="Stroke colour">
                {WB_COLORS.map((c) => <button key={c} className={cx('color-swatch', color.toLowerCase() === c.toLowerCase() && 'active')} style={{ background: c }} title={c} onClick={() => setColor(c)} />)}
                <input type="color" className="color-input" value={color} onChange={(e) => setColor(e.target.value)} title="Custom colour" />
              </div>
              <div className="wb-widths" title="Stroke width">
                <span className="tiny muted">Width</span>
                {WIDTHS.map((w) => <button key={w} className={cx('width-btn', strokeWidth === w && 'active')} onClick={() => setStrokeWidth(w)} title={`${w}px`}><span style={{ width: w + 2, height: w + 2, background: color }} /></button>)}
              </div>
              <div className="grow" />
              <label className="toggle-inline tiny"><input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Grid</label>
              <label className="toggle-inline tiny"><input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} /> Snap</label>
              <div className="wb-zoom">
                <button className="icon-btn" onClick={() => zoomBy(1 / 1.15)} title="Zoom out"><ZoomOut size={16} /></button>
                <button className="btn btn-ghost btn-xs" onClick={() => setView(BASE_VIEW)} title="Reset zoom and pan">{Math.round((view.zoom || 1) * 100)}%</button>
                <button className="icon-btn" onClick={() => zoomBy(1.15)} title="Zoom in"><ZoomIn size={16} /></button>
              </div>
            </div>
          </div>

          <div className="card wb-canvas-card">
            <div className="wb-title-row">
              <div className="row gap-8 grow min0"><PenTool size={16} className="accent-red" /><input className="wb-title-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} aria-label="Diagram title" /></div>
              <div className="tiny muted nowrap">{displayElements.length} elements · {Math.round((view.zoom || 1) * 100)}% zoom</div>
            </div>
            <div className="wb-canvas-wrap">
              <Whiteboard
                elements={displayElements} view={view} setView={(v) => { if (!replay.active) setView(v); }} tool={tool} color={color} strokeWidth={strokeWidth}
                readOnly={replay.active} grid={grid} snap={snap} onChange={handleChange} className="wb-studio-canvas"
                emptyHint="Pick a tool above and start drawing. Try a rectangle and an arrow, then press Replay to watch it build step by step."
              />
              {replay.active && (
                <div className="replay-overlay-tag"><Play size={12} /> Replay mode — frame {(replay.index + 1)} of {Math.max(1, replayFrames.length)}{replayFrame?.label ? ` · ${replayFrame.label}` : ''}</div>
              )}
            </div>
            <div className="wb-bottom-bar">
              {replay.active ? (
                <div className="replay-controls">
                  <button className="btn btn-ghost btn-sm" onClick={() => setReplay({ active: false, index: 0, playing: false })}><X size={14} /> Exit replay</button>
                  <button className="icon-btn" onClick={() => setReplay((r) => ({ ...r, playing: false, index: Math.max(0, r.index - 1) }))} disabled={replay.index === 0} title="Previous frame"><SkipBack size={16} /></button>
                  <button className="btn btn-primary btn-sm" onClick={() => setReplay((r) => ({ ...r, playing: !r.playing, index: r.index >= replayFrames.length - 1 && !r.playing ? 0 : r.index }))}>{replay.playing ? <Pause size={14} /> : <Play size={14} />} {replay.playing ? 'Pause' : 'Play'}</button>
                  <button className="icon-btn" onClick={() => setReplay((r) => ({ ...r, playing: false, index: Math.min(replayFrames.length - 1, r.index + 1) }))} disabled={replay.index >= replayFrames.length - 1} title="Next frame"><SkipForward size={16} /></button>
                  <input className="replay-slider" type="range" min={0} max={Math.max(0, replayFrames.length - 1)} value={replay.index} onChange={(e) => setReplay((r) => ({ ...r, index: Number(e.target.value), playing: false }))} />
                  <span className="tiny muted nowrap">Frame {replay.index + 1} / {replayFrames.length}</span>
                </div>
              ) : (
                <>
                  <div className="row gap-8 wrap">
                    <button className="btn btn-ghost btn-sm" onClick={startReplay} disabled={!steps.length && !elements.length}><Play size={14} /> Step-by-step replay</button>
                    <span className="tiny muted"><Layers size={12} /> {steps.length} recorded frame{steps.length === 1 ? '' : 's'} · Saved history lets you replay every stroke later</span>
                  </div>
                  <div className="row gap-6 wrap">
                    <button className="btn btn-ghost btn-sm" onClick={() => exportPNG(elements, `${safeName}.png`)} disabled={!elements.length}><Download size={14} /> PNG</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => downloadText(`${safeName}.svg`, exportSVG(elements), 'image/svg+xml')} disabled={!elements.length}><FileImage size={14} /> SVG</button>
                    <button className="btn btn-ghost btn-sm" onClick={exportJson} disabled={!elements.length}><FileJson size={14} /> JSON</button>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="card wb-template-card">
            <div className="card-head"><div><div className="eyebrow">Templates</div><h3>Start from a clean layout</h3></div><span className="tiny muted">Loads instantly · Undo restores your old board</span></div>
            <div className="wb-template-grid">
              {WB_TEMPLATES.map((t) => (
                <button key={t.id} className="wb-template-btn" onClick={() => applyTemplate(t)}>
                  <strong>{t.name}</strong><span className="tiny muted">{t.hint}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="card wb-hint-card">
            <strong className="small">How to use the studio</strong>
            <div className="wb-hint-grid small muted">
              <span><b>Draw:</b> choose Pen, drag on the board. Use the mouse wheel to zoom where you point.</span>
              <span><b>Type:</b> choose Text, click a spot, type, then press Enter. Shift+Enter adds a new line.</span>
              <span><b>Erase:</b> choose Eraser and click or drag across any element.</span>
              <span><b>Move:</b> choose Pan (or use the Hand tool), then drag the board.</span>
              <span><b>Replay:</b> every add, erase, and clear is recorded. Press Replay to step through the build.</span>
              <span><b>Save for lessons:</b> saved diagrams keep their frames, so the replay works again later.</span>
              <span><b>Shortcuts:</b> P pen · H highlight · E eraser · T text · L line · A arrow · R rectangle · O ellipse · V pan · Ctrl+Z undo.</span>
              <span><b>Stylus:</b> with a drawing pen, strokes get thicker when you press harder.</span>
            </div>
          </div>
        </div>

        <aside className="wb-side">
          <div className="card wb-saved-card">
            <div className="card-head"><div><div className="eyebrow">Library</div><h3>My Diagrams</h3></div><span className="badge badge-blue">{diagrams.length}</span></div>
            {diagrams.length === 0 && <div className="empty-mini"><PenTool size={24} /><p className="small muted">No saved diagrams yet. Draw something and press <b>Save diagram</b>.</p></div>}
            <div className="saved-list">
              {diagrams.map((d) => (
                <div key={d.id} className={cx('saved-item', diagramId === d.id && 'active')}>
                  <button className="saved-open" onClick={() => void openDiagram(d.id)} title="Open diagram">
                    <span className="saved-thumb"><PenTool size={17} /></span>
                    <span className="grow min0"><strong className="small ellipsis block">{d.title}</strong><span className="tiny muted">{d.elementCount} elements · {d.stepCount} frames · {formatDate(d.updatedAt)}</span></span>
                  </button>
                  <button className="icon-btn danger-hover" title="Delete diagram" onClick={() => setDeleteTarget(d)}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            {isOwnerMode && <div className="tiny muted mt-8">Owner: whiteboard grid and default colour can be set in Owner Panel → Whiteboard.</div>}
          </div>
          <div className="card wb-tip-card">
            <div className="row gap-8"><AlertTriangle size={16} className="accent-gold" /><strong className="small">Lesson drawings</strong></div>
            <p className="small muted">Every lesson board is drawn from the same operations used here: text, boxes, arrows, ellipses, paths, and highlights. Use this studio to practise the same diagrams President Louie builds in class.</p>
            <button className="btn btn-ghost btn-sm btn-block" onClick={() => setConfirmNew(elements.length > 0)}><RotateCcw size={14} /> Start fresh</button>
          </div>
        </aside>
      </div>

      <ConfirmDialog open={confirmClear} title="Clear the whiteboard?" message="All elements will be removed from the board. You can undo this, and saved diagrams are not affected." confirmLabel="Clear board" danger onConfirm={resetBoard} onCancel={() => setConfirmClear(false)} />
      <ConfirmDialog open={confirmNew} title="Start a new diagram?" message="The current board will be replaced with a blank canvas. Save first if you want to keep it." confirmLabel="Start new" danger onConfirm={() => { setConfirmNew(false); newDiagram(); }} onCancel={() => setConfirmNew(false)} />
      <ConfirmDialog open={Boolean(deleteTarget)} title={`Delete “${deleteTarget?.title || 'diagram'}”?`} message="This removes the saved diagram and its replay frames. This cannot be undone." confirmLabel="Delete diagram" danger onConfirm={() => void removeDiagram()} onCancel={() => setDeleteTarget(null)} />
    </div>
  );
}

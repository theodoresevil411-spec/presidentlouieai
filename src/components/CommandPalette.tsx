import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, ArrowRight, CornerDownLeft, BookOpen, Lock, Layers } from 'lucide-react';
import { NAV } from '../lib/navigation';
import { get, cx } from '../lib/api';
import { sfxClose, sfxOpen, sfxSelect } from '../lib/sfx';
import { PACK_TONES } from '../lib/pack-ui';

interface LessonHit {
  id: string; title: string; subtitle?: string; branch: string; branchColor?: string; order: number; difficulty: string; status?: string;
  progress?: { status?: string }; locked?: boolean; concepts?: string[]; track?: string; trackIndex?: number | null;
}
interface PackHit { id: string; title: string; shortTitle?: string; tagline?: string; total?: number; tone?: string; keywords?: string[]; }
interface Hit {
  key: string; kind: 'nav' | 'lesson' | 'pack'; label: string; sub: string; to: string;
  icon?: typeof BookOpen; color?: string; orderLabel?: string; locked?: boolean; state?: any;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [lessons, setLessons] = useState<LessonHit[] | null>(null);
  const [packs, setPacks] = useState<PackHit[] | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = (sound = true) => { if (sound) sfxClose(); onClose(); };

  useEffect(() => {
    if (!open) return;
    setQ(''); setActive(0); sfxOpen();
    const t = window.setTimeout(() => inputRef.current?.focus(), 40);
    if (!lessons) {
      get<{ lessons: LessonHit[] }>('/api/lessons')
        .then((d) => setLessons((d.lessons || []).filter((l) => l.status !== 'draft')))
        .catch(() => setLessons([]));
    }
    if (!packs) {
      get<{ packs: PackHit[] }>('/api/packs')
        .then((d) => setPacks(d.packs || []))
        .catch(() => setPacks([]));
    }
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => { setActive(0); }, [q]);

  const hits = useMemo<Hit[]>(() => {
    const query = q.trim().toLowerCase();
    const navHits: Hit[] = NAV
      .filter((n) => !query || n.label.toLowerCase().includes(query))
      .map((n) => ({ key: `nav-${n.to}`, kind: 'nav', label: n.label, sub: n.desktopTag ? 'Debate tool · desktop features' : 'Page', to: n.to, icon: n.icon }));
    const packHits: Hit[] = (packs || [])
      .filter((p) => !query || `${p.title} ${p.shortTitle || ''} ${p.tagline || ''} ${(p.keywords || []).join(' ')} lesson pack plan`.toLowerCase().includes(query))
      .slice(0, query ? 5 : 4)
      .map((p) => ({
        key: `pack-${p.id}`, kind: 'pack' as const, label: p.title, sub: `Learning pack · ${p.total || 0} lessons · open the plan`,
        to: `/packs/${p.id}`, color: (PACK_TONES[p.tone || 'blue'] || PACK_TONES.blue).color,
      }));
    const rank = (l: LessonHit) => l.locked ? 3 : l.progress?.status === 'learning' ? 0 : l.progress?.status === 'mastered' ? 2 : 1;
    const lessonHits: Hit[] = [...(lessons || [])]
      .sort((a, b) => rank(a) - rank(b) || a.order - b.order)
      .filter((l) => !query || `${l.title} ${l.subtitle || ''} ${l.branch} ${l.difficulty} ${(l.concepts || []).join(' ')}`.toLowerCase().includes(query))
      .slice(0, query ? 9 : 5)
      .map((l) => {
        const isTrack = l.track === 'powerscaling';
        const isMeta = l.track === 'metaphysics';
        const label = isTrack && l.trackIndex ? `PowerScaler ${String(l.trackIndex).padStart(2, '0')}` : isMeta && l.trackIndex ? `Metaphysics ${String(l.trackIndex).padStart(2, '0')}` : `Lesson ${l.order}`;
        return {
          key: `lesson-${l.id}`, kind: 'lesson' as const, label: l.title,
          sub: `${label} · ${l.branch} · ${l.difficulty}${l.locked ? ' · locked (find it on the Teach Map)' : l.progress?.status === 'mastered' ? ' · mastered' : l.progress?.status === 'learning' ? ' · in progress' : ''}`,
          to: l.locked ? '/teachmap' : `/learn/${l.id}`, color: l.branchColor || '#4d8dff',
          orderLabel: isTrack && l.trackIndex ? `P${String(l.trackIndex).padStart(2, '0')}` : isMeta && l.trackIndex ? `MT${String(l.trackIndex).padStart(2, '0')}` : String(l.order).padStart(2, '0'),
          locked: Boolean(l.locked),
          state: l.locked ? { focusLesson: l.id } : undefined,
        };
      });
    return [...navHits, ...packHits, ...lessonHits].slice(0, 20);
  }, [q, lessons, packs]);

  if (!open) return null;

  const go = (hit: Hit | undefined) => {
    if (!hit) return;
    sfxSelect();
    onClose();
    navigate(hit.to, hit.state ? { state: hit.state } : undefined);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (hits.length ? (a + 1) % hits.length : 0)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (hits.length ? (a - 1 + hits.length) % hits.length : 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(hits[active]); }
  };

  return (
    <div className="cmdk-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="cmdk-card" role="dialog" aria-modal="true" aria-label="Quick jump">
        <div className="cmdk-head">
          <Search size={18} />
          <input
            ref={inputRef} className="cmdk-input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKeyDown}
            placeholder="Jump to a lesson, pack, tool, or page…" autoComplete="off" spellCheck={false}
          />
          <kbd className="kbd">Esc</kbd>
        </div>
        <div className="cmdk-list" role="listbox">
          {hits.length === 0 && (
            <div className="cmdk-empty">{lessons === null ? 'Loading lessons…' : <>No matches for “{q}”. Try a topic like “modal”, “powerscaler”, “verdict”, or a tool name.</>}</div>
          )}
          {hits.map((h, i) => {
            const Icon = h.icon;
            return (
              <div
                key={h.key} role="option" aria-selected={i === active}
                className={cx('cmdk-item', i === active && 'active')}
                onMouseEnter={() => setActive(i)} onClick={() => go(h)}
              >
                {h.kind === 'nav'
                  ? <span className="cmdk-ico">{Icon ? <Icon size={16} /> : null}</span>
                  : h.kind === 'pack'
                    ? <span className="cmdk-ico lesson" style={{ color: h.color, borderColor: `${h.color}66` }}><Layers size={15} /></span>
                    : <span className="cmdk-ico lesson" style={{ color: h.color, borderColor: `${h.color}66` }}><BookOpen size={15} /></span>}
                <span className="grow min0"><span className="cmdk-label">{h.label}</span><span className="cmdk-sub">{h.sub}</span></span>
                {h.locked ? <Lock size={13} className="muted" /> : null}
                {h.orderLabel ? <span className="cmdk-order">{h.orderLabel}</span> : null}
                <ArrowRight size={14} className="cmdk-go" />
              </div>
            );
          })}
        </div>
        <div className="cmdk-foot">
          <span><kbd className="kbd">↑</kbd> <kbd className="kbd">↓</kbd> move</span>
          <span><kbd className="kbd">Enter</kbd> open</span>
          <span className="grow" />
          <span><CornerDownLeft size={12} /> {lessons ? `${lessons.length} lessons · ${lessons.filter((l) => !l.locked).length} unlocked` : 'Loading lessons…'}{packs ? ` · ${packs.length} packs` : ''}</span>
        </div>
      </div>
    </div>
  );
}

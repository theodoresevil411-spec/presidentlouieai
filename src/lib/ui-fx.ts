// Global interface effects: hover and click sounds, click ripples, pointer spotlight, and confetti.
// Everything here is cheap, optional, and turns off for reduced-motion users.
import { getUiSoundPrefs, sfxClick, sfxHover, sfxSelect, sfxToggle } from './sfx';

const HOVER_SELECTOR = '.btn, .chip, .nav-item, .tool-tile, .lesson-card, .map-node, .tab, .seg-item, .auth-tab, .mode-btn, .icon-btn, .quiz-opt, .dep-row, .mode-card-row, .settings-toggle, .sidebar-download, .stat-card, .next-lesson-art, .learn-stat, .daily-item, .tool-btn, .cmdk-item, .map-level, .lesson-howto-item';
const PRESS_SELECTOR = '.btn, .icon-btn, .chip, .nav-item, .tool-tile, .lesson-card, .tab, .seg-item, .auth-tab, .mode-btn, .quiz-opt, .dep-row, .mode-card-row, .tool-btn, .sidebar-download, .cmdk-item, .map-level';
const SELECT_SELECTOR = '.chip, .tab, .seg-item, .auth-tab, .mode-btn, .quiz-opt, .cmdk-item, .map-level';
const RIPPLE_SELECTOR = '.btn, .icon-btn, .chip, .tab, .seg-item, .auth-tab, .mode-btn, .tool-tile, .nav-item, .sidebar-download, .quiz-opt, .tool-btn, .cmdk-item, .map-level';
const DISABLED_SELECTOR = 'button:disabled, input:disabled, [aria-disabled="true"], .disabled, .locked';

function isDisabled(el: Element): boolean {
  return Boolean(el.matches(DISABLED_SELECTOR) || el.closest('.nav-item.disabled, .tool-tile.disabled'));
}

function reducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

function spawnRipple(el: HTMLElement, x: number, y: number) {
  if (reducedMotion()) return;
  try {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const size = Math.max(rect.width, rect.height) * 1.7 + 20;
    const ripple = document.createElement('span');
    ripple.className = 'fx-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${x - rect.left - size / 2}px`;
    ripple.style.top = `${y - rect.top - size / 2}px`;
    el.classList.add('fx-ripple-host');
    el.appendChild(ripple);
    window.setTimeout(() => ripple.remove(), 620);
  } catch { /* optional effect */ }
}

let installed = false;

export function installUiFx() {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return;
  installed = true;

  // Ambient layers behind the app: moving aurora glow and a pointer-follow spotlight.
  try {
    if (!document.querySelector('.fx-backdrop')) {
      const back = document.createElement('div');
      back.className = 'fx-backdrop';
      back.setAttribute('aria-hidden', 'true');
      back.innerHTML = '<span></span><span></span><span></span><i></i>';
      document.body.prepend(back);
    }
    if (!document.querySelector('.fx-spotlight')) {
      const spot = document.createElement('div');
      spot.className = 'fx-spotlight';
      spot.setAttribute('aria-hidden', 'true');
      document.body.appendChild(spot);
    }
  } catch { /* optional effect */ }

  let lastHover: Element | null = null;
  let lastHoverAt = 0;

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const target = e.target as Element | null;
    const el = target?.closest?.(HOVER_SELECTOR) || null;
    if (!el || el === lastHover) return;
    const nested = Boolean(lastHover && el !== lastHover && lastHover.contains(el));
    if (isDisabled(el)) { lastHover = el; return; }
    const now = performance.now();
    lastHover = el;
    if (nested || now - lastHoverAt < 45) return;
    lastHoverAt = now;
    if (getUiSoundPrefs().enabled) sfxHover();
  }, true);

  document.addEventListener('pointerout', (e) => {
    if (!lastHover) return;
    const next = e.relatedTarget as Element | null;
    if (next && lastHover.contains(next)) return;
    const from = (e.target as Element | null)?.closest?.(HOVER_SELECTOR) || null;
    if (from === lastHover) lastHover = null;
  }, true);

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const target = e.target as Element | null;
    const el = target?.closest?.(PRESS_SELECTOR) as HTMLElement | null;
    if (!el || isDisabled(el)) return;
    if (getUiSoundPrefs().enabled) {
      if (el.matches(SELECT_SELECTOR)) sfxSelect(); else sfxClick();
    }
    if (el.matches(RIPPLE_SELECTOR)) spawnRipple(el, e.clientX, e.clientY);
  }, true);

  document.addEventListener('change', (e) => {
    const target = e.target as HTMLElement | null;
    if (!target || !getUiSoundPrefs().enabled) return;
    if (target instanceof HTMLInputElement && target.type === 'checkbox') sfxToggle(target.checked);
    else if (target instanceof HTMLSelectElement) sfxSelect();
  }, true);

  // Pointer spotlight: one style write per animation frame, desktop pointers only.
  let px = 0, py = 0, raf = 0;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    px = e.clientX; py = e.clientY;
    if (raf) return;
    raf = window.requestAnimationFrame(() => {
      raf = 0;
      document.documentElement.style.setProperty('--fx-mx', `${px}px`);
      document.documentElement.style.setProperty('--fx-my', `${py}px`);
      document.body.classList.add('fx-has-pointer');
    });
  }, { passive: true });
}

/** A short burst of celebratory paper pieces for mastered lessons. */
export function fireConfetti(count = 96) {
  if (typeof document === 'undefined' || reducedMotion()) return;
  try {
    const host = document.createElement('div');
    host.className = 'fx-confetti';
    host.setAttribute('aria-hidden', 'true');
    const colors = ['#ff4d5a', '#f2c14e', '#4d8dff', '#42d392', '#a78bfa', '#46d9e8', '#ffffff'];
    const cx = window.innerWidth / 2;
    const cy = Math.max(130, window.innerHeight * 0.32);
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('i');
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.7;
      const dist = 90 + Math.random() * Math.min(window.innerWidth * 0.42, 470);
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist * 0.62 - 150;
      piece.style.setProperty('--dx', `${dx.toFixed(0)}px`);
      piece.style.setProperty('--dy', `${dy.toFixed(0)}px`);
      piece.style.setProperty('--rot', `${Math.round(Math.random() * 900 - 450)}deg`);
      piece.style.setProperty('--dur', `${(1.25 + Math.random() * 1.05).toFixed(2)}s`);
      piece.style.setProperty('--delay', `${(Math.random() * 0.14).toFixed(2)}s`);
      piece.style.left = `${cx}px`;
      piece.style.top = `${cy}px`;
      piece.style.background = colors[i % colors.length];
      piece.style.width = `${5 + Math.random() * 7}px`;
      piece.style.height = `${9 + Math.random() * 10}px`;
      piece.style.borderRadius = Math.random() > 0.6 ? '50%' : '2px';
      host.appendChild(piece);
    }
    document.body.appendChild(host);
    window.setTimeout(() => host.remove(), 3600);
  } catch { /* optional effect */ }
}

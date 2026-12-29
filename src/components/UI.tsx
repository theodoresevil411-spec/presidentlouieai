import { ReactNode, useEffect } from 'react';
import { cx } from '../lib/api';

export function Spinner({ size = 18, label }: { size?: number; label?: string }) {
  return <span className="spinner-wrap"><span className="spinner" style={{ width: size, height: size }} />{label && <span className="muted">{label}</span>}</span>;
}
export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <div className="loading-block"><Spinner size={26} /><span>{label}</span></div>;
}
export function ErrorBox({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  if (!children) return null;
  return <div className="error-box" role="alert"><span className="error-icon">!</span><div className="grow">{children}</div>{onRetry && <button className="btn btn-sm btn-ghost" onClick={onRetry}>Retry</button>}</div>;
}
export function EmptyState({ icon = '◈', title, children, action }: { icon?: string; title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h3>{title}</h3>{children && <div className="muted">{children}</div>}{action && <div className="mt-12">{action}</div>}</div>;
}
export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div className="grow">
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {subtitle && <p className="page-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
export function Badge({ children, tone = 'blue', className = '' }: { children: ReactNode; tone?: 'blue' | 'red' | 'gold' | 'green' | 'gray' | 'purple'; className?: string }) {
  return <span className={cx('badge', `badge-${tone}`, className)}>{children}</span>;
}
export function ProgressBar({ value, tone = 'blue', height = 8 }: { value: number; tone?: 'blue' | 'red' | 'gold' | 'green'; height?: number }) {
  const v = Math.max(0, Math.min(100, Math.round(value || 0)));
  return <div className="progress-track" style={{ height }}><div className={`progress-fill tone-${tone}`} style={{ width: `${v}%` }} /></div>;
}
export function StatCard({ label, value, sub, tone = 'blue', icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'blue' | 'red' | 'gold' | 'green'; icon?: ReactNode }) {
  return <div className={`stat-card tone-border-${tone}`}><div className="stat-top"><span className="stat-label">{label}</span>{icon && <span className="stat-icon">{icon}</span>}</div><div className="stat-value">{value}</div>{sub && <div className="stat-sub">{sub}</div>}</div>;
}
export function Segmented<T extends string>({ options, value, onChange, size = 'md', className = '' }: { options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[]; value: T; onChange: (v: T) => void; size?: 'sm' | 'md'; className?: string }) {
  return (
    <div className={cx('segmented', `seg-${size}`, className)} role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} title={o.title} disabled={o.disabled} className={cx('seg-item', value === o.value && 'active')} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
export function Modal({ open, onClose, title, children, footer, wide = false }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={cx('modal-card', wide && 'modal-wide')} role="dialog" aria-modal="true">
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close">✕</button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, busy = false, onConfirm, onCancel, children }: { open: boolean; title: string; message?: ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void; children?: ReactNode }) {
  return (
    <Modal open={open} onClose={busy ? () => {} : onCancel} title={title} footer={<><button className="btn btn-ghost" onClick={onCancel} disabled={busy}>{cancelLabel}</button><button className={cx('btn', danger ? 'btn-danger' : 'btn-primary')} onClick={onConfirm} disabled={busy}>{busy ? <Spinner size={15} /> : null}{confirmLabel}</button></>}>
      {message && <p className="confirm-msg">{message}</p>}{children}
    </Modal>
  );
}
export function ScoreRing({ score, size = 96, label = 'Score', max = 100 }: { score: number; size?: number; label?: string; max?: number }) {
  const pct = Math.max(0, Math.min(1, (score || 0) / max));
  const r = 40, c = 2 * Math.PI * r; const stroke = score >= 80 ? '#42d392' : score >= 60 ? '#f2c14e' : '#ff4d5a';
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size}><circle cx="50" cy="50" r={r} fill="none" stroke="rgba(120,160,255,.14)" strokeWidth="8" /><circle cx="50" cy="50" r={r} fill="none" stroke={stroke} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 50 50)" /></svg>
      <div className="score-ring-center"><strong>{Math.round(score || 0)}</strong><span>{label}</span></div>
    </div>
  );
}
export function Field({ label, hint, children, required }: { label: string; hint?: ReactNode; children: ReactNode; required?: boolean }) {
  return <label className="field"><span className="field-label">{label}{required && <span className="req"> *</span>}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}
export function DesktopNotice({ feature, children }: { feature: string; children?: ReactNode }) {
  return (
    <div className="desktop-notice">
      <div className="desktop-notice-icon">🖥</div>
      <div><strong>{feature} is available in the desktop app only.</strong><div className="muted small">{children || 'Screen sharing, system audio capture, live debate listening, and the floating assistant need the installed desktop application. All accounts, lessons, progress, analysis, and history are shared with the website.'}</div></div>
    </div>
  );
}
export function LockBanner({ children }: { children: ReactNode }) {
  return <div className="lock-banner"><span>🔒</span><div>{children}</div></div>;
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return <div className="tabs">{tabs.map((t) => <button key={t.value} className={cx('tab', value === t.value && 'active')} onClick={() => onChange(t.value)}>{t.label}</button>)}</div>;
}

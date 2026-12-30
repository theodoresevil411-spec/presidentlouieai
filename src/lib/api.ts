export class ApiError extends Error {
  status: number;
  data: any;
  constructor(message: string, status: number, data?: any) { super(message); this.name = 'ApiError'; this.status = status; this.data = data; }
}

export async function api<T = any>(path: string, options: RequestInit & { raw?: boolean } = {}): Promise<T> {
  const { raw, ...init } = options;
  const headers: Record<string, string> = { ...(init.headers as Record<string, string> || {}) };
  let body = init.body;
  if (body && !(body instanceof FormData) && typeof body !== 'string') {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  } else if (typeof body === 'string' && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(path, { ...init, body, headers, credentials: 'include' });
  } catch {
    throw new ApiError('Cannot reach the server. Check that President Louie AI is running.', 0);
  }
  if (res.status === 401 && !path.startsWith('/api/auth/') && !path.includes('/assistant/chat')) {
    window.dispatchEvent(new CustomEvent('louie:unauthorized'));
  }
  if (raw) {
    if (!res.ok) { const data = await res.json().catch(() => ({})); throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data); }
    return (await res.text()) as unknown as T;
  }
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new ApiError(typeof data === 'object' && data?.error ? data.error : `Request failed (${res.status})`, res.status, data);
  return data as T;
}

export function get<T = any>(path: string): Promise<T> { return api<T>(path); }
export function post<T = any>(path: string, body: any = {}): Promise<T> { return api<T>(path, { method: 'POST', body }); }
export function put<T = any>(path: string, body: any = {}): Promise<T> { return api<T>(path, { method: 'PUT', body }); }
export function patch<T = any>(path: string, body: any = {}): Promise<T> { return api<T>(path, { method: 'PATCH', body }); }
export function del<T = any>(path: string, body?: any): Promise<T> { return api<T>(path, { method: 'DELETE', body }); }

export function formatDate(iso?: string, withTime = false) {
  if (!iso) return '—';
  const d = new Date(iso.endsWith('Z') || iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}) });
}
export function timeAgo(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso.endsWith('Z') || iso.includes('T') ? iso : `${iso.replace(' ', 'T')}Z`);
  const s = Math.max(1, Math.floor((Date.now() - d.getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`;
  return formatDate(iso);
}
export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export function copyText(text: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
  return Promise.resolve(fallbackCopy(text));
}
function fallbackCopy(text: string) {
  const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove();
}
export function cx(...parts: (string | false | null | undefined)[]) { return parts.filter(Boolean).join(' '); }
export function difficultyColor(d: string) { return d === 'beginner' ? '#42d392' : d === 'intermediate' ? '#f2c14e' : '#ff4d5a'; }
export function engineLabel(engine?: string) {
  if (!engine || engine === 'local') return 'Local Reasoning Engine';
  if (engine.startsWith('ollama:')) return `Ollama · ${engine.split(':')[1]}`;
  return engine.replace(':', ' · ');
}

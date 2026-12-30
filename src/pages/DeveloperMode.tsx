import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Terminal, Activity, Server, FileWarning, Gauge, Cpu, MessageSquareCode, PenTool, BarChart3, SlidersHorizontal, Eye, Bug, RefreshCw, Play, Trash2, CheckCircle2, XCircle, AlertTriangle, Database, HardDrive, Clock, ShieldCheck, Copy, Download, ExternalLink, Zap, Layers, Monitor, BookOpen, Crown, Wifi, WifiOff, ListChecks, Save, X, Info, Hash,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, put, api, cx, formatDate, timeAgo, engineLabel, copyText } from '../lib/api';
import { WBElement } from '../types';
import { applyOps, normalizeOps } from '../lib/whiteboard';
import { LouieCharacter } from '../components/LouieCharacter';
import { BrandTitle } from '../components/Logo';
import { Badge, ConfirmDialog, EmptyState, ErrorBox, Field, Loading, PageHeader, ProgressBar, ScoreRing, Segmented, Spinner, StatCard, Tabs } from '../components/UI';

const TABS = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'health', label: 'API Status', icon: Server },
  { id: 'logs', label: 'Error Logs', icon: FileWarning },
  { id: 'performance', label: 'Performance', icon: Gauge },
  { id: 'ai', label: 'AI Test Lab', icon: Cpu },
  { id: 'prompts', label: 'Prompts', icon: MessageSquareCode },
  { id: 'sync', label: 'Whiteboard Sync', icon: PenTool },
  { id: 'usage', label: 'Usage', icon: BarChart3 },
  { id: 'flags', label: 'Feature Flags', icon: SlidersHorizontal },
  { id: 'previews', label: 'UI Previews', icon: Eye },
  { id: 'console', label: 'Debug Console', icon: Bug },
];
const FLAG_LABELS: Record<string, string> = { aiEnhancement: 'AI Enhancement', practiceArena: 'Practice Arena', responseGenerator: 'Response Generator', liveListener: 'Live Debate Listener', floatingAssistant: 'Floating Assistant', experimentalWhiteboard: 'Experimental Whiteboard (reserved)' };
const memMb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

export function DeveloperMode() {
  const { config } = useApp();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab')! : 'overview';
  return (
    <div className="page-content dev-page">
      <PageHeader eyebrow="Owner-Only Technical Environment" title="Developer Mode" subtitle="Diagnostics, server and database health, API connectivity, logs, performance, AI response testing, prompt and model configuration, usage, whiteboard synchronization, feature flags, UI previews, and a safe debug console." actions={<Badge tone="purple"><Terminal size={13} /> v{config?.version || '1.0.0'} · DEVELOPER</Badge>} />
      <div className="card owner-tabs-card"><Tabs value={tab} onChange={(t) => setParams({ tab: t })} tabs={TABS.map((t) => ({ value: t.id, label: <><t.icon size={14} /> {t.label}</> }))} /></div>
      {tab === 'overview' && <OverviewTab />}
      {tab === 'health' && <HealthTab />}
      {tab === 'logs' && <LogsTab />}
      {tab === 'performance' && <PerformanceTab />}
      {tab === 'ai' && <AiTestTab />}
      {tab === 'prompts' && <PromptsTab />}
      {tab === 'sync' && <SyncTab />}
      {tab === 'usage' && <UsageTab />}
      {tab === 'flags' && <FlagsTab />}
      {tab === 'previews' && <PreviewsTab />}
      {tab === 'console' && <ConsoleTab />}
    </div>
  );
}

function OverviewTab() {
  const { toast, refreshConfig } = useApp();
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError('');
    try { setD(await get('/api/dev/overview')); } catch (e: any) { setError(e.message || 'Could not load developer overview.'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const backup = async () => {
    setBusy(true);
    try { const r = await post('/api/dev/backup', {}); toast(r.message || 'Backup created.', 'success'); await load(); }
    catch (e: any) { toast(e.message || 'Backup failed.', 'error'); } finally { setBusy(false); }
  };
  if (loading) return <Loading label="Collecting diagnostics…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="dev-tab-body">
      <div className="stats-grid">
        <StatCard label="Server Uptime" value={`${Math.floor((d.runtime?.uptimeSec || 0) / 60)}m`} sub={`Node ${d.runtime?.node} · ${d.runtime?.platform}/${d.runtime?.arch}`} tone="blue" icon={<Server size={18} />} />
        <StatCard label="Requests Served" value={d.metrics?.requests || 0} sub={`${d.metrics?.errors || 0} errors · avg ${d.metrics?.avgResponseMs || 0} ms`} tone="green" icon={<Activity size={18} />} />
        <StatCard label="App Memory" value={`${d.runtime?.appMemoryMb || 0} MB`} sub={`${d.runtime?.heapUsedMb || 0} MB heap · ${d.runtime?.cpuCount || 0} CPUs`} tone="gold" icon={<Cpu size={18} />} />
        <StatCard label="Errors (24h)" value={d.errors?.last24h || 0} sub={`${d.errors?.warnings || 0} warnings · ${d.errors?.total || 0} total logged`} tone="red" icon={<FileWarning size={18} />} />
      </div>
      <div className="analysis-grid two">
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><Server size={12} /> Runtime & version</div><h3>Server process</h3></div><button className="btn btn-ghost btn-sm" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button></div>
          <div className="snap-row"><span className="small muted">Application version</span><strong className="small">{d.version}</strong></div>
          <div className="snap-row"><span className="small muted">Node.js</span><strong className="small">{d.runtime?.node}</strong></div>
          <div className="snap-row"><span className="small muted">Platform</span><strong className="small">{d.runtime?.platform} / {d.runtime?.arch}</strong></div>
          <div className="snap-row"><span className="small muted">Process ID</span><strong className="small">{d.runtime?.pid}</strong></div>
          <div className="snap-row"><span className="small muted">CPU cores / load</span><strong className="small">{d.runtime?.cpuCount} · {(d.runtime?.loadAvg || []).join(' / ')}</strong></div>
          <div className="snap-row"><span className="small muted">System memory</span><strong className="small">{memMb(d.runtime?.freeMem || 0)} free of {memMb(d.runtime?.totalMem || 0)}</strong></div>
          <div className="snap-row"><span className="small muted">Heap used</span><strong className="small">{d.runtime?.heapUsedMb} MB</strong></div>
        </div>
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><Layers size={12} /> Deployment & database</div><h3>Environment</h3></div><Badge tone={d.deployment?.production ? 'green' : 'gold'}>{d.deployment?.production ? 'PRODUCTION BUILD' : 'DEVELOPMENT / LOCAL'}</Badge></div>
          <div className="snap-row"><span className="small muted">Deployment mode</span><strong className="small">{d.deployment?.mode}</strong></div>
          <div className="snap-row"><span className="small muted">Port</span><strong className="small">{d.deployment?.port}</strong></div>
          <div className="snap-row"><span className="small muted">Desktop shell detected</span><strong className="small">{d.deployment?.desktopShell ? 'Yes (Electron)' : 'No (browser)'}</strong></div>
          <div className="snap-row"><span className="small muted">Public URL</span><strong className="small">{d.deployment?.publicUrl || 'local only'}</strong></div>
          <div className="snap-row"><span className="small muted">Build / start time</span><strong className="small">{formatDate(d.deployment?.buildTime, true)}</strong></div>
          <div className="snap-row"><span className="small muted">SQLite health</span><strong className="small">{d.database?.ok ? <span className="accent-green">OK · {d.database?.latencyMs} ms</span> : 'FAILED'}</strong></div>
          <div className="snap-row"><span className="small muted">Database size</span><strong className="small">{((d.database?.sizeBytes || 0) / 1024).toFixed(1)} KB · {d.database?.tables} tables</strong></div>
          <div className="snap-row"><span className="small muted">Rows</span><strong className="small">{d.database?.users} users · {d.database?.lessons} lessons · {d.database?.progress} progress · {d.database?.debates} debates</strong></div>
        </div>
      </div>
      <div className="analysis-grid three">
        <div className="card">
          <div className="eyebrow"><Cpu size={12} /> AI configuration</div>
          <div className="snap-row"><span className="small muted">State</span><Badge tone={d.ai?.enabled ? 'green' : 'gold'}>{d.ai?.enabled ? 'ENABLED' : 'FALLBACK'}</Badge></div>
          <div className="snap-row"><span className="small muted">Provider</span><strong className="small">{d.ai?.provider}</strong></div>
          <div className="snap-row"><span className="small muted">Model</span><strong className="small">{d.ai?.model}</strong></div>
          <div className="snap-row"><span className="small muted">API key</span><strong className="small">{d.ai?.apiKeyHidden ? (d.ai?.hasKey ? 'Stored & hidden' : 'None needed') : 'Hidden'}</strong></div>
          <div className="tiny muted mt-8">Secrets are never exposed. Test the model in AI Test Lab.</div>
        </div>
        <div className="card">
          <div className="eyebrow"><ShieldCheck size={12} /> Speech-to-text & features</div>
          <div className="snap-row"><span className="small muted">STT engine</span><strong className="small">{d.stt?.engine || '—'}</strong></div>
          <div className="snap-row"><span className="small muted">Available</span><Badge tone={d.stt?.available ? 'green' : 'red'}>{d.stt?.available ? 'READY' : 'UNAVAILABLE'}</Badge></div>
          <div className="snap-row"><span className="small muted">Local fallback</span><strong className="small">{d.stt?.localFallback ? 'Yes' : 'No'}</strong></div>
          <div className="tiny muted">{d.stt?.note}</div>
          <div className="concept-tags mt-8">{Object.entries(d.features || {}).map(([k, v]) => <span key={k} className={cx('tag', v ? '' : 'tag-off')}>{k}: {v ? 'on' : 'off'}</span>)}</div>
        </div>
        <div className="card">
          <div className="eyebrow"><Database size={12} /> Backups & quick actions</div>
          <div className="snap-row"><span className="small muted">Recent backups</span><strong className="small">{(d.backups || []).length}</strong></div>
          {(d.backups || []).slice(0, 3).map((b: any) => <div key={b.filename} className="tiny muted">{b.filename} · {(b.size / 1024).toFixed(0)} KB</div>)}
          <div className="row gap-8 wrap mt-12"><button className="btn btn-primary btn-sm" onClick={() => void backup()} disabled={busy}>{busy ? <Spinner size={14} /> : <Database size={14} />} Create backup</button><button className="btn btn-ghost btn-sm" onClick={() => { void refreshConfig(); void load(); }}><RefreshCw size={14} /> Refresh</button></div>
          <div className="tiny muted mt-8">Debug console and feature flags are in their own tabs.</div>
        </div>
      </div>
    </div>
  );
}

function HealthTab() {
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try { setD(await get('/api/dev/api-status')); } catch (e: any) { setError(e.message || 'Could not probe API status.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  if (loading) return <Loading label="Probing every subsystem…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="dev-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><Wifi size={12} /> API connectivity & service health</div><h3>Live subsystem probes</h3><p className="muted small">Checked at {formatDate(d.checkedAt, true)}. Each probe performs a real operation.</p></div><div className="row gap-8"><Badge tone={d.ok ? 'green' : 'gold'}>{d.ok ? 'ALL SYSTEMS GO' : 'DEGRADED'}</Badge><button className="btn btn-ghost btn-sm" onClick={() => void load()}><RefreshCw size={14} /> Re-run probes</button></div></div>
        <div className="health-checks">
          {(d.checks || []).map((c: any) => (
            <div key={c.id} className={cx('health-check', c.ok ? 'ok' : 'bad')}>
              <span className="health-ico">{c.ok ? <CheckCircle2 size={20} /> : <XCircle size={20} />}</span>
              <div className="grow"><strong className="small">{c.name}</strong><div className="tiny muted">{c.detail}</div></div>
              {typeof c.latencyMs === 'number' && <Badge tone="gray">{c.latencyMs} ms</Badge>}
              <Badge tone={c.ok ? 'green' : 'red'}>{c.ok ? 'PASS' : 'FAIL'}</Badge>
            </div>
          ))}
        </div>
        <div className="tiny muted mt-12"><ShieldCheck size={12} /> Probes never reveal API keys or password hashes. The AI probe contacts the configured provider; a failure here does not disable local reasoning.</div>
      </div>
    </div>
  );
}

function LogsTab() {
  const { toast } = useApp();
  const [logs, setLogs] = useState<any[]>([]);
  const [level, setLevel] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const load = async () => {
    setError('');
    try { setLoading(true); const d = await get(`/api/dev/logs?level=${level}&limit=150`); setLogs(d.logs || []); } catch (e: any) { setError(e.message || 'Could not load logs.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [level]);
  const clear = async () => {
    setConfirmClear(false);
    try { await api('/api/dev/logs', { method: 'DELETE', body: JSON.stringify({ confirm: true }), headers: { 'Content-Type': 'application/json' } }); toast('Error logs cleared.', 'success'); void load(); }
    catch (e: any) { toast(e.message || 'Could not clear logs.', 'error'); }
  };
  const copyAll = () => { void copyText(logs.map((l) => `[${formatDate(l.createdAt, true)}] ${String(l.level).toUpperCase()} ${l.source}: ${l.message}${l.stack ? `\n${l.stack}` : ''}`).join('\n\n')); toast('Logs copied.', 'success'); };
  if (loading && !logs.length) return <Loading label="Reading logs…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="dev-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><FileWarning size={12} /> Error logs</div><h3>Server-side issues</h3></div><div className="row gap-6 wrap"><Segmented size="sm" value={level} onChange={setLevel} options={[{ value: 'all', label: 'All' }, { value: 'error', label: 'Errors' }, { value: 'warn', label: 'Warnings' }, { value: 'info', label: 'Info' }]} /><button className="btn btn-ghost btn-sm" onClick={() => void load()}><RefreshCw size={14} /> Refresh</button><button className="btn btn-ghost btn-sm" onClick={copyAll} disabled={!logs.length}><Copy size={14} /> Copy</button><button className="btn btn-ghost btn-sm danger-hover" onClick={() => setConfirmClear(true)} disabled={!logs.length}><Trash2 size={14} /> Clear…</button></div></div>
        {logs.length === 0 ? <EmptyState icon="✅" title="No logs at this level">Nothing has gone wrong here. Errors and warnings from the server, AI calls, and routes will appear in this list.</EmptyState> : (
          <div className="log-list">
            {logs.map((l) => (
              <div key={l.id} className={cx('log-row', `log-${l.level}`)}>
                <button className="log-main" onClick={() => setExpanded((x) => x === l.id ? null : l.id)}>
                  <Badge tone={l.level === 'error' ? 'red' : l.level === 'warn' ? 'gold' : 'blue'}>{String(l.level).toUpperCase()}</Badge>
                  <span className="tiny muted log-source">{l.source}</span>
                  <span className="small grow">{l.message}</span>
                  <span className="tiny muted nowrap">{timeAgo(l.createdAt)}</span>
                </button>
                {expanded === l.id && <div className="log-detail"><div className="tiny muted">{formatDate(l.createdAt, true)} · {l.source}</div>{l.stack && <pre>{l.stack}</pre>}{!l.stack && <div className="tiny muted">No stack trace stored for this entry.</div>}</div>}
              </div>
            ))}
          </div>
        )}
        <div className="tiny muted mt-8">Logs show the newest 150 entries for the selected level. Message content is truncated for safety; secrets are never logged.</div>
      </div>
      <ConfirmDialog open={confirmClear} title="Clear all error logs?" message="All logged errors, warnings, and info entries will be deleted permanently. This is a destructive action and cannot be undone." confirmLabel="Clear logs" danger onConfirm={() => void clear()} onCancel={() => setConfirmClear(false)} />
    </div>
  );
}

function PerformanceTab() {
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setD(await get('/api/dev/performance')); } catch (e: any) { setError(e.message || 'Could not load performance metrics.'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (loading) return <Loading label="Sampling performance…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const mem = d.memory || {};
  return (
    <div className="dev-tab-body">
      <div className="stats-grid">
        <StatCard label="Event Loop Delay" value={`${d.eventLoopDelayMs} ms`} sub="Lower is smoother. Sampled over 4 ticks." tone={d.eventLoopDelayMs < 20 ? 'green' : 'red'} icon={<Gauge size={18} />} />
        <StatCard label="RSS Memory" value={`${mem.rssMb} MB`} sub={`Heap ${mem.heapUsedMb} / ${mem.heapTotalMb} MB`} tone="blue" icon={<Cpu size={18} />} />
        <StatCard label="Requests" value={d.requests?.total || 0} sub={`${d.requests?.errors || 0} errors · avg ${d.requests?.avgMs || 0} ms`} tone="gold" icon={<Activity size={18} />} />
        <StatCard label="AI 24h" value={d.ai24h?.calls || 0} sub={`${d.ai24h?.success || 0} ok · avg ${d.ai24h?.avgLatencyMs || 0} ms`} tone="green" icon={<Zap size={18} />} />
      </div>
      <div className="analysis-grid two">
        <div className="card">
          <div className="card-head"><div><div className="eyebrow">Memory & runtime</div><h3>Process resources</h3></div><button className="btn btn-ghost btn-sm" onClick={() => { setLoading(true); void load(); }}><RefreshCw size={14} /> Re-sample</button></div>
          <div className="snap-row"><span className="small muted">Resident memory</span><strong className="small">{mem.rssMb} MB</strong></div>
          <div className="snap-row"><span className="small muted">Heap used / total</span><strong className="small">{mem.heapUsedMb} / {mem.heapTotalMb} MB</strong></div>
          <div className="snap-row"><span className="small muted">External memory</span><strong className="small">{mem.externalMb} MB</strong></div>
          <div className="snap-row"><span className="small muted">System memory free</span><strong className="small">{mem.systemFreeMb} MB</strong></div>
          <div className="snap-row"><span className="small muted">CPU load average</span><strong className="small">{(d.cpuLoad || []).join(' / ')}</strong></div>
          <div className="snap-row"><span className="small muted">Uptime</span><strong className="small">{Math.floor((d.uptimeSec || 0) / 60)} minutes</strong></div>
          <div className="snap-row"><span className="small muted">SQLite latency / size</span><strong className="small">{d.database?.latencyMs} ms · {((d.database?.sizeBytes || 0) / 1024).toFixed(1)} KB</strong></div>
          <div className="tiny muted mt-8">Captured {formatDate(d.capturedAt, true)}. Values are point-in-time samples.</div>
        </div>
        <div className="card">
          <div className="card-head"><div><div className="eyebrow">Route hot spots</div><h3>Requests by path</h3></div><span className="tiny muted">Since server start</span></div>
          {(d.requests?.topPaths || []).length === 0 ? <p className="muted small">No API requests have been recorded yet.</p> : (
            <div className="table-scroll"><table className="data-table compact"><thead><tr><th>Path</th><th>Hits</th><th>Avg ms</th><th>Errors</th></tr></thead><tbody>{d.requests.topPaths.map((p: any) => <tr key={p.path}><td className="mono tiny">{p.path}</td><td>{p.hits}</td><td>{p.avgMs} ms</td><td>{p.errors || 0}</td></tr>)}</tbody></table></div>
          )}
        </div>
      </div>
    </div>
  );
}

function AiTestTab() {
  const { config, toast } = useApp();
  const [prompt, setPrompt] = useState('Reply with exactly: PRESIDENT LOUIE AI ONLINE');
  const [system, setSystem] = useState('');
  const [temperature, setTemperature] = useState(0.4);
  const [maxTokens, setMaxTokens] = useState(160);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const run = async () => {
    if (!prompt.trim()) { setError('Enter a test prompt.'); return; }
    setBusy(true); setError(''); setResult(null);
    try { const r = await post('/api/dev/ai-test', { prompt, system, temperature, maxTokens }); setResult(r); } catch (e: any) { setError(e.message || 'AI test failed.'); } finally { setBusy(false); }
  };
  return (
    <div className="dev-tab-body">
      <div className="ai-layout">
        <div className="card">
          <div className="card-head"><div><div className="eyebrow"><Cpu size={12} /> AI response testing</div><h3>Send a raw prompt to the model</h3></div><Badge tone={config?.ai?.enabled && config?.ai?.available ? 'green' : 'gold'}>{config?.ai?.enabled && config?.ai?.available ? `${config?.ai?.provider} · ${config?.ai?.model}` : `Local fallback${config?.ai?.provider ? ` (${config.ai.provider} unreachable)` : ''}`}</Badge></div>
          <Field label="Test prompt" required><textarea className="input" rows={4} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></Field>
          <Field label="System prompt (optional)"><textarea className="input" rows={2} value={system} onChange={(e) => setSystem(e.target.value)} placeholder="Override the system instruction for this test only." /></Field>
          <div className="form-row two">
            <Field label="Temperature"><input className="input" type="number" min={0} max={1.5} step={0.05} value={temperature} onChange={(e) => setTemperature(Number(e.target.value))} /></Field>
            <Field label="Max tokens"><input className="input" type="number" min={16} max={1024} step={16} value={maxTokens} onChange={(e) => setMaxTokens(Number(e.target.value))} /></Field>
          </div>
          <div className="row gap-8 wrap"><button className="btn btn-primary" onClick={() => void run()} disabled={busy}>{busy ? <Spinner size={15} /> : <Play size={15} />} {busy ? 'Waiting for model…' : 'Run AI test'}</button><button className="btn btn-ghost" onClick={() => { setSystem(''); setTemperature(0.4); setMaxTokens(160); setResult(null); setError(''); }}>Reset options</button></div>
          {error && <ErrorBox>{error}</ErrorBox>}
        </div>
        <div className="card">
          <div className="card-head"><div><div className="eyebrow">Response</div><h3>Raw model output</h3></div>{result && <Badge tone="purple">{engineLabel(result.engine)}</Badge>}</div>
          {!result && !busy && <EmptyState icon="🧪" title="No test run yet">Send a prompt to verify that the configured provider and model respond. Failures fall back to local reasoning in normal app features.</EmptyState>}
          {busy && <div className="loading-block"><Spinner size={24} /><span>Model is generating a reply…</span></div>}
          {result && (
            <div className="ai-test-result">
              <div className="row gap-8 wrap"><Badge tone="green">SUCCESS</Badge><span className="tiny muted">{result.provider} · {result.model}</span><span className="tiny muted">{result.latencyMs} ms</span><button className="icon-btn" title="Copy output" onClick={() => { void copyText(result.output || ''); toast('Output copied.', 'success'); }}><Copy size={14} /></button></div>
              <pre className="output-pre">{result.output}</pre>
              <div className="tiny muted">Elapsed: {result.latencyMs} ms. Engine: {result.engine}. This test is logged to AI usage.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PromptsTab() {
  const { toast } = useApp();
  const [prompts, setPrompts] = useState<Record<string, string>>({});
  const [labels, setLabels] = useState<string[]>([]);
  const [original, setOriginal] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const load = async () => {
    setError('');
    try { const d = await get('/api/dev/prompts'); setPrompts(d.prompts || {}); setOriginal(d.prompts || {}); setLabels(d.labels || Object.keys(d.prompts || {})); }
    catch (e: any) { setError(e.message || 'Could not load prompts.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => {
    setSaving(true);
    try { const d = await put('/api/dev/prompts', { prompts }); setPrompts(d.prompts); setOriginal(d.prompts); toast(d.message || 'Prompt configuration saved.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not save prompts.', 'error'); } finally { setSaving(false); }
  };
  const dirty = useMemo(() => JSON.stringify(prompts) !== JSON.stringify(original), [prompts, original]);
  if (loading) return <Loading label="Loading prompts…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const desc: Record<string, string> = { professor: 'Lesson professor and step explanations.', assistant: 'Home chat and Floating Louie.', analyzer: 'Argument analysis JSON report.', generator: 'Rebuttal and Speed Blitz generation.', scoring: '10-category debate scoring.', opponent: 'Practice Arena opponents.' };
  return (
    <div className="dev-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><MessageSquareCode size={12} /> Prompt configuration</div><h3>System prompts for every AI task</h3><p className="muted small">Prompts are sent with each AI request. The local reasoning engine does not use prompts, so the app still works when AI is off. JSON tasks must still request valid JSON in their output shape.</p></div><Badge tone={dirty ? 'gold' : 'green'}>{dirty ? 'UNSAVED CHANGES' : 'SAVED'}</Badge></div>
        <div className="prompt-grid">
          {labels.map((key) => (
            <div key={key} className="prompt-card">
              <div className="between row"><div><strong className="small">{key}</strong><span className="tiny muted"> · {desc[key] || 'AI task'}</span></div><span className="tiny muted">{prompts[key]?.length || 0} chars</span></div>
              <textarea className="input code-input" rows={5} value={prompts[key] || ''} onChange={(e) => setPrompts((p) => ({ ...p, [key]: e.target.value }))} />
            </div>
          ))}
        </div>
        <div className="row gap-8 wrap sticky-save"><button className="btn btn-primary" onClick={() => void save()} disabled={saving || !dirty}>{saving ? <Spinner size={15} /> : <Save size={15} />} Save prompts</button><button className="btn btn-ghost" onClick={() => setPrompts(original)} disabled={!dirty}>Discard changes</button><span className="tiny muted grow">Changes apply to the next AI request. Saved prompts are stored server-side, never in browser storage.</span></div>
      </div>
    </div>
  );
}

function SyncTab() {
  const { toast } = useApp();
  const [test, setTest] = useState<any>(null);
  const [applied, setApplied] = useState<WBElement[]>([]);
  const [stepDone, setStepDone] = useState(0);
  const [clientChecksum, setClientChecksum] = useState('');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true); setError(''); setResult(null); setClientChecksum(''); setApplied([]); setStepDone(0);
    try { setTest(await get('/api/dev/whiteboard-sync-test')); } catch (e: any) { setError(e.message || 'Could not load the sync test.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const applyStep = () => {
    if (!test?.steps) return;
    const next = [...applied];
    const step = test.steps[stepDone];
    if (!step) return;
    const elements = applyOps(next, normalizeOps(step.ops));
    setApplied(elements); setStepDone((n) => n + 1);
  };
  const applyAll = () => { if (!test?.steps) return; let els: WBElement[] = []; for (const s of test.steps) els = applyOps(els, normalizeOps(s.ops)); setApplied(els); setStepDone(test.steps.length); };
  const runCheck = async () => {
    if (!test?.steps) return;
    setBusy(true); setError('');
    try {
      // Apply every step locally, then hash the canonical sync payload exactly like the server.
      let els: WBElement[] = []; for (const s of test.steps) els = applyOps(els, normalizeOps(s.ops)); setApplied(els); setStepDone(test.steps.length);
      const canonical = els.map((e) => ({ id: e.id, type: e.type, x: e.x ?? null, y: e.y ?? null, text: e.text ?? null }));
      const bytes = new TextEncoder().encode(JSON.stringify(canonical));
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
      setClientChecksum(hex);
      const r = await post('/api/dev/whiteboard-sync-test', { steps: test.steps, clientChecksum: hex });
      setResult(r); toast(r.passed ? 'Drawing synchronization test PASSED.' : 'Checksum mismatch. The whiteboard would desync.', r.passed ? 'success' : 'error');
    } catch (e: any) { setError(e.message || 'Sync test failed.'); } finally { setBusy(false); }
  };
  if (loading) return <Loading label="Preparing the drawing sync test…" />;
  if (error && !test) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="dev-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><PenTool size={12} /> Drawing synchronization diagnostics</div><h3>Server ↔ client whiteboard parity test</h3><p className="muted small">{test?.note} This proves the same steps produce the same elements, order, and positions in both places.</p></div><button className="btn btn-ghost btn-sm" onClick={() => void load()}><RefreshCw size={14} /> Reset test</button></div>
        <div className="sync-grid">
          <div>
            <div className="eyebrow">Test steps</div>
            {(test?.steps || []).map((s: any, i: number) => (
              <div key={s.id || i} className={cx('sync-step', i < stepDone && 'done')}>
                <span className="step-item-num">{i + 1}</span>
                <div className="grow"><strong className="small">{s.title}</strong><div className="tiny muted">{normalizeOps(s.ops).length} op · {s.ops?.map((o: any) => o.el?.type || o.type).join(', ')}</div></div>
                {i < stepDone ? <CheckCircle2 size={16} className="accent-green" /> : <span className="tiny muted">pending</span>}
              </div>
            ))}
            <div className="row gap-8 wrap mt-12"><button className="btn btn-ghost btn-sm" onClick={applyStep} disabled={stepDone >= (test?.steps?.length || 0)}><Play size={14} /> Apply next step</button><button className="btn btn-ghost btn-sm" onClick={applyAll}><Layers size={14} /> Apply all locally</button><button className="btn btn-primary btn-sm" onClick={() => void runCheck()} disabled={busy}>{busy ? <Spinner size={14} /> : <Hash size={14} />} {busy ? 'Checking…' : 'Run full sync check'}</button></div>
          </div>
          <div>
            <div className="eyebrow">Client state ({applied.length} elements)</div>
            <div className="sync-elements">
              {applied.length === 0 && <div className="tiny muted">Apply the steps or run the full check to build the local element list.</div>}
              {applied.map((e) => <div key={e.id} className="sync-el"><Badge tone="blue">{e.type}</Badge><code>{e.id}</code><span className="tiny muted">x {e.x ?? '—'} · y {e.y ?? '—'}</span>{e.text && <span className="tiny grow ellipsis">{e.text}</span>}</div>)}
            </div>
            {clientChecksum && <div className="checksum-box"><div className="tiny muted">Client SHA-256 (first 16 hex)</div><code>{clientChecksum}</code></div>}
            {result && (
              <div className={cx('sync-result', result.passed ? 'passed' : 'failed')}>
                {result.passed ? <CheckCircle2 size={22} /> : <XCircle size={22} />}
                <div><strong>{result.passed ? 'SYNC PASSED' : 'SYNC FAILED'}</strong><div className="tiny muted">{result.count} elements rebuilt{result.passed ? ' — checksums match.' : ` — expected ${result.expectedChecksum}.`}</div></div>
              </div>
            )}
            {error && <ErrorBox>{error}</ErrorBox>}
          </div>
        </div>
        <div className="tiny muted mt-8">Checksum payload: SHA-256 of JSON for <code>[{'{'}id, type, x, y, text{'}'}]</code> in element order, first 16 hex characters. This is a deterministic check, not a cryptographic security control.</div>
      </div>
    </div>
  );
}

function UsageTab() {
  const { config } = useApp();
  const [d, setD] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setError('');
    try { setD(await get('/api/dev/usage')); } catch (e: any) { setError(e.message || 'Could not load AI usage.'); } finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  if (loading) return <Loading label="Loading usage data…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  const t = d.totals || {}; const maxCalls = Math.max(1, ...(d.byDay || []).map((x: any) => x.calls || 0)); const successRate = t.calls ? Math.round((t.success / t.calls) * 100) : 0;
  return (
    <div className="dev-tab-body">
      <div className="stats-grid">
        <StatCard label="Total AI Calls" value={t.calls || 0} sub={`${t.success || 0} successful · ${successRate}%`} tone="blue" icon={<Zap size={18} />} />
        <StatCard label="Average Latency" value={`${t.avgMs || 0} ms`} sub="Across all recorded calls" tone="gold" icon={<Clock size={18} />} />
        <StatCard label="Prompt Characters" value={Number(t.promptChars || 0).toLocaleString()} sub="Total input volume" tone="green" />
        <StatCard label="Output Characters" value={Number(t.outputChars || 0).toLocaleString()} sub="Total generated volume" tone="red" />
      </div>
      <div className="card">
        <div className="card-head"><div><div className="eyebrow">Last 14 days</div><h3>Calls per day</h3></div><button className="btn btn-ghost btn-sm" onClick={() => { setLoading(true); void load(); }}><RefreshCw size={14} /> Refresh</button></div>
        <div className="bar-chart">{(d.byDay || []).map((x: any) => <div key={x.date} className="bar-col" title={`${x.date}: ${x.calls} calls, ${x.ok} ok, avg ${x.avgMs} ms`}><span className="bar-val">{x.calls || ''}</span><div className="bar-track"><div className="bar-fill purple" style={{ height: `${(x.calls / maxCalls) * 100}%` }} /></div><span className="bar-label">{x.date.slice(5)}</span></div>)}</div>
      </div>
      <div className="analysis-grid two">
        <div className="card"><div className="card-head"><h3>By task</h3><span className="tiny muted">Last 14 days</span></div>{(d.byTask || []).length === 0 ? <p className="muted small">No AI calls recorded yet.</p> : <div className="table-scroll"><table className="data-table compact"><thead><tr><th>Task</th><th>Calls</th><th>OK</th><th>Avg ms</th></tr></thead><tbody>{d.byTask.map((x: any) => <tr key={x.task}><td>{x.task}</td><td>{x.calls}</td><td>{x.ok}</td><td>{x.avgMs} ms</td></tr>)}</tbody></table></div>}</div>
        <div className="card"><div className="card-head"><h3>Model configuration</h3></div><div className="snap-row"><span className="small muted">Provider</span><strong className="small">{config?.ai?.provider || '—'}</strong></div><div className="snap-row"><span className="small muted">Model</span><strong className="small">{config?.ai?.model || '—'}</strong></div><div className="tiny muted mt-8">Usage rows include task, provider, model, latency, success flag, and character counts. Prompts and outputs are not stored in usage logs. Configure the model in Owner Panel → AI Configuration.</div></div>
      </div>
      <div className="card">
        <div className="card-head"><h3>Recent AI calls</h3><span className="tiny muted">Newest first</span></div>
        {(d.recent || []).length === 0 ? <p className="muted small">No AI calls yet. Try AI Test Lab or run a feature with AI enhancement.</p> : <div className="table-scroll"><table className="data-table compact"><thead><tr><th>Task</th><th>Provider / model</th><th>Latency</th><th>Status</th><th>When</th></tr></thead><tbody>{d.recent.map((r: any, i: number) => <tr key={i}><td>{r.task}</td><td className="tiny muted">{r.provider} · {r.model}</td><td>{r.latencyMs} ms</td><td>{r.success ? <Badge tone="green">OK</Badge> : <Badge tone="red">FAILED</Badge>}{r.error && <div className="tiny muted">{r.error}</div>}</td><td className="tiny muted">{timeAgo(r.createdAt)}</td></tr>)}</tbody></table></div>}
      </div>
    </div>
  );
}

function FlagsTab() {
  const { toast, refreshConfig } = useApp();
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const load = async () => {
    setError('');
    try { const d = await get('/api/dev/feature-flags'); setFlags(d.flags || {}); } catch (e: any) { setError(e.message || 'Could not load feature flags.'); } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const save = async () => {
    setSaving(true);
    try { const d = await put('/api/dev/feature-flags', { flags }); setFlags(d.flags || flags); await refreshConfig(); toast(d.message || 'Feature flags updated.', 'success'); }
    catch (e: any) { toast(e.message || 'Could not update flags.', 'error'); } finally { setSaving(false); }
  };
  if (loading) return <Loading label="Loading feature flags…" />;
  if (error) return <ErrorBox onRetry={() => void load()}>{error}</ErrorBox>;
  return (
    <div className="dev-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><SlidersHorizontal size={12} /> Experimental feature testing</div><h3>Feature flags</h3><p className="muted small">These are the same flags managed in Owner Panel → Features. Toggle a flag, save, and test its behavior in the app. Flags apply server-side on the next request.</p></div><Badge tone="purple">LIVE CONFIG</Badge></div>
        <div className="flag-grid">
          {Object.keys(flags).map((key) => (
            <label key={key} className={cx('flag-card', flags[key] && 'on', key === 'experimentalWhiteboard' && 'reserved')}>
              <div className="row between"><strong className="small">{FLAG_LABELS[key] || key}</strong><input type="checkbox" checked={Boolean(flags[key])} onChange={(e) => setFlags((f) => ({ ...f, [key]: e.target.checked }))} disabled={key === 'experimentalWhiteboard'} /></div>
              <p className="tiny muted">{key === 'aiEnhancement' ? 'Routes AI enhancement calls to the configured model. Off = pure local reasoning.' : key === 'practiceArena' ? 'Allows Practice Arena opponents and sessions.' : key === 'responseGenerator' ? 'Allows Response Generator and Speed Blitz.' : key === 'liveListener' ? 'Allows desktop live listening and live analysis.' : key === 'floatingAssistant' ? 'Allows the desktop floating assistant window.' : 'Reserved for future whiteboard experiments. Does not change behavior in this build.'}</p>
              <Badge tone={key === 'experimentalWhiteboard' ? 'gray' : flags[key] ? 'green' : 'red'}>{key === 'experimentalWhiteboard' ? 'RESERVED' : flags[key] ? 'ON' : 'OFF'}</Badge>
            </label>
          ))}
        </div>
        <div className="row gap-8 wrap sticky-save"><button className="btn btn-primary" onClick={() => void save()} disabled={saving}>{saving ? <Spinner size={15} /> : <Save size={15} />} Save flags</button><button className="btn btn-ghost" onClick={() => void load()}>Reload</button><span className="tiny muted grow">Test experimental changes by toggling a flag and opening the related feature. No progress or saved data is modified by feature flags.</span></div>
      </div>
    </div>
  );
}

function PreviewsTab() {
  const [speaking, setSpeaking] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [mood, setMood] = useState<'happy' | 'proud' | 'stern'>('happy');
  const [toastDemo, setToastDemo] = useState(false);
  return (
    <div className="dev-tab-body">
      <div className="card">
        <div className="card-head"><div><div className="eyebrow"><Eye size={12} /> UI previews</div><h3>Character, branding, and component states</h3><p className="muted small">Preview animated states and shared UI pieces without changing any user data. Use the controls to test animation timing and contrast.</p></div><Badge tone="blue">SANDBOX</Badge></div>
        <div className="preview-grid">
          <div className="preview-cell">
            <div className="eyebrow">President Louie states</div>
            <div className="preview-louie"><LouieCharacter size={250} speaking={speaking} thinking={thinking} teaching={speaking} mood={mood} /></div>
            <div className="row gap-6 wrap center">
              <button className={cx('chip', speaking && 'active')} onClick={() => { setSpeaking((s) => !s); setThinking(false); }}>{speaking ? 'Stop speaking' : 'Speaking'}</button>
              <button className={cx('chip', thinking && 'active')} onClick={() => { setThinking((t) => !t); setSpeaking(false); }}>{thinking ? 'Stop thinking' : 'Thinking'}</button>
              <Segmented size="sm" value={mood} onChange={(m) => setMood(m as any)} options={[{ value: 'happy', label: 'Happy' }, { value: 'proud', label: 'Proud' }, { value: 'stern', label: 'Stern' }]} />
            </div>
            <div className="tiny muted mt-8">Speech shows mouth movement and pointer motion. Thinking shows pupils raised and thought bubbles. Blink runs automatically.</div>
          </div>
          <div className="preview-cell">
            <div className="eyebrow">Branding and typography</div>
            <div className="preview-brand-card">
              <BrandTitle size={34} />
              <BrandTitle size={22} compact />
              <div className="preview-moods"><span className="text-gradient">Command center gradient</span><span className="accent-gold">Presidential gold</span><span className="accent-red">Alert red</span><span className="accent-blue">Signal blue</span></div>
            </div>
            <div className="eyebrow mt-12">Badges, progress, and scores</div>
            <div className="row gap-6 wrap"><Badge tone="blue">BLUE</Badge><Badge tone="red">RED</Badge><Badge tone="gold">GOLD</Badge><Badge tone="green">GREEN</Badge><Badge tone="purple">PURPLE</Badge><Badge tone="gray">GRAY</Badge></div>
            <div className="row gap-10 mt-8"><ProgressBar value={74} tone="blue" /><ProgressBar value={46} tone="gold" /><ProgressBar value={92} tone="green" /></div>
            <div className="row gap-10 mt-12"><ScoreRing score={84} size={78} label="A" /><ScoreRing score={61} size={78} label="C" /><ScoreRing score={39} size={78} label="F" /></div>
            <div className="row gap-8 mt-12 wrap"><button className="btn btn-primary btn-sm" onClick={() => { setToastDemo(true); setTimeout(() => setToastDemo(false), 2500); }}><MessageSquareCode size={14} /> Trigger toast in panel</button><Link to="/whiteboard?test=1" className="btn btn-ghost btn-sm"><PenTool size={14} /> Whiteboard self-test</Link><Link to="/learn" className="btn btn-ghost btn-sm"><BookOpen size={14} /> Lesson player</Link></div>
            {toastDemo && <div className="toast-demo"><CheckCircle2 size={15} /> Preview toast: components are responsive and readable.</div>}
          </div>
        </div>
      </div>
      <div className="card">
        <div className="eyebrow">Experimental feature testing</div>
        <div className="settings-links">
          <Link to="/whiteboard?test=1" className="tool-tile"><span className="tool-ico green"><PenTool size={19} /></span><strong>Whiteboard live self-test</strong><span className="tiny muted">Builds a 13-operation board step by step and validates counts, IDs, and frames.</span></Link>
          <Link to="/learn" className="tool-tile"><span className="tool-ico blue"><BookOpen size={19} /></span><strong>Lesson player walkthrough</strong><span className="tiny muted">Check synchronized speech, highlighting, and board animation in a real lesson.</span></Link>
          <Link to="/owner?tab=features" className="tool-tile"><span className="tool-ico gold"><SlidersHorizontal size={19} /></span><strong>Owner feature switches</strong><span className="tiny muted">Enable or disable whole features from the Owner Panel.</span></Link>
        </div>
      </div>
    </div>
  );
}

const DEBUG_COMMANDS = ['help', 'status', 'db', 'logs', 'features', 'ai', 'ping', 'version', 'uptime', 'metrics', 'tables', 'backups'];

function ConsoleTab() {
  const { toast } = useApp();
  const [command, setCommand] = useState('');
  const [history, setHistory] = useState<{ command: string; output: string; elapsedMs?: number; at: string; error?: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [histIdx, setHistIdx] = useState(-1);
  const endRef = useRef<HTMLDivElement>(null);
  const run = async (raw?: string) => {
    const cmd = (raw ?? command).trim(); if (!cmd || busy) return;
    setBusy(true); setCommand(''); setCmdHistory((h) => [cmd, ...h.filter((x) => x !== cmd)].slice(0, 20)); setHistIdx(-1);
    try { const r = await post('/api/dev/debug', { command: cmd }); setHistory((h) => [...h, { command: cmd, output: r.output, elapsedMs: r.elapsedMs, at: new Date().toISOString() }]); }
    catch (e: any) { setHistory((h) => [...h, { command: cmd, output: e.message || 'Command failed.', at: new Date().toISOString(), error: true }]); }
    finally { setBusy(false); setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 50); }
  };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); const ni = Math.min(cmdHistory.length - 1, histIdx + 1); if (ni >= 0 && cmdHistory[ni]) { setHistIdx(ni); setCommand(cmdHistory[ni]); } }
    else if (e.key === 'ArrowDown') { e.preventDefault(); const ni = histIdx - 1; if (ni < 0) { setHistIdx(-1); setCommand(''); } else { setHistIdx(ni); setCommand(cmdHistory[ni]); } }
  };
  return (
    <div className="dev-tab-body">
      <div className="card console-card">
        <div className="card-head"><div><div className="eyebrow"><Bug size={12} /> Debug console</div><h3>Safe, read-only server commands</h3><p className="muted small">Run diagnostics against the live server. Commands are strictly read-only: no database writes, no secret reads. Use ↑ and ↓ for command history.</p></div><div className="row gap-6"><Badge tone="green"><ShieldCheck size={12} /> READ-ONLY</Badge><button className="btn btn-ghost btn-sm" onClick={() => setHistory([])} disabled={!history.length}><Trash2 size={14} /> Clear view</button></div></div>
        <div className="console-chips">{DEBUG_COMMANDS.map((c) => <button key={c} className="chip mono" onClick={() => void run(c)} disabled={busy}>{c}</button>)}</div>
        <div className="console-output" aria-live="polite">
          {history.length === 0 && <div className="console-welcome"><Terminal size={26} /><div><strong>President Louie AI debug console</strong><div className="tiny muted">Type <code>help</code> or pick a command above. Try <code>status</code>, <code>db</code>, <code>ai</code>, or <code>metrics</code>.</div></div></div>}
          {history.map((h, i) => (
            <div key={i} className={cx('console-entry', h.error && 'error')}>
              <div className="console-cmd"><span className="console-prompt">louie@command-center:~$</span> <span>{h.command}</span><span className="tiny muted console-time">{h.elapsedMs !== undefined ? `${h.elapsedMs} ms` : ''}</span></div>
              <pre className="console-res">{h.output}</pre>
            </div>
          ))}
          {busy && <div className="console-entry"><div className="console-cmd"><span className="console-prompt">louie@command-center:~$</span> <Spinner size={13} /></div></div>}
          <div ref={endRef} />
        </div>
        <form className="cmd-form console-form" onSubmit={(e: FormEvent) => { e.preventDefault(); void run(); }}>
          <span className="cmd-prefix">›</span>
          <input className="input cmd-input mono" value={command} onChange={(e) => setCommand(e.target.value)} onKeyDown={onKey} placeholder="Type a safe command… (help, status, db, ai, metrics)" autoComplete="off" spellCheck={false} />
          <button className="btn btn-primary" type="submit" disabled={busy || !command.trim()}><Play size={14} /> Run</button>
        </form>
      </div>
    </div>
  );
}

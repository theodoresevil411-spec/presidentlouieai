import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Radio, Mic, Volume2, Monitor, Square, Play, Copy, Send, AlertTriangle, CheckCircle2, Headphones, Crosshair, Sparkles, Info, RadioTower, MessageSquare, PauseCircle, RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { post, copyText, cx, formatDate, engineLabel } from '../lib/api';
import { WavStreamRecorder, transcribeBlob } from '../lib/audio';
import { Badge, DesktopNotice, ErrorBox, PageHeader, ScoreRing, Spinner } from '../components/UI';

const CHUNK_SECONDS = 6;

export function LiveDebatePage() {
  const isDesktop = Boolean(window.louieDesktop?.isDesktop);
  return (
    <div className="page-content live-page">
      <PageHeader
        eyebrow="Desktop Listener"
        title="Live Debate Listener"
        subtitle="Hear a real debate, transcribe each speaker as it happens, and receive live arguments, fallacies, rebuttals, and cross-examination questions."
        actions={<Badge tone={isDesktop ? 'green' : 'gold'}>{isDesktop ? <><Radio size={13} /> DESKTOP ACTIVE</> : <><Monitor size={13} /> DESKTOP ONLY</>}</Badge>}
      />
      {isDesktop ? <DesktopListener /> : <WebListenerInfo />}
    </div>
  );
}

function WebListenerInfo() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async () => {
    if (text.trim().length < 6) { setError('Type at least a few words to analyze.'); return; }
    setBusy(true); setError('');
    try { const res = await post('/api/live/analyze', { text }); setResult(res.result); } catch (e: any) { setError(e.message || 'Live analysis failed.'); } finally { setBusy(false); }
  };
  return (
    <>
      <DesktopNotice feature="Live Debate Listening">
        Screen sharing, system audio capture, live transcription, and the floating assistant run only in the installed desktop app. The website keeps every other feature: lessons, whiteboard, analyzer, generator, scoring, practice, and history — with the same account and progress.
      </DesktopNotice>
      <div className="live-web-grid">
        <div className="card">
          <div className="eyebrow">What the desktop app adds</div>
          <div className="live-feature-list">
            <div className="live-feature"><span className="lf-ico blue"><Mic size={18} /></span><div><strong>Microphone capture</strong><p className="small muted">You grant microphone permission. Your speech becomes “You (Microphone)” transcript lines.</p></div></div>
            <div className="live-feature"><span className="lf-ico red"><Volume2 size={18} /></span><div><strong>System audio capture</strong><p className="small muted">With your permission, Louie captures the audio playing on your computer — a call, video, or opponent’s speech — as a separate source.</p></div></div>
            <div className="live-feature"><span className="lf-ico gold"><RadioTower size={18} /></span><div><strong>Live transcription</strong><p className="small muted">Audio is split into ~6-second WAV chunks and transcribed with speech recognition. Speaker labels come from the audio source; separate remote speakers are not identified individually.</p></div></div>
            <div className="live-feature"><span className="lf-ico green"><Sparkles size={18} /></span><div><strong>Live arguments and rebuttals</strong><p className="small muted">Each new transcript chunk is analyzed for conclusion, premises, fallacies, hidden assumptions, validity, a targeted rebuttal, and cross-examination questions.</p></div></div>
            <div className="live-feature"><span className="lf-ico purple"><Monitor size={18} /></span><div><strong>Screen preview + floating assistant</strong><p className="small muted">See what you are sharing, monitor audio levels, and open Floating Louie above other windows.</p></div></div>
          </div>
          <div className="row gap-8 wrap mt-12"><Link to="/analyzer" className="btn btn-primary btn-sm">Open Debate Analyzer</Link><Link to="/practice" className="btn btn-ghost btn-sm">Practice Arena</Link></div>
        </div>
        <div className="card">
          <div className="card-head"><div><div className="eyebrow">Website sandbox</div><h3>Test the live analysis engine</h3></div><Badge tone="gold">No audio capture on the web</Badge></div>
          <p className="small muted">The website cannot capture your screen, system audio, or live microphone stream for listening. You can still paste one line of debate text here and see the same analysis the desktop listener runs on every chunk.</p>
          <textarea className="input mt-8" rows={4} placeholder="Example: All great leaders ban criticism, and the mayor bans criticism, so the mayor is a great leader. Prove me wrong." value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row gap-8 mt-8"><button className="btn btn-primary" onClick={() => void run()} disabled={busy}>{busy ? <Spinner size={15} /> : <Radio size={15} />} Analyze line</button><button className="btn btn-ghost" onClick={() => { setText(''); setResult(null); setError(''); }}>Clear</button></div>
          {error && <ErrorBox>{error}</ErrorBox>}
          {result && <div className="mt-12"><LiveResultCard data={result} /></div>}
        </div>
      </div>
    </>
  );
}

function DesktopListener() {
  const { config, toast } = useApp();
  const disabled = config?.features?.liveListener === false;
  const [listening, setListening] = useState(false);
  const [starting, setStarting] = useState(false);
  const [useSystemAudio, setUseSystemAudio] = useState(true);
  const [micLevel, setMicLevel] = useState(0);
  const [sysLevel, setSysLevel] = useState(0);
  const [lines, setLines] = useState<any[]>([]);
  const [analyses, setAnalyses] = useState<any[]>([]);
  const [latest, setLatest] = useState<any>(null);
  const [status, setStatus] = useState('Idle. Press Start Listening to grant microphone and system audio access.');
  const [warning, setWarning] = useState('');
  const [error, setError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const micRecRef = useRef<WavStreamRecorder | null>(null);
  const sysRecRef = useRef<WavStreamRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const sysStreamRef = useRef<MediaStream | null>(null);
  const idRef = useRef(0);
  const activeRef = useRef(false);

  const handleChunk = useCallback(async (blob: Blob, source: 'microphone' | 'system') => {
    if (blob.size < 1800) return;
    try {
      const out = await transcribeBlob(blob, `${source}.wav`);
      const text = String(out.text || '').trim();
      if (text.length < 3) return;
      const line = { id: ++idRef.current, source, text, at: new Date().toISOString(), engine: out.engine };
      setLines((prev) => [...prev.slice(-80), line]);
      try {
        const res = await post('/api/live/analyze', { text });
        const entry = { ...line, result: res.result };
        setAnalyses((prev) => [entry, ...prev].slice(0, 30));
        setLatest(entry);
      } catch { /* the transcript is still kept even if analysis fails */ }
    } catch { /* ignore a bad audio chunk */ }
  }, []);

  const releaseAll = useCallback(async (flush: boolean) => {
    activeRef.current = false;
    const stopRec = async (rec: WavStreamRecorder | null, source: 'microphone' | 'system') => {
      if (!rec) return;
      try {
        if (flush) { const blob = await rec.stop(); if (blob && blob.size > 2200) void handleChunk(blob, source); }
        else await rec.abort();
      } catch { /* ignore */ }
    };
    await stopRec(micRecRef.current, 'microphone'); micRecRef.current = null;
    await stopRec(sysRecRef.current, 'system'); sysRecRef.current = null;
    for (const s of [micStreamRef.current, sysStreamRef.current, displayStreamRef.current]) s?.getTracks().forEach((t) => t.stop());
    micStreamRef.current = null; sysStreamRef.current = null; displayStreamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, [handleChunk]);

  useEffect(() => () => { void releaseAll(false); }, [releaseAll]);

  const start = async () => {
    if (disabled) return;
    setStarting(true); setError(''); setWarning('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Audio capture is not available in this window.');
      setStatus('Requesting microphone permission…');
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      micStreamRef.current = mic;
      let sysStream: MediaStream | null = null;
      if (useSystemAudio) {
        setStatus('Choose what to share and enable system audio…');
        try {
          const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true } as any);
          displayStreamRef.current = display;
          if (videoRef.current) { videoRef.current.srcObject = display; void videoRef.current.play().catch(() => {}); }
          const audioTracks = display.getAudioTracks();
          if (audioTracks.length) { sysStream = new MediaStream(audioTracks); sysStreamRef.current = sysStream; }
          else setWarning('The shared source did not include a system audio track. Screen preview is active, and only your microphone is transcribed.');
          display.getVideoTracks()[0]?.addEventListener('ended', () => { setWarning('Screen sharing stopped. Microphone listening continues.'); setSysLevel(0); });
        } catch {
          setWarning('Screen and system audio sharing was cancelled or blocked. Continuing with microphone only.');
        }
      }
      activeRef.current = true;
      const micRec = new WavStreamRecorder(mic, { chunkSeconds: CHUNK_SECONDS, onLevel: (l) => setMicLevel(l), onChunk: (b) => { if (activeRef.current) void handleChunk(b, 'microphone'); } });
      await micRec.start(); micRecRef.current = micRec;
      if (sysStream) {
        const sysRec = new WavStreamRecorder(sysStream, { chunkSeconds: CHUNK_SECONDS, onLevel: (l) => setSysLevel(l), onChunk: (b) => { if (activeRef.current) void handleChunk(b, 'system'); } });
        await sysRec.start(); sysRecRef.current = sysRec;
      }
      setListening(true);
      setStatus(`Listening. Audio is transcribed in about ${CHUNK_SECONDS}-second chunks. Suggested rebuttals appear after each chunk.`);
      toast('Live listener started. Speak or play the debate.', 'success');
    } catch (e: any) {
      await releaseAll(false); setListening(false); setStatus('Not listening.');
      setError(e?.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow microphone access for President Louie AI in Windows Settings → Privacy → Microphone, then try again.' : (e.message || 'Could not start listening.'));
    } finally { setStarting(false); }
  };

  const stop = async () => {
    setStatus('Stopping and transcribing the final chunk…');
    await releaseAll(true);
    setListening(false); setMicLevel(0); setSysLevel(0); setStatus('Stopped. Transcripts and analyses remain below.');
    toast('Live listener stopped.', 'info');
  };

  return (
    <>
      {disabled && <ErrorBox>The owner has turned off the Live Debate Listener in feature settings. You can still use the Debate Analyzer and Response Generator.</ErrorBox>}
      <div className="card live-control-card">
        <div className="row gap-12 wrap">
          {listening ? (
            <button className="btn btn-danger btn-lg" onClick={() => void stop()}><Square size={17} /> Stop Listening</button>
          ) : (
            <button className="btn btn-primary btn-lg" onClick={() => void start()} disabled={starting || disabled}>{starting ? <Spinner size={17} /> : <Mic size={17} />} {starting ? 'Starting…' : 'Start Listening'}</button>
          )}
          <label className="toggle-inline"><input type="checkbox" checked={useSystemAudio} disabled={listening} onChange={(e) => setUseSystemAudio(e.target.checked)} /> Capture system audio + screen preview</label>
          <div className="grow" />
          <div className={cx('live-state', listening && 'on')}><span className="status-dot" /> {listening ? 'LIVE' : 'OFFLINE'}</div>
        </div>
        <div className="live-status-line small muted">{status}</div>
        {warning && <div className="live-warning"><AlertTriangle size={14} /> {warning}</div>}
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="level-row">
          <div className="level-meter"><span className="level-label"><Mic size={13} /> Microphone (You)</span><div className="level-track"><div className="level-fill blue" style={{ width: `${Math.round(micLevel * 100)}%` }} /></div><span className="tiny muted">You</span></div>
          <div className="level-meter"><span className="level-label"><Volume2 size={13} /> System audio (Other speaker)</span><div className="level-track"><div className="level-fill red" style={{ width: `${Math.round(sysLevel * 100)}%` }} /></div><span className="tiny muted">Other</span></div>
        </div>
        <div className="live-privacy tiny muted"><Info size={12} /> Permissions are controlled by you. Audio chunks go only to your local President Louie server for transcription and are not stored as recordings. Speaker labels come from the audio source, so multiple remote speakers are not told apart.</div>
      </div>

      <div className="live-grid">
        <div className="card live-preview-card">
          <div className="card-head"><div><div className="eyebrow"><Monitor size={12} /> Screen preview</div><h3>Shared screen</h3></div>{listening && <Badge tone="red"><span className="rec-dot" /> LIVE</Badge>}</div>
          <div className="live-video-wrap">
            <video ref={videoRef} muted autoPlay playsInline className="live-video" />
            {!listening && <div className="live-video-placeholder"><Monitor size={30} /><span className="small muted">Screen preview appears here after you start listening and choose a source.</span></div>}
          </div>
          <div className="row between gap-8 mt-8 wrap"><span className="tiny muted">Preview is muted locally. System audio is transcribed, not played back.</span><button className="btn btn-ghost btn-sm" onClick={() => { setLines([]); setAnalyses([]); setLatest(null); }}><RefreshCw size={13} /> Clear feed</button></div>
        </div>

        <div className="card live-transcript-card">
          <div className="card-head"><div><div className="eyebrow"><Headphones size={12} /> Live transcript</div><h3>What is being said</h3></div><Badge tone="blue">{lines.length} lines</Badge></div>
          <div className="transcript-feed">
            {lines.length === 0 && <div className="empty-mini"><RadioTower size={26} /><p className="small muted">Transcript lines appear here every few seconds while listening. The microphone source is tagged “You”; system audio is tagged “Other”.</p></div>}
            {lines.map((l) => (
              <div key={l.id} className={cx('transcript-line', l.source)}>
                <div className="row between gap-8"><span className={cx('speaker-tag', l.source)}>{l.source === 'microphone' ? <><Mic size={11} /> You · Microphone</> : <><Volume2 size={11} /> Other speaker · System audio</>}</span><span className="tiny muted">{formatDate(l.at, true).split(', ').pop()}</span></div>
                <p className="small">{l.text}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="card live-analysis-card">
          <div className="card-head"><div><div className="eyebrow"><Sparkles size={12} /> Live analysis</div><h3>Arguments, fallacies, and answers</h3></div>{latest && <Badge tone="purple">{latest.source === 'microphone' ? 'From you' : 'From system audio'}</Badge>}</div>
          {!latest && <div className="empty-mini"><Crosshair size={26} /><p className="small muted">When a transcript chunk arrives, Louie extracts the argument, flags possible fallacies, suggests a rebuttal, and writes cross-examination questions.</p></div>}
          {latest && <LiveResultCard data={latest.result} />}
        </div>
      </div>

      {analyses.length > 1 && (
        <div className="card">
          <div className="card-head"><h3>Recent live reads</h3><span className="tiny muted">Newest first</span></div>
          <div className="live-history">
            {analyses.slice(1, 8).map((a) => (
              <button key={a.id} className="live-history-row" onClick={() => setLatest(a)}>
                <Badge tone={a.source === 'microphone' ? 'blue' : 'red'}>{a.source === 'microphone' ? 'You' : 'Other'}</Badge>
                <span className="small grow ellipsis">{a.result?.conclusion || a.text}</span>
                {a.result?.fallacies?.[0] && <Badge tone="gold">{a.result.fallacies[0].name}</Badge>}
                {typeof a.result?.strength?.score === 'number' && <span className="tiny muted">{a.result.strength.score}/100</span>}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function LiveResultCard({ data }: { data: any }) {
  const { toast } = useApp();
  if (!data) return null;
  const st = data.strength || {};
  return (
    <div className="live-result">
      <div className="live-result-top">
        {typeof st.score === 'number' && <ScoreRing score={st.score} size={72} label={st.grade || 'Strength'} />}
        <div className="grow"><div className="eyebrow">Detected conclusion</div><p className="small strong">{data.conclusion || 'No clear conclusion detected yet.'}</p><div className="row gap-6 wrap mt-4"><Badge tone={data.validity?.verdict === 'valid' ? 'green' : data.validity?.verdict === 'invalid' ? 'red' : 'gold'}>{data.validity?.label || 'Validity undetermined'}</Badge>{data.engine && <Badge tone="purple">{engineLabel(data.engine)}</Badge>}</div></div>
      </div>
      {data.premises?.length > 0 && (
        <div className="live-block"><div className="eyebrow">Premises</div>{data.premises.map((p: any, i: number) => <div key={i} className="live-premise"><span className="premise-id">{p.id || `P${i + 1}`}</span><span className="small grow">{p.text}</span>{p.supported ? <Badge tone="green">support</Badge> : <Badge tone="gold">asserted</Badge>}</div>)}</div>
      )}
      {data.fallacies?.length > 0 && (
        <div className="live-block"><div className="eyebrow">Possible fallacies</div>{data.fallacies.map((f: any, i: number) => <div key={i} className="live-fallacy"><Badge tone="red">{f.category || 'Fallacy'}</Badge><div><strong className="small">{f.name}</strong>{f.evidence && <div className="tiny muted">“{f.evidence}”</div>}{f.why && <div className="tiny muted">{f.why}</div>}</div></div>)}</div>
      )}
      {data.hiddenAssumption && (
        <div className="live-block"><div className="eyebrow">Hidden assumption</div><p className="small">{data.hiddenAssumption.assumption || data.hiddenAssumption}</p>{data.hiddenAssumption.challenge && <div className="challenge-line"><Crosshair size={13} /><span>{data.hiddenAssumption.challenge}</span></div>}</div>
      )}
      {data.rebuttal && (
        <div className="live-block rebuttal-block"><div className="between row"><div className="eyebrow"><MessageSquare size={12} /> Suggested rebuttal</div><button className="icon-btn" title="Copy rebuttal" onClick={() => { void copyText(data.rebuttal); toast('Rebuttal copied.', 'success'); }}><Copy size={14} /></button></div><p className="small">{data.rebuttal}</p></div>
      )}
      {data.questions?.length > 0 && (
        <div className="live-block"><div className="eyebrow"><Crosshair size={12} /> Cross-examination questions</div><div className="stack gap-6">{data.questions.map((q: string, i: number) => <div key={i} className="live-question"><span className="small grow">{q}</span><button className="icon-btn" title="Copy question" onClick={() => { void copyText(q); toast('Question copied.', 'success'); }}><Copy size={13} /></button></div>)}</div></div>
      )}
    </div>
  );
}

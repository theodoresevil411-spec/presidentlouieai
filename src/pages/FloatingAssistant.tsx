import { FormEvent, useEffect, useRef, useState } from 'react';
import { Mic, Square, Send, Volume2, VolumeX, X, Minus, Sparkles, Move } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { get, post, cx, engineLabel } from '../lib/api';
import { LouieCharacter } from '../components/LouieCharacter';
import { BrandTitle } from '../components/Logo';
import { Spinner } from '../components/UI';
import { useNarrator } from '../hooks/useNarrator';
import { useMicToText } from '../hooks/useMicToText';

const PROMPTS = ['Give me a quick rebuttal', 'Spot the fallacy', 'Explain burden of proof', 'Ask me a logic question'];

export function FloatingAssistant() {
  const { user, loading, settings, config, toast } = useApp();
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [convId, setConvId] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const listRef = useRef<HTMLDivElement>(null);
  const narrator = useNarrator({ enabled: voiceOn && settings?.voiceEnabled !== false, rate: settings?.speechRate || 0.82, pitch: settings?.voicePitch || 0.84 });

  useEffect(() => {
    if (!user) return;
    get('/api/conversations?context=floating').then((d) => {
      setConvId(d.conversation?.id || null);
      setMessages((d.messages || []).slice(-12).map((m: any) => ({ role: m.role, content: m.content, engine: m.engine })));
    }).catch(() => {});
  }, [user]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, busy]);

  const send = async (text?: string) => {
    const message = (text ?? input).trim(); if (!message || busy || !user) return;
    setInput(''); setBusy(true);
    setMessages((prev) => [...prev, { role: 'user', content: message }, { role: 'assistant', content: '', pending: true }]);
    try {
      const res = await post('/api/assistant/chat', { message, conversationId: convId, context: 'floating' });
      setConvId(res.conversationId || convId);
      setMessages((prev) => { const next = prev.slice(); next[next.length - 1] = { role: 'assistant', content: res.answer, engine: res.engine }; return next; });
      if (voiceOn) narrator.speak(res.answer);
    } catch (e: any) {
      const msg = e.message || 'Louie could not reply.';
      setMessages((prev) => { const next = prev.slice(); next[next.length - 1] = { role: 'assistant', content: msg, error: true }; return next; });
      toast(msg, 'error');
    } finally { setBusy(false); }
  };

  const mic = useMicToText((text) => { setInput(text); void send(text); }, { onInterrupt: () => narrator.cancel(), disabled: busy });

  if (loading) return <div className="floating-page center-all"><Spinner size={24} /><span className="muted small">Loading Floating Louie…</span></div>;
  if (!user) return <div className="floating-page center-all"><BrandTitle size={20} compact /><p className="small muted">Sign in to President Louie AI first, then open Floating Louie again.</p></div>;
  if (config?.features?.floatingAssistant === false) return <div className="floating-page center-all"><BrandTitle size={20} compact /><p className="small muted">The floating assistant is turned off by the owner.</p></div>;

  return (
    <div className="floating-page">
      <header className="floating-head">
        <div className="floating-drag"><Move size={12} /></div>
        <div className="floating-avatar"><LouieCharacter size={46} speaking={narrator.speaking || busy} thinking={busy} /></div>
        <div className="grow min0"><BrandTitle size={16} compact /><div className="tiny muted">{busy ? 'Thinking…' : narrator.speaking ? 'Speaking…' : 'Floating Professor · ready'}</div></div>
        <button className={cx('icon-btn', voiceOn && 'active-voice')} title={voiceOn ? 'Mute voice' : 'Unmute voice'} onClick={() => { setVoiceOn((v) => !v); if (voiceOn) narrator.cancel(); }}>{voiceOn ? <Volume2 size={15} /> : <VolumeX size={15} />}</button>
        {narrator.speaking && <button className="icon-btn" title="Stop speaking" onClick={() => narrator.cancel()}><Square size={13} /></button>}
        <button className="icon-btn" title="Hide floating assistant" onClick={() => window.close()}><Minus size={15} /></button>
      </header>
      <div className="floating-messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="floating-welcome">
            <p className="small">“I am right here, {user.displayName?.split(' ')[0] || 'friend'}. Need a rebuttal, a fallacy check, or a quick logic lesson while you debate?”</p>
            <div className="floating-prompts">{PROMPTS.map((p) => <button key={p} className="chip" onClick={() => void send(p)}>{p}</button>)}</div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cx('msg', m.role === 'user' ? 'msg-user' : 'msg-assistant', m.error && 'msg-error')}>
            <div className="msg-body"><div className="msg-text">{m.pending ? <span className="thinking-inline"><Spinner size={12} /> Thinking…</span> : m.content}</div>{m.role === 'assistant' && !m.pending && m.engine && <div className="msg-meta">{engineLabel(m.engine)}</div>}</div>
          </div>
        ))}
      </div>
      {mic.error && <div className="mic-error">{mic.error}</div>}
      {mic.listening && <div className="mic-status"><span className="rec-dot" />{mic.interim || 'Listening…'}</div>}
      <form className="floating-input-row" onSubmit={(e: FormEvent) => { e.preventDefault(); void send(); }}>
        <button type="button" className={cx('icon-btn mic-btn', mic.listening && 'listening')} onClick={mic.toggle} disabled={busy || mic.busy} title="Voice input">{mic.busy ? <Spinner size={15} /> : mic.listening ? <Square size={13} /> : <Mic size={16} />}</button>
        <input className="input" placeholder="Ask Louie…" value={input} onChange={(e) => setInput(e.target.value)} disabled={busy} />
        <button type="submit" className="icon-btn send-btn" disabled={busy || !input.trim()} title="Send"><Send size={15} /></button>
      </form>
    </div>
  );
}

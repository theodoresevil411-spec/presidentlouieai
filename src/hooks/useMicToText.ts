import { useCallback, useEffect, useRef, useState } from 'react';
import { WavStreamRecorder, transcribeBlob } from '../lib/audio';

// Microphone dictation. Uses the browser Web Speech API on the web, with automatic
// fallback to WAV recording + server speech-to-text (used by the desktop app).
export function useMicToText(onText: (text: string) => void, opts: { onInterrupt?: () => void; disabled?: boolean } = {}) {
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef<any>(null);
  const wavRef = useRef<WavStreamRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const finalRef = useRef('');
  const stoppingRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const onTextRef = useRef(onText); onTextRef.current = onText;
  const optsRef = useRef(opts); optsRef.current = opts;

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null;
  }, []);

  const stopRecorder = useCallback(async (cancel = false) => {
    if (timerRef.current) { window.clearTimeout(timerRef.current); timerRef.current = null; }
    const rec = wavRef.current; wavRef.current = null;
    if (rec) {
      setListening(false);
      try {
        if (cancel) await rec.abort();
        else {
          const blob = await rec.stop();
          if (blob && blob.size > 2000) {
            setBusy(true);
            try { const out = await transcribeBlob(blob, 'microphone.wav'); const text = String(out.text || '').trim(); if (text) onTextRef.current(text); else setError('No speech was recognized. Try again, a little louder.'); }
            catch (e: any) { setError(e.message || 'Transcription failed.'); }
            finally { setBusy(false); }
          } else setError('Recording was too short. Hold on and speak, then press stop.');
        }
      } catch (e: any) { setError(e.message || 'Recording failed.'); }
      cleanupStream();
    }
  }, [cleanupStream]);

  const startRecorder = useCallback(async () => {
    setError(''); setInterim('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone access is not available in this browser.');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      streamRef.current = stream;
      const rec = new WavStreamRecorder(stream);
      await rec.start(); wavRef.current = rec; setListening(true);
      timerRef.current = window.setTimeout(() => { void stopRecorder(false); }, 20000);
    } catch (e: any) {
      cleanupStream(); setListening(false);
      setError(e?.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow the microphone in your browser or system settings.' : (e.message || 'Could not access the microphone.'));
    }
  }, [cleanupStream, stopRecorder]);

  const stop = useCallback(() => {
    setError('');
    if (wavRef.current) { void stopRecorder(false); return; }
    if (recRef.current) {
      stoppingRef.current = true;
      try { recRef.current.stop(); } catch { /* ignore */ }
      setListening(false);
      if (finalRef.current.trim()) { onTextRef.current(finalRef.current.trim()); finalRef.current = ''; setInterim(''); }
    }
  }, [stopRecorder]);

  const start = useCallback(async () => {
    setError(''); setInterim(''); finalRef.current = ''; stoppingRef.current = false;
    optsRef.current.onInterrupt?.();
    const desktop = Boolean(window.louieDesktop?.isDesktop);
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (desktop || !SR) { await startRecorder(); return; }
    let settled = false;
    let rec: any = null;
    const fallBackToRecorder = () => {
      if (settled) return;
      settled = true;
      if (timerRef.current) { window.clearTimeout(timerRef.current); timerRef.current = null; }
      if (recRef.current === rec) recRef.current = null;
      setListening(false); setInterim(''); finalRef.current = '';
      // Browser speech service unavailable: record audio and use server transcription.
      void startRecorder();
    };
    try {
      rec = new SR();
      rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      rec.onresult = (event: any) => {
        let interimText = '', finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) finalText += t; else interimText += t;
        }
        if (finalText) finalRef.current = `${finalRef.current} ${finalText}`.trim();
        setInterim(interimText || finalRef.current);
      };
      rec.onerror = (event: any) => {
        if (settled) return;
        const code = event?.error || 'unknown';
        if (code === 'not-allowed') {
          settled = true;
          if (recRef.current === rec) recRef.current = null;
          setListening(false);
          setError('Microphone permission was denied. Allow microphone access and try again.');
          return;
        }
        if (['network', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(code)) {
          fallBackToRecorder();
        } else if (code !== 'no-speech' && code !== 'aborted') {
          setError(`Speech recognition error: ${code}. You can type your message instead.`);
        }
      };
      rec.onend = () => {
        if (settled) return;
        settled = true;
        if (recRef.current === rec) recRef.current = null;
        setListening(false);
        const text = finalRef.current.trim(); finalRef.current = ''; setInterim('');
        if (text) onTextRef.current(text);
        else if (!stoppingRef.current) setError((prev) => prev || 'I did not catch that. Press the microphone and speak clearly.');
      };
      recRef.current = rec; setListening(true); rec.start();
      timerRef.current = window.setTimeout(() => { if (recRef.current === rec) { stoppingRef.current = true; try { rec.stop(); } catch { /* ignore */ } } }, 14000);
    } catch {
      settled = true;
      if (recRef.current === rec) recRef.current = null;
      await startRecorder();
    }
  }, [startRecorder]);

  const toggle = useCallback(() => { if (optsRef.current.disabled) return; if (listening) stop(); else void start(); }, [listening, start, stop]);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    try { recRef.current?.abort?.(); } catch { /* ignore */ }
    void wavRef.current?.abort(); wavRef.current = null; cleanupStream();
  }, [cleanupStream]);

  return { listening, busy, interim, error, toggle, start, stop, clearError: () => setError('') };
}

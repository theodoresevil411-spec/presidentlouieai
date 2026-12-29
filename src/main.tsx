import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/600.css';
import '@fontsource/oswald/700.css';
import './styles.css';
import './styles-pages.css';
import './styles-polish.css';
import './styles-packs.css';
import './styles-more.css';
import App from './App';
import { AppProvider, useApp } from './context/AppContext';
import { cx } from './lib/api';
import { primeSpeechAndSound } from './lib/audio-unlock';
import { installUiFx } from './lib/ui-fx';

// Hover sounds, click ripples, pointer spotlight, and ambient glow layers.
installUiFx();

// Unlock sound and speech on the first touch or key press (needed on iPhone and iPad Safari).
if (typeof window !== 'undefined') {
  const prime = () => primeSpeechAndSound();
  window.addEventListener('pointerdown', prime, { once: true, passive: true });
  window.addEventListener('keydown', prime, { once: true });
}

function ToastHost() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toast-host" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx('toast', `toast-${t.type || 'info'}`)} onClick={() => dismissToast(t.id)} role="status">
          <span className="toast-dot" /><span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AppProvider>
        <App />
        <ToastHost />
      </AppProvider>
    </BrowserRouter>
  </React.StrictMode>
);

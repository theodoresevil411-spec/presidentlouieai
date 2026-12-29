import { unlockSfx } from './sfx';
import { isAiVoiceSelected, unlockPocketAudio } from './pocket-voice';

// iPhone and iPad Safari allow sound and voice only after the first touch or key press.
// This silent primer runs once on the first gesture so later lesson audio and Louie's voice can start.
let speechPrimed = false;

export function primeSpeechAndSound() {
  unlockSfx();
  // Prepare the Web Audio session for the cloned AI voice when it is the chosen voice.
  if (isAiVoiceSelected()) void unlockPocketAudio();
  if (speechPrimed) return;
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      u.rate = 2;
      window.speechSynthesis.speak(u);
      speechPrimed = true;
    }
  } catch { /* voice is optional */ }
}

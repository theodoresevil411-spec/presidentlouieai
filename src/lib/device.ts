// Shared device helpers. The website greys out computer-only items on phones and tablets.
export const DESKTOP_DOWNLOAD_URL = 'https://files.catbox.moe/6751ps.zip';

export function isMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  // Phones and small tablets.
  if (/Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini|Opera Mobi|Silk|Kindle/i.test(ua)) return true;
  // iPadOS can report a desktop Mac user agent. Touch support tells it apart.
  const touchMac = /Macintosh/i.test(ua) && Number((navigator as any).maxTouchPoints || 0) > 1;
  if (touchMac) return true;
  // A touch-first small screen is also a mobile layout.
  if (typeof window.matchMedia === 'function') {
    try {
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      const narrow = window.matchMedia('(max-width: 960px)').matches;
      if (coarse && narrow) return true;
    } catch { /* ignore */ }
  }
  return false;
}

export function deviceKind(): 'desktop' | 'mobile' | 'web' {
  if (typeof window !== 'undefined' && window.louieDesktop?.isDesktop) return 'desktop';
  return isMobileDevice() ? 'mobile' : 'web';
}

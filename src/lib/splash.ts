const MIN_SPLASH_MS = 4500;
const FADE_MS = 520;

declare global {
  interface Window {
    __familyAwardsSplashStart?: number;
  }
}

/**
 * Oculta el splash crítico de index.html cuando React ya montó la app.
 * Espera un mínimo de 4.5 s para que la marca no parpadee y luego hace fade.
 * Es idempotente y no falla si el splash no existe (navegación/SPA).
 */
export function dismissSplash(): void {
  if (typeof document === 'undefined') return;
  const splash = document.getElementById('splash');
  if (!splash || splash.dataset.dismissing === '1') return;
  splash.dataset.dismissing = '1';

  const startedAt =
    typeof window.__familyAwardsSplashStart === 'number' ? window.__familyAwardsSplashStart : performance.now();
  const elapsed = performance.now() - startedAt;
  const remaining = Math.max(0, MIN_SPLASH_MS - elapsed);
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  window.setTimeout(
    () => {
      if (!splash.isConnected) return;
      splash.classList.add('is-hiding');
      const remove = () => splash.remove();
      splash.addEventListener('transitionend', remove, { once: true });
      window.setTimeout(remove, prefersReduced ? 80 : FADE_MS + 180);
    },
    prefersReduced ? Math.min(remaining, 250) : remaining,
  );
}

/**
 * Resuelve cuando el splash inicial ya terminó y fue retirado del DOM.
 * Si no hay splash (navegación SPA normal), resuelve de inmediato.
 */
export function waitForSplashToFinish(): Promise<void> {
  if (typeof document === 'undefined') return Promise.resolve();
  const splash = document.getElementById('splash');
  if (!splash || !splash.isConnected) return Promise.resolve();

  return new Promise((resolve) => {
    let timeoutId: number | null = null;
    const finish = () => {
      observer.disconnect();
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      resolve();
    };
    const observer = new MutationObserver(() => {
      if (!document.getElementById('splash')?.isConnected) finish();
    });
    observer.observe(document.body, { childList: true });
    // Respaldo por si el splash se ocultara sin quitarse del DOM.
    timeoutId = window.setTimeout(finish, 7000);
  });
}

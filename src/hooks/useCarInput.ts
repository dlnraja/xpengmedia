// Input helpers for in-car use: D-pad / steering-wheel key navigation, swipe
// gestures, long press, screen wake lock and a double-tap guard.
import { useCallback, useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), video[controls], iframe';

type Dir = 'left' | 'right' | 'up' | 'down';

function isVisible(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return false;
  const style = getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

/** Pick the closest focusable element in a direction (simple spatial navigation). */
export function findNext(from: DOMRect, candidates: { el: HTMLElement; rect: DOMRect }[], dir: Dir): HTMLElement | null {
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const { el, rect } of candidates) {
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    const primary = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    if (primary <= 1) continue;
    const secondary = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const score = primary + secondary * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  return best;
}

const KEY_DIR: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
const BACK_KEYS = new Set(['Escape', 'BrowserBack', 'GoBack', 'Backspace']);

function isTextInput(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type;
    return !['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'file', 'color'].includes(type);
  }
  return (el as HTMLElement).isContentEditable;
}

/**
 * Arrow keys move focus between controls, Enter activates (native), Escape /
 * Back goes back. Most car remotes and steering-wheel keys arrive as these
 * key events when the browser forwards them.
 */
export function useSpatialNavigation(onBack?: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const active = document.activeElement as HTMLElement | null;
      const dir = KEY_DIR[e.key];
      if (dir) {
        if (isTextInput(active)) return;
        if (active?.tagName === 'VIDEO' && (dir === 'left' || dir === 'right')) return; // seek
        const scope = (document.querySelector('[data-focus-trap="true"]') as HTMLElement | null) ?? document.body;
        const candidates = Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE))
          .filter((el) => el !== active && isVisible(el))
          .map((el) => ({ el, rect: el.getBoundingClientRect() }));
        if (!candidates.length) return;
        const fromRect = active && active !== document.body && scope.contains(active) ? active.getBoundingClientRect() : new DOMRect(0, 0, 0, 0);
        const next = findNext(fromRect, candidates, dir) ?? (active === document.body ? candidates[0]?.el ?? null : null);
        if (next) {
          e.preventDefault();
          next.focus({ preventScroll: true });
          next.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        }
        return;
      }
      if (BACK_KEYS.has(e.key)) {
        if (e.key === 'Backspace' && isTextInput(active)) return;
        if (onBack) {
          e.preventDefault();
          onBack();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onBack]);
}

export interface SwipeHandlers {
  onLeft?: () => void;
  onRight?: () => void;
  onUp?: () => void;
  onDown?: () => void;
}

/** Horizontal / vertical swipe detection with pointer events (works with gloves on capacitive screens). */
export function useSwipe<T extends HTMLElement>(handlers: SwipeHandlers, threshold = 70) {
  const ref = useRef<T | null>(null);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number; t: number } | null = null;
    const down = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      start = { x: e.clientX, y: e.clientY, t: Date.now() };
    };
    const up = (e: PointerEvent) => {
      if (!start) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      const dt = Date.now() - start.t;
      start = null;
      if (dt > 800) return;
      const h = handlersRef.current;
      if (Math.abs(dx) > Math.abs(dy) * 1.5 && Math.abs(dx) > threshold) (dx < 0 ? h.onLeft : h.onRight)?.();
      else if (Math.abs(dy) > Math.abs(dx) * 1.5 && Math.abs(dy) > threshold) (dy < 0 ? h.onUp : h.onDown)?.();
    };
    const cancel = () => (start = null);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    };
  }, [threshold]);
  return ref;
}

/**
 * Long press (default 550 ms) for context menus. Returns props to spread on
 * an element and a function telling whether the last press was long (to
 * cancel the click that follows).
 */
export function useLongPress(onLongPress: () => void, ms = 550) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const props = {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      origin.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = setTimeout(() => {
        fired.current = true;
        if (navigator.vibrate) navigator.vibrate(15);
        onLongPress();
      }, ms);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (origin.current && Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 12) clear();
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      if (!fired.current) {
        fired.current = true;
        onLongPress();
      }
    },
  };
  const consumeLongPress = () => {
    const v = fired.current;
    fired.current = false;
    return v;
  };
  return { props, consumeLongPress };
}

/** Keep the screen on while `active` (Screen Wake Lock API, when available). */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        /* refused (battery saver, not visible...) */
      }
    };
    const onVisible = () => {
      if (!cancelled && document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, [active]);
}

/** Ignore repeated taps within `ms` (moving car, bumps, gloves). */
export function useTapGuard(ms = 600) {
  const last = useRef(0);
  return useCallback(() => {
    const now = Date.now();
    if (now - last.current < ms) return false;
    last.current = now;
    return true;
  }, [ms]);
}

export async function toggleFullscreen(el?: HTMLElement | null) {
  const doc = document as Document & { webkitExitFullscreen?: () => Promise<void>; webkitFullscreenElement?: Element };
  if (document.fullscreenElement || doc.webkitFullscreenElement) {
    await (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
    return;
  }
  const target = (el ?? document.documentElement) as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  try {
    await (target.requestFullscreen?.() ?? target.webkitRequestFullscreen?.());
  } catch {
    /* refused */
  }
}

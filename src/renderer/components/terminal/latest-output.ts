import type { Terminal } from '@xterm/xterm';
import { terminalAtTail } from '../../lib/terminal-tail';

export function watchLatestOutput(term: Terminal, host: HTMLElement, onShow: (shown: boolean) => void, held: () => boolean = () => false): () => void {
  const settleMs = 1_500;
  let stopped = false;
  let away = false;
  let baseline = '';
  let unseen = false;
  let shown = false;
  let pointerDown = false;
  let gestureAt = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = 0;
  const atBottom = () => {
    const buffer = term.buffer.active;
    return buffer.type !== 'normal' || terminalAtTail(term);
  };
  const bottomScreen = () => {
    const buffer = term.buffer.active;
    let text = `${buffer.length}\n`;
    for (let y = buffer.baseY; y < buffer.baseY + term.rows; y++) text += `${buffer.getLine(y)?.translateToString(true) ?? ''}\n`;
    return text;
  };
  const show = (value: boolean) => { if (shown !== value) { shown = value; onShow(value); } };
  const reveal = () => {
    timer = undefined;
    if (stopped || !away || !unseen) return;
    const wait = gestureAt + settleMs - Date.now();
    if (pointerDown || wait > 0) { timer = setTimeout(reveal, pointerDown ? 250 : wait); return; }
    show(true);
  };
  const sync = (wrote = false) => {
    if (stopped || held()) return;
    if (atBottom()) {
      if (!away) return;
      away = false; unseen = false; baseline = '';
      if (timer) { clearTimeout(timer); timer = undefined; }
      show(false);
      return;
    }
    if (!away) { away = true; baseline = bottomScreen(); return; }
    if (wrote && !unseen && bottomScreen() !== baseline) {
      unseen = true; baseline = '';
      timer ??= setTimeout(reveal, Math.max(0, gestureAt + settleMs - Date.now()));
    }
  };
  const onViewportScroll = () => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; sync(); });
  };
  const onGesture = () => { gestureAt = Date.now(); };
  const onPointerDown = () => { pointerDown = true; gestureAt = Date.now(); };
  const onPointerUp = () => { if (pointerDown) { pointerDown = false; gestureAt = Date.now(); } };
  const onKey = (event: KeyboardEvent) => {
    if (['PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) gestureAt = Date.now();
  };
  const scrollListener = term.onScroll(() => sync());
  const parsedListener = term.onWriteParsed(() => sync(true));
  host.addEventListener('scroll', onViewportScroll, true);
  host.addEventListener('wheel', onGesture, { capture: true, passive: true });
  host.addEventListener('pointerdown', onPointerDown, true);
  host.addEventListener('keydown', onKey, true);
  window.addEventListener('pointerup', onPointerUp, true);
  window.addEventListener('pointercancel', onPointerUp, true);
  return () => {
    stopped = true;
    if (timer) clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
    scrollListener.dispose(); parsedListener.dispose();
    host.removeEventListener('scroll', onViewportScroll, true);
    host.removeEventListener('wheel', onGesture, true);
    host.removeEventListener('pointerdown', onPointerDown, true);
    host.removeEventListener('keydown', onKey, true);
    window.removeEventListener('pointerup', onPointerUp, true);
    window.removeEventListener('pointercancel', onPointerUp, true);
    onShow(false);
  };
}

/**
 * A timeout that waits for the page to be on screen. Browsers stop drawing hidden tabs but
 * keep running timers, so without this, moves pile up unseen and then all play at once.
 * Returns a function that cancels it.
 */
export function visibleTimeout(run: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const onChange = () => {
    if (document.hidden) return;
    document.removeEventListener("visibilitychange", onChange);
    timer = setTimeout(fire, 350);
  };
  const fire = () => {
    if (typeof document !== "undefined" && document.hidden) document.addEventListener("visibilitychange", onChange);
    else run();
  };
  timer = setTimeout(fire, ms);
  return () => {
    clearTimeout(timer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onChange);
  };
}

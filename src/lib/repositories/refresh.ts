// Refresh visible screens without overlapping requests or polling in the background.
export function refreshOps(load: () => Promise<void>, interval = 5000): () => void {
  let running = false;
  let stopped = false;
  const refresh = async () => {
    if (stopped || running || document.visibilityState === "hidden") return;
    running = true;
    try {
      await load();
    } finally {
      running = false;
    }
  };
  void refresh();
  const timer = window.setInterval(refresh, interval);
  window.addEventListener("focus", refresh);
  window.addEventListener("online", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    stopped = true;
    window.clearInterval(timer);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("online", refresh);
    document.removeEventListener("visibilitychange", refresh);
  };
}

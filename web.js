// Opened from the Home Screen on a foldable, the clock strip takes a slice off one side.
// Size the two halves from the whole screen, so the split still falls on the fold.
(() => {
  const root = document.documentElement.style, app = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const fit = () => {
    root.removeProperty('--c1'); root.removeProperty('--r1'); const w = innerWidth, h = innerHeight; if (!app() || w < 600) return;
    // An open iPhone Duo still reports the size of its small outer screen, so use the shape of the inner one (1314 by 924)
    const long = Math.max(w, h), scr = Math.max(screen.width, screen.height), full = scr >= long ? scr : Math.min(w, h) * 1314 / 924, strip = full - long;
    if (strip < 1 || strip > long * .2) return;
    if (w > h) root.setProperty('--c1', full / 2 + 'px'); else root.setProperty('--r1', full / 2 - strip + 'px');
  };
  fit(); addEventListener('resize', fit); addEventListener('load', () => { fit(); setTimeout(fit, 400); }); new ResizeObserver(fit).observe(document.documentElement);
})();

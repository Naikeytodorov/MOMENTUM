/* Keep the keyboard adaptation separate from render(), storage and sync. */
(() => {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const mobile = matchMedia('(max-width: 700px), (hover: none) and (pointer: coarse)');
  if (!vv) return; // still gets the CSS anti-auto-zoom fix
  const editable = el => el instanceof HTMLElement && !el.matches(':disabled,[readonly]') &&
    el.matches('textarea,input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=hidden],[type=button],[type=submit],[type=reset],[type=image],[type=date],[type=time],[type=month],[type=week],[type=datetime-local]),[contenteditable]:not([contenteditable=false])');
  const normalZoom = () => Math.abs(vv.scale - 1) < .02;
  let baseline = vv.height, width = root.clientWidth;
  let session = null, keyboard = false, frame = 0;
  let reveal = false, previousHeight = 0;
  function reset() {
    root.removeAttribute('data-soft-keyboard');
    for (const prop of ['--keyboard-top','--keyboard-height','--keyboard-bottom']) root.style.removeProperty(prop);
    keyboard = false; previousHeight = 0;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function begin(el) {
    if (!editable(el) || !mobile.matches || !normalZoom()) return;
    if (!session) {
      // Snapshot the underlying page before native keyboard panning.
      session = { dialog: el.closest('dialog[open]'), screen: document.body.dataset.screen,
        x: window.scrollX, y: window.scrollY, shown: false };
      baseline = Math.max(baseline, vv.height);
    }
    reveal = true;
    schedule();
  }
  function update() {
    frame = 0;
    if (!mobile.matches || !normalZoom()) {
      // Never fight a user's intentional pinch zoom.
      reset(); session = null; reveal = false; return;
    }
    if (Math.abs(width - root.clientWidth) > 40) {
      // Orientation/width changes invalidate the old height baseline.
      width = root.clientWidth; baseline = Math.max(vv.height, root.clientHeight);
    }
    const active = document.activeElement;
    const editing = editable(active);
    if (!session && editing) begin(active);
    const layoutHeight = root.clientHeight;
    const occluded = Math.max(0, layoutHeight - vv.height, baseline - vv.height);
    const visibleKeyboard = !!session && (editing || keyboard) && occluded >= 100;
    if (visibleKeyboard) {
      const top = Math.max(0, vv.offsetTop);
      const bottom = Math.max(0, layoutHeight - top - vv.height);
      root.style.setProperty('--keyboard-top', top + 'px');
      root.style.setProperty('--keyboard-height', vv.height + 'px');
      root.style.setProperty('--keyboard-bottom', bottom + 'px');
      root.setAttribute('data-soft-keyboard', '');
      const first = !keyboard;
      keyboard = true;
      session.shown = true;
      // Only reveal the field if it is clipped in its popup. No page-wide
      // scrollIntoView, and no repeated scrolling while the user is typing.
      const dialog = active?.closest('dialog[open]');
      if (dialog && (first || reveal || vv.height < previousHeight - 2)) {
        const a = active.getBoundingClientRect(), d = dialog.getBoundingClientRect();
        const topLimit = Math.max(d.top, top) + 12;
        const bottomLimit = Math.min(d.bottom, top + vv.height) - 12;
        if (a.bottom > bottomLimit) dialog.scrollTop += a.bottom - bottomLimit;
        else if (a.top < topLimit) dialog.scrollTop -= topLimit - a.top;
      }
      previousHeight = vv.height;
    } else {
      const wasKeyboard = keyboard;
      reset();
      if (wasKeyboard && session?.shown && session.dialog &&
          session.screen === document.body.dataset.screen) {
        // Only undo browser-induced document panning behind a modal; preserve
        // normal scrolling on workout/journal/profile pages.
        const {x,y} = session;
        if (Math.abs(window.scrollY-y)>1 || Math.abs(window.scrollX-x)>1)
          window.scrollTo({left:x,top:y,behavior:'instant'});
      }
      if (!editing || wasKeyboard) session = null;
      if (!editing || wasKeyboard) baseline = vv.height;
    }
    reveal = false;
  }
  // Delegated listeners cover all dynamically generated forms.
  document.addEventListener('focusin', e => begin(e.target), true);
  document.addEventListener('focusout', schedule, true);
  document.addEventListener('close', schedule, true);
  vv.addEventListener('resize', schedule);
  vv.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', schedule);
  mobile.addEventListener?.('change', schedule);
  schedule();
})();

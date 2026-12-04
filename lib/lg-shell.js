/* LayerGryph app shell: the parts every phone app shares.
 * Synced into each app's lib/ by tools/build.js. Edit it here (_shell/lib), never in an app's copy.
 *
 *   LG.esc(s) LG.uid()                       safe HTML text, short ids
 *   LG.openSheet(html, onMount) LG.closeSheet()   bottom sheets sized to the VISIBLE screen, ✕ on every sheet;
 *                                            a `.sheethead` child stays fixed on top, a `.sticky` child stays fixed at the bottom
 *   LG.toast(text, undo)                     toast with an optional Undo button
 *   LG.applyTheme(mode, skin)                mode: auto|light|dark; skin: one of LG.themes() (the look); ?theme=<skin> previews one
 *   LG.themes()                              the looks this app ships, from <meta name="app-themes">
 *   LG.pressable(el)                         visible + felt press on a button (iPhone shows none by default)
 *   LG.buildCheck(build)                     reload once if a cached page and a newer script disagree
 *   LG.registerSW()                          offline support
 *   LG.params                                URLSearchParams of the page (direct links: ?tab= &sheet= &onb=1 ...)
 */
(function (root) {
  'use strict';
  const doc = root.document;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const params = new URLSearchParams(root.location.search);
  const layer = () => doc.getElementById('layer') || doc.body.appendChild(Object.assign(doc.createElement('div'), { id: 'layer' }));

  // ---- sheets: sized to visualViewport, because iPhone browsers draw their toolbars over the page ----
  function fitViewport() {
    const vv = root.visualViewport, r = doc.documentElement.style;
    r.setProperty('--vvh', (vv ? vv.height : root.innerHeight) + 'px'); r.setProperty('--vvt', (vv ? vv.offsetTop : 0) + 'px');
  }
  if (root.visualViewport) { root.visualViewport.addEventListener('resize', fitViewport); root.visualViewport.addEventListener('scroll', fitViewport); }
  root.addEventListener('resize', fitViewport); fitViewport();

  function openSheet(html, onMount) {
    fitViewport();
    const L = layer();
    L.innerHTML = `<div class="scrim"><div class="sheet" role="dialog" aria-modal="true"><div class="sheettop"><div class="grab"></div><button class="xbtn" aria-label="Close">✕</button></div><div class="sbody">${html}</div></div></div>`;
    const scrim = L.firstChild, sheet = scrim.firstChild, body = sheet.querySelector('.sbody');
    sheet.querySelector('.xbtn').onclick = closeSheet;
    const head = body.querySelector(':scope > .sheethead'), foot = body.querySelector(':scope > .sticky');
    if (head) sheet.insertBefore(head, body);
    if (foot) sheet.appendChild(foot);
    scrim.addEventListener('click', e => { if (e.target === scrim) closeSheet(); });
    const h = sheet.querySelector('h3'); sheet.setAttribute('aria-label', h ? h.textContent.trim() : 'Panel');
    onMount && onMount(sheet);
    return sheet;
  }
  function closeSheet() { layer().innerHTML = ''; doc.onkeydown = null; }

  // ---- toasts ----
  let toastTimer;
  function toast(text, undo) {
    doc.querySelectorAll('.toast').forEach(t => t.remove());
    const t = doc.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button class="undo">Undo</button>' : ''}`;
    if (undo) t.querySelector('button').onclick = () => { t.remove(); undo(); };
    doc.body.appendChild(t); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 4500);
  }

  // ---- themes: mode (light/dark) + skin (the look: a themes/<skin>.css file loaded last) ----
  function themes() { const m = doc.querySelector('meta[name="app-themes"]'); return m ? m.content.split(',').map(s => s.trim()).filter(Boolean) : []; }
  let lastMode = 'auto', lastSkin = null;
  function applyTheme(mode, skin) {
    lastMode = mode || lastMode;
    const dark = lastMode === 'dark' || (lastMode === 'auto' && root.matchMedia('(prefers-color-scheme: dark)').matches);
    doc.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const list = themes(), preview = params.get('theme');
    let want = preview && list.includes(preview) ? preview : (skin !== undefined ? skin : lastSkin);
    if (!list.includes(want)) want = list[0];
    lastSkin = skin !== undefined ? skin : lastSkin;
    const link = doc.getElementById('lg-theme');
    if (link && want && doc.documentElement.dataset.skin !== want) {
      const b = (link.getAttribute('href').split('?')[1] || '');
      link.onload = barColor;
      link.setAttribute('href', `themes/${want}.css${b ? '?' + b : ''}`);
      doc.documentElement.dataset.skin = want;
    }
    barColor();
    return want;
  }
  function barColor() {   // the phone's status bar follows the theme's background
    const tc = getComputedStyle(doc.documentElement).getPropertyValue('--bg1').trim();
    if (tc) doc.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.removeAttribute('media'); m.setAttribute('content', tc); });
  }
  root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme());

  // ---- press feedback ----
  function pressable(b) {
    b.addEventListener('pointerdown', () => { b.classList.add('press'); try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(8); } catch (e) {} });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => b.addEventListener(t, () => setTimeout(() => b.classList.remove('press'), 90)));
  }

  // ---- build check: the page (styles) and the script (logic) must be the same build. GitHub Pages caches pages for
  // 10 minutes, so a phone can pair an old cached page with a newer script: reload once, bypassing the cache. ----
  function buildCheck(build) {
    const m = doc.querySelector('meta[name="app-build"]'), page = m && m.content;
    let tried = null; try { tried = sessionStorage.getItem('lg-build-reload'); } catch (e) {}
    if (page !== build && tried !== build && navigator.onLine) {
      try { sessionStorage.setItem('lg-build-reload', build); } catch (e) {}
      const u = new URL(root.location.href); u.searchParams.set('v', build + '-' + Date.now()); root.location.replace(u.toString());
      return false;
    }
    return true;
  }
  function registerSW() { if ('serviceWorker' in navigator && root.location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {}); }

  root.LG = { esc, uid, params, fitViewport, openSheet, closeSheet, toast, themes, applyTheme, pressable, buildCheck, registerSW };
})(window);

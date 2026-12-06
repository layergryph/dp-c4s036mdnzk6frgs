/* LayerGryph Daily Planner: the app (screens, sheets, actions). Time maths in engine.js (proved by tests/model.js),
 * storage in store.js, the example day in starter-data.js. Logic: SPEC.md (owner approved 2026-12-03).
 * Draft 1: two Today structures (?ui=a runway rows, ?ui=b day stack) and three looks (Daylight, Tide, Oat). */
(function () {
  'use strict';
  const APP_BUILD = '13';
  const SAMPLE_FULL = true;   // release builds switch this off: buyers start with the starter routines only
  const E = window.DPEngine, S = window.DPStore, LG = window.LG;
  const $ = s => document.querySelector(s), app = $('#app');
  const esc = LG.esc, uid = LG.uid, toast = LG.toast, openSheet = LG.openSheet, closeSheet = LG.closeSheet, qp = LG.params;
  const pad = n => String(n).padStart(2, '0');
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], DAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const GUESSES = [5, 15, 30, 45, 60, 90, 120];
  // build 8: a repeat button for tasks (the engine has always supported repeats)
  const REPEATS = [['no', 'No'], ['day', 'Every day'], ['weekdays', 'Weekdays'], ['week', 'Weekly'], ['month', 'Monthly']];
  const repeatKey = r => !r ? 'no' : r.every === 'day' ? 'day' : r.every === 'weekdays' ? 'weekdays' : r.every === 'days' && (r.days || []).length === 1 ? 'week' : r.every === 'month' ? 'month' : 'custom';
  const repeatRule = (k, day) => k === 'day' ? { every: 'day' } : k === 'weekdays' ? { every: 'weekdays' } : k === 'week' ? { every: 'days', days: [E.dow(day)] } : k === 'month' ? { every: 'month', day: +day.slice(8, 10) } : null;
  const repeatChips = (cur, extra) => `<div class="chips">${REPEATS.concat(cur === 'custom' ? [['custom', 'Custom']] : []).map(([v, l]) => `<button class="chip ${cur === v ? 'on' : ''}" data-rep="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>${extra || ''}`;
  const AREAS = ['Home', 'Work', 'Health', 'Errands', 'People', 'Me'];
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
  const PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>';

  let state = null, view = { tab: 'today', ahead: 0 }, skipNow = [], ticker = null;

  // ---------- clock ----------
  const wall = () => { const d = new Date(); return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, min: d.getHours() * 60 + d.getMinutes(), ms: d.getTime() }; };
  const nowP = () => { const w = wall(); return { ...E.plannerNow(w.date, w.min, state.settings), ms: w.ms }; };
  const today = () => nowP().date;
  const viewDate = () => E.addDays(today(), view.ahead);
  const dateLabel = d => { const n = Math.round((Date.parse(d) - Date.parse(today())) / 864e5);
    const base = `${DAYS_LONG[E.dow(d)]} ${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;
    return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : base; };
  const longDate = d => `${DAYS_LONG[E.dow(d)]} ${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]}`;
  const fmt = E.fmt, clock = E.clock;
  const hm = m => `${pad(Math.floor((m % 1440) / 60))}:${pad(m % 60)}`;
  const parseHM = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); return m ? +m[1] * 60 + +m[2] : null; };

  // ---------- data ----------
  function upgrade(s) {
    s.settings = { dayStart: 450, dayEnd: 1350, busy: {}, room: 20, weekStart: 1, learn: true, theme: 'auto', ...(s.settings || {}) };
    for (const k of ['tasks', 'appts', 'routines', 'habits', 'habitTicks', 'log']) s[k] = s[k] || [];
    s.routineTicks = s.routineTicks || {}; s.routineSkip = s.routineSkip || {}; s.light = s.light || {};
    return s;
  }
  const T = id => state.tasks.find(t => t.id === id);
  const A = id => state.appts.find(a => a.id === id);
  const R = id => state.routines.find(r => r.id === id);
  const clone = () => JSON.parse(JSON.stringify(state));
  async function commit(next, msg) {
    const before = state; state = next; await S.save(state); render();
    if (msg) toast(msg, async () => { state = before; await S.save(state); render(); toast('Undone'); });
  }
  const demoState = () => { const d = upgrade(window.DP_DEMO(today(), E)); d.settings.theme = state ? state.settings.theme : 'auto'; d.settings.skin = state ? state.settings.skin : undefined; d.settings.demoBuild = APP_BUILD; return d; };

  // the day's numbers for the date on screen (today counts from now; other days are planned ahead)
  function dayNow(d) {
    const n = nowP();
    return E.day(state, d, d === n.date ? { now: n.min, nowMs: n.ms } : { nowMs: n.ms });
  }

  // ---------- task moves (repeats: log the date, copy one-offs) ----------
  function moveItem(s, id, from, to) {   // to: date | null (Inbox) | 'gone'
    const t = s.tasks.find(x => x.id === id); if (!t) return s;
    if (t.repeat) {
      s.log = s.log.filter(l => !(l.task === id && l.date === from));
      s.log.push({ task: id, date: from, status: to === 'gone' ? 'gone' : 'moved', doneAt: Date.now() });
      if (to !== 'gone') s.tasks.push({ ...JSON.parse(JSON.stringify(t)), id: uid(), repeat: null, day: to, status: 'open', moved: 1, from: id, timer: null });
      return s;
    }
    if (to === 'gone') { t.status = 'gone'; t.timer = null; return s; }
    if (t.day && to !== t.day) t.moved = (t.moved || 0) + 1;
    t.day = to; t.order = Date.now() % 1e9;
    return s;
  }
  function finish(s, id, date, actual) {
    const t = s.tasks.find(x => x.id === id); if (!t) return s;
    if (t.repeat) { s.log = s.log.filter(l => !(l.task === id && l.date === date)); s.log.push({ task: id, date, status: 'done', actual: actual || null, doneAt: Date.now() }); return s; }
    t.status = 'done'; t.doneAt = Date.now(); t.actual = actual || null; t.timer = null;
    return s;
  }
  function doneTask(id, date) {
    const t = T(id); if (!t) return;
    const used = t.repeat ? 0 : E.spent(t.timer, Date.now());
    if (used > 0) return commit(finish(clone(), id, date, used), `Done: ${t.title} (${fmt(used)})`);
    if (!(t.guess > 0)) return commit(finish(clone(), id, date, null), `Done: ${t.title}`);
    // the one-line question (skippable)
    const before = state;
    const s = finish(clone(), id, date, null); state = s; S.save(state); render();
    openSheet(`<div class="sheethead"><h2>Done! How long did it take?</h2><p class="note">You guessed ${fmt(t.guess)}. This teaches "my timing".</p></div>
      <div class="howlong">${[['quicker', 'Quicker'], ['right', 'About right'], ['longer', 'Longer'], ['much', 'Much longer']].map(([k, l]) => `<button class="chip big" data-hl="${k}">${l}</button>`).join('')}</div>
      <div class="sticky"><button class="btn" data-hl="skip">Skip</button></div>`, sh => {
      sh.onclick = async e => { const b = e.target.closest('[data-hl]'); if (!b) return; closeSheet();
        if (b.dataset.hl !== 'skip') { const s2 = clone(); finish(s2, id, date, E.chipActual(t.guess, b.dataset.hl)); state = s2; await S.save(state); render(); }
        toast(`Done: ${t.title}`, async () => { state = before; await S.save(state); render(); toast('Undone'); }); };
    });
  }
  function tickRoutine(rid, sid, d) {
    const s = clone(), k = rid + '|' + d, cur = s.routineTicks[k] || [];
    s.routineTicks[k] = cur.includes(sid) ? cur.filter(x => x !== sid) : cur.concat(sid);
    return commit(s, null);
  }
  function answerRoutine(rid, d, done) {   // build 8: a routine whose time has passed asks once
    const s = clone(), k = rid + '|' + d, rt = s.routines.find(x => x.id === rid);
    if (done) { s.routineTicks[k] = rt.steps.map(x => x.id); delete s.routineSkip[k]; } else s.routineSkip[k] = true;
    return commit(s, done ? `${rt.name}: done` : `${rt.name}: skipped today`);
  }
  function tickHabit(hid, d) {
    const s = clone(), has = s.habitTicks.some(x => x.habit === hid && x.date === d);
    s.habitTicks = has ? s.habitTicks.filter(x => !(x.habit === hid && x.date === d)) : s.habitTicks.concat({ habit: hid, date: d });
    return commit(s, has ? 'Habit unticked' : null);
  }

  // ---------- looks: Daylight's paper follows the user's own day ----------
  function paper() {
    const s = state.settings, n = nowP();
    if (s.paperLock) return s.paperLock;
    if (n.min < s.dayStart || n.min >= s.dayEnd) return 'night';
    if (n.min < s.dayStart + 120) return 'dawn';
    if (n.min >= s.dayEnd - 150) return 'dusk';
    return 'day';
  }
  function applyLook() {
    const p = paper();
    document.documentElement.setAttribute('data-paper', p === 'night' ? 'day' : p);
    let mode = state.settings.theme || 'auto';
    if (mode === 'auto' && p === 'night' && (state.settings.skin || LG.themes()[0]) === 'daylight' && !qp.get('theme')) mode = 'dark';
    LG.applyTheme(mode, state.settings.skin);
  }

  // ---------- pieces ----------
  const partLine = p => {
    if (p.kind === 'routine') return `${p.stepsLeft} step${p.stepsLeft === 1 ? '' : 's'} left · ${fmt(p.minutes)}`;
    const bits = [];
    if (p.start != null) bits.push('at ' + clock(p.start));
    if (!p.guess) bits.push('no guess, counted as 15 min');
    else if (p.realistic !== p.guess) bits.push(`${fmt(p.realistic)} <span class="muted">(you guessed ${fmt(p.guess)})</span>`);
    else bits.push(fmt(p.realistic));
    if (p.spent) bits.push(`${fmt(p.spent)} done`);
    return bits.join(' · ');
  };
  function fitLine(r) {
    if (r.window <= 0) return `<p class="fitline done"><b>Day done</b> · rest well</p>`;
    if (r.fit >= 0) return `<p class="fitline ok"><b>Fits</b> · ${fmt(r.fit)} spare</p>`;
    return `<button class="fitline over" data-act="fit"><b>Over by ${fmt(-r.fit)}</b> <span class="mif">Make it fit ›</span></button>`;
  }
  function sums(r) {
    return `<button class="sums" data-act="parts">
      <span><i>Free</i><b>${fmt(r.free)}</b></span><span class="op">−</span><span><i>Room ${r.room}%</i><b>${fmt(r.free - r.usable)}</b></span><span class="op">−</span><span><i>Planned</i><b>${fmt(r.planned)}</b></span></button>`;
  }
  // H · minimal: one big answer, one thin line, one quiet sentence. Same sum, nothing else.
  function minimalHero(r) {
    if (r.window <= 0) return `<p class="mz"><b>Day done</b></p><p class="mzs">Rest well.</p>`;
    const room = r.free - r.usable, over = Math.max(0, -r.fit), spare = Math.max(0, r.fit), planned = Math.min(r.planned, r.usable);
    const seg = (cls, m) => m > 0 ? `<i class="${cls}" style="flex-grow:${m}"></i>` : '';
    const ans = r.fit >= 0 ? `<b>${fmt(spare)}</b> spare` : `<b>Over by ${fmt(over)}</b>`;
    return `<button class="mz ${r.fit < 0 ? 'over' : ''}" data-act="${r.fit < 0 ? 'fit' : 'parts'}">${ans}</button>
      <div class="mzl" aria-hidden="true">${seg('p', planned)}${seg('s', spare)}${seg('r', room)}${seg('o', over)}</div>
      <p class="mzs">${fmt(r.free)} free · ${fmt(r.planned)} planned · ${fmt(room)} breathing room${r.fit < 0 ? ' · <button class="lnk" data-act="fit">Make it fit</button>' : ''}</p>`;
  }
  // structure A: the day as rows of 15-minute blocks (2 hours a row), the end-of-day line, then the spill
  function runwayRows(r) {
    const rw = E.runway(r), start = Math.floor(rw.start / 60) * 60, end = rw.end, spill = rw.spill;
    const typeAt = m => { let best = null, cov = 0;
      for (const sg of rw.segments) { const o = Math.min(sg.to, m + 15) - Math.max(sg.from, m); if (o > cov) { cov = o; best = sg; } }
      return cov >= 5 ? best : null; };
    const cells = [];
    for (let m = start; m < end; m += 15) {
      if (m + 15 <= rw.start) { cells.push({ cls: 'past', m }); continue; }
      const sg = typeAt(m), t = sg ? sg.type : 'free';
      cells.push({ cls: t === 'task' || t === 'routine' ? 'plan' : t === 'busy' ? 'fixed' : t === 'room' ? 'room' : 'free', m, id: sg && sg.id });
    }
    const spillCells = Math.ceil(spill / 15);
    let rows = '';
    for (let i = 0; i < cells.length; i += 8) {
      const row = cells.slice(i, i + 8);
      rows += `<div class="rrow"><span class="rt">${clock(row[0].m).replace(':00', '')}</span><div class="rcells">${row.map(c => `<i class="c ${c.cls}"></i>`).join('')}</div></div>`;
    }
    const endRow = `<div class="rend"><span class="rt">${clock(end).replace(':00', '')}</span><b>End of day</b></div>`;
    const spillRow = spillCells ? `<div class="rrow spill"><span class="rt">+${fmt(spill)}</span><div class="rcells">${Array.from({ length: Math.min(spillCells, 16) }, () => '<i class="c over"></i>').join('')}</div></div>` : '';
    return `<div class="runway" role="img" aria-label="${r.fit >= 0 ? `Your plan fits, ${fmt(r.fit)} spare` : `Your plan is ${fmt(-r.fit)} over`}">${rows}${endRow}${spillRow}</div>
      <div class="legend"><span><i class="c plan"></i>Planned</span><span><i class="c fixed"></i>Busy</span><span><i class="c room"></i>Room</span><span><i class="c free"></i>Free</span>${spill ? '<span><i class="c over"></i>Won\'t fit</span>' : ''}</div>`;
  }
  // structure B: the day stack, a glass the size of your free time that the plan fills, over the rim = won't fit
  function stack(r) {
    const cap = Math.max(1, r.free), over = Math.max(0, -r.fit), roomMin = r.free - r.usable;
    const H = 300, scale = H / Math.max(cap, r.planned + roomMin, 60);
    const parts = r.parts.filter(p => p.minutes > 0);
    let y = 0, blocks = '';
    for (const p of parts) {
      const h = p.minutes * scale, top = H - y - h, isOver = y + h > (r.usable * scale) + 0.5;
      const cut = isOver ? Math.max(0, (r.usable * scale) - y) : h;
      blocks += `<div class="sb ${p.kind}" style="bottom:${y.toFixed(1)}px;height:${cut.toFixed(1)}px" data-part="${p.id}"></div>`;
      if (isOver) blocks += `<div class="sb over" style="bottom:${(y + cut + roomMin * scale).toFixed(1)}px;height:${(h - cut).toFixed(1)}px"></div>`;
      y += h; void top;
    }
    const usableY = r.usable * scale, rimY = cap * scale;
    return `<div class="stack" style="height:${Math.max(rimY, y + roomMin * scale) + 8}px" role="img" aria-label="${r.fit >= 0 ? `Fits, ${fmt(r.fit)} spare` : `${fmt(over)} over`}">
      <div class="glass" style="height:${rimY.toFixed(1)}px"><div class="roomband" style="bottom:${usableY.toFixed(1)}px;height:${(rimY - usableY).toFixed(1)}px"></div></div>
      ${blocks}<div class="rim" style="bottom:${rimY.toFixed(1)}px"></div></div>`;
  }
  // ---------- draft 3 (2026-12-04): five more Today pictures of the same sum (C–G) ----------
  // The day as segments from the start of the day to its end: past, busy, planned, room, free; spill sits past the end.
  function daySegs(r) {
    const rw = E.runway(r), S = Math.min(state.settings.dayStart, rw.start), out = [];
    if (rw.start > S) out.push({ type: 'past', from: S, to: rw.start });
    let at = rw.start;
    for (const sg of rw.segments.filter(x => x.type !== 'spill' && x.to > rw.start)) {
      const f = Math.max(sg.from, rw.start); if (f > at + 1e-9) out.push({ type: 'free', from: at, to: f });
      out.push({ ...sg, from: f }); at = Math.max(at, sg.to); }
    if (rw.end > at + 1e-9) out.push({ type: 'free', from: at, to: rw.end });
    return { rw, S, segs: out, spill: rw.segments.filter(x => x.type === 'spill') };
  }
  const segCls = t => ({ past: 'past', free: 'free', busy: 'fixed', task: 'plan', routine: 'plan rt', room: 'room', spill: 'over' }[t] || 'free');
  const titleOf = (r, id) => { const p = r.parts.find(x => x.id === id); return p ? p.title + (p.kind === 'routine' ? ' routine' : '') : ''; };
  const apptAt = (d, m) => state.appts.find(a => a.date === d && m >= a.start - (a.travel || 0) - 1 && m < a.end + (a.back || 0));
  const fitLabel = r => r.fit >= 0 ? `Your plan fits, ${fmt(r.fit)} spare` : `Your plan is ${fmt(-r.fit)} over`;
  const HATCH = id => `<defs><pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" class="hbg"/><rect width="3.5" height="7" class="hln"/></pattern></defs>`;

  // C: Sun arc. The day rises from your start (left) to the end of the day (right); what won't fit sinks under the horizon.
  function sunArc(r, d) {
    const { rw, S, segs, spill } = daySegs(r), cx = 170, cy = 172, R = 138, span = Math.max(1, rw.end - S);
    const below = Math.min(0.42 * Math.PI, Math.PI * rw.spill / span), k = rw.spill ? below / (Math.PI * rw.spill / span) : 1;
    const ang = m => m <= rw.end ? Math.PI * (1 - (m - S) / span) : -Math.PI * (m - rw.end) / span * k;
    const P = (a, rr = R) => `${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy - rr * Math.sin(a)).toFixed(1)}`;
    const arc = (a0, a1, rr = R) => `M${P(a0, rr)}A${rr} ${rr} 0 ${a0 - a1 > Math.PI ? 1 : 0} 1 ${P(a1, rr)}`;
    // build 5: one calm track. Neighbouring pieces of the same kind merge (no chopped blocks), a thin card-coloured gap
    // separates kinds, the ends are round, and "now" sits ON the track.
    const kind = t => ({ task: 'plan', routine: 'plan', busy: 'fixed', room: 'plan', past: 'past' }[t] || 'free'), runs = [];   // room travels with the plan here, so the stretch reads as one
    for (const sg of segs) { const k = kind(sg.type), last = runs[runs.length - 1];
      if (last && last.k === k && Math.abs(last.to - sg.from) < 1) last.to = sg.to; else runs.push({ k, from: sg.from, to: sg.to }); }
    const g = 0.012; let body = `<path d="${arc(Math.PI, 0)}" class="a track"/>`;
    for (const x of runs) { if (x.k === 'free') continue; const a0 = ang(x.from) - (x.from > S ? g : 0), a1 = ang(x.to) + (x.to < rw.end ? g : 0); if (a0 - a1 < 0.004) continue;
      body += x.k === 'room' ? `<path d="${arc(a0, a1)}" class="a roombg"/><path d="${arc(a0, a1)}" class="a roomdot"/>` : `<path d="${arc(a0, a1)}" class="a ${x.k}"/>`; }
    if (spill.length) { const a0 = ang(rw.end) - g, a1 = ang(rw.end + rw.spill);
      body += `<path d="${arc(a0, a1)}" class="a spillo"/><path d="${arc(a0, a1)}" class="a spill" stroke="url(#dph-c)"/>`; }
    const depth = rw.spill ? R * Math.sin(Math.min(below, Math.PI / 2)) + 34 : 30, H = cy + depth;
    const n = d === today() ? nowP().min : null;
    const sun = n != null && n >= S && n <= rw.end ? (([x, y]) => `<circle cx="${x}" cy="${y}" r="13" class="sunring"/><circle cx="${x}" cy="${y}" r="5.5" class="sun"/>`)(P(ang(n)).split(' ')) : '';
    const ticks = [720, 1080].filter(m => m > S + 30 && m < rw.end - 30).map(m => { const [x, y] = P(ang(m), R - 30).split(' '); return `<text x="${x}" y="${(+y + 4).toFixed(1)}" class="atk">${clock(m).replace(':00', '')}</text>`; }).join('');
    return `<div class="sunarc" role="img" aria-label="${fitLabel(r)}"><svg viewBox="0 -14 340 ${(H + 14).toFixed(0)}">${HATCH('dph-c')}
      <line x1="4" y1="${cy}" x2="336" y2="${cy}" class="hz"/>${body}${sun}${ticks}
      <text x="${cx}" y="${cy - 52}" class="abig">${fmt(r.window)}</text><text x="${cx}" y="${cy - 30}" class="asub">left in your day</text>
      <text x="${cx - R}" y="${cy + 20}" class="aend" text-anchor="middle">${clock(S)}</text><text x="${rw.spill ? cx + R - 26 : cx + R}" y="${cy + 20}" class="aend" text-anchor="${rw.spill ? 'end' : 'middle'}">${rw.spill ? '' : 'End '}${clock(rw.end)}</text>
      ${rw.spill ? `<text x="${cx + R - 30}" y="${(cy + depth - 12).toFixed(0)}" class="aover" text-anchor="end">+${fmt(rw.spill)} after the end of the day</text>` : ''}</svg></div>
      <div class="legend"><span><i class="c plan"></i>Planned + room</span><span><i class="c fixed"></i>Busy</span><span><i class="c free"></i>Free</span>${rw.spill ? '<span><i class="c over"></i>Won\'t fit</span>' : ''}</div>`;
  }

  // D: Timeline. A calendar column: each thing at its real time and real length; won't-fit hangs under the end-of-day line.
  function timeline(r, d) {
    const { rw, S, segs, spill } = daySegs(r), PX = 0.6, top = Math.floor(S / 60) * 60, y = m => ((m - top) * PX).toFixed(1);
    const endAll = rw.end + rw.spill, H = (endAll - top) * PX + 14;
    let hours = ''; for (let m = top; m <= rw.end; m += 60) hours += `<div class="th" style="top:${y(m)}px"><span>${clock(m).replace(':00', '')}</span></div>`;
    let blocks = '';
    for (const sg of segs.filter(x => x.type !== 'free')) { const h = (sg.to - sg.from) * PX; if (h < 1) continue;
      const c = segCls(sg.type); let lab = '';
      if (c.startsWith('plan') && h >= 15) lab = `<b>${esc(titleOf(r, sg.id))}</b>${h >= 30 ? `<i>${clock(sg.from)} · ${fmt(Math.round(sg.to - sg.from))}</i>` : ''}`;
      if (c === 'fixed' && h >= 15) { const a = apptAt(d, sg.from + 1); lab = `<b>${a ? esc(a.title) : 'Busy'}</b>${h >= 30 ? `<i>${clock(sg.from)}–${clock(sg.to)}</i>` : ''}`; }
      blocks += `<div class="tb ${c}" style="top:${y(sg.from)}px;height:${Math.max(2, h - 2).toFixed(1)}px">${lab}</div>`; }
    for (const sg of spill) { const h = (sg.to - sg.from) * PX; if (h < 1) continue;
      blocks += `<div class="tb over" style="top:${y(sg.from)}px;height:${Math.max(2, h - 2).toFixed(1)}px">${h >= 15 ? `<b>${esc(titleOf(r, sg.id))}</b>` : ''}</div>`; }
    const n = d === today() ? nowP().min : null;
    return `<div class="tline" style="height:${H.toFixed(0)}px" role="img" aria-label="${fitLabel(r)}">${hours}<div class="tcol">${blocks}</div>
      ${n != null && n >= top && n <= rw.end ? `<div class="tnow" style="top:${y(n)}px"><span>Now</span></div>` : ''}
      <div class="tend" style="top:${y(rw.end)}px"><span>End of day</span></div>
      ${rw.spill ? `<div class="tover" style="top:${(+y(rw.end) + 6).toFixed(1)}px">+${fmt(rw.spill)} won't fit</div>` : ''}</div>`;
  }

  // E: Receipt. The day's sum written out like a till receipt, stamped with the answer.
  function receipt(r, d) {
    const busy = Math.max(0, r.window - r.free), parts = r.parts.filter(p => p.minutes > 0);
    const line = (a, b, cls = '') => `<div class="rl ${cls}"><span>${a}</span><b>${b}</b></div>`;
    return `<div class="receipt" role="group" aria-label="How your day adds up">
      <div class="rh"><span>${esc(longDate(d))}</span><span>Daily Planner</span></div>
      ${line('Left in your day', fmt(r.window))}${line('Busy, appointments, travel', '− ' + fmt(busy))}${line('Free', fmt(r.free), 'sub')}
      ${line(`Breathing room ${r.room}%`, '− ' + fmt(r.free - r.usable))}${line('You can plan', fmt(r.usable), 'tot')}
      <div class="rcut"></div>
      ${parts.map(p => line(`${esc(p.title)}${p.kind === 'routine' ? ' routine' : ''}${p.guess && p.realistic !== p.guess ? ` <i>(guessed ${fmt(p.guess)})</i>` : ''}`, fmt(p.minutes))).join('')}
      ${line('Planned', fmt(r.planned), 'tot')}
      <div class="rcut"></div>
      ${r.window <= 0 ? '<div class="stamp ok">Day done</div>' : r.fit >= 0 ? `<div class="stamp ok">Fits · ${fmt(r.fit)} spare</div>` : `<button class="stamp" data-act="fit">Over by ${fmt(-r.fit)}<small>Make it fit ›</small></button>`}
      <p class="rfoot">Times use your timing ×${r.timing.value}. Tap any task below to change it.</p></div>`;
  }

  // F: Morning / Afternoon / Evening. Three smaller pieces of the day, each with its own bar and its own list.
  function dayParts(r, d) {
    const { rw, S, segs, spill } = daySegs(r);
    const buckets = [['Morning', S, Math.max(S, 720)], ['Afternoon', Math.max(S, 720), Math.max(S, 1020)], ['Evening', Math.max(S, 1020), rw.end]].filter(b => b[2] > b[1]);
    const html = buckets.map(([name, a, b]) => {
      const inB = segs.map(sg => ({ ...sg, from: Math.max(a, sg.from), to: Math.min(b, sg.to) })).filter(sg => sg.to - sg.from > 0.5);
      const sum = t => inB.filter(sg => t.includes(sg.type)).reduce((x, sg) => x + sg.to - sg.from, 0);
      const open = Math.round(sum(['free', 'room'])), planned = Math.round(sum(['task', 'routine'])), past = b <= rw.start;
      const names = []; for (const sg of inB) if ((sg.type === 'task' || sg.type === 'routine') && !names.includes(sg.id)) names.push(sg.id);
      return `<div class="dp ${past ? 'gone' : ''}"><div class="dph"><b>${name}</b><span>${clock(a).replace(':00', '')}–${clock(b).replace(':00', '')}</span><i>${past ? 'Done' : !planned && !open ? 'Busy' : `${fmt(planned)} planned · ${fmt(open)} open`}</i></div>
        <div class="dpbar">${inB.map(sg => `<i class="c ${segCls(sg.type)}" style="flex:${(sg.to - sg.from).toFixed(1)}"></i>`).join('')}</div>
        ${names.length ? `<div class="dpl">${names.map(id => `<span>${esc(titleOf(r, id))}</span>`).join('')}</div>` : ''}</div>`; }).join('');
    const sp = []; for (const sg of spill) if (!sp.includes(sg.id)) sp.push(sg.id);
    return `<div class="dparts" role="group" aria-label="${fitLabel(r)}">${html}
      ${rw.spill ? `<div class="dp spillp"><div class="dph"><b>Won't fit today</b><i>${fmt(rw.spill)}</i></div><div class="dpbar"><i class="c over" style="flex:1"></i></div><div class="dpl">${sp.map(id => `<span>${esc(titleOf(r, id))}</span>`).join('')}</div></div>` : ''}</div>`;
  }

  // G: Packing box. A box the size of your free time; each task is a tile sized by its minutes; what won't fit waits in the tray.
  function treemap(items, x, y, w, h, out) {
    if (!items.length) return out;
    if (items.length === 1) { out.push({ ...items[0], x, y, w, h }); return out; }
    const tot = items.reduce((a, b) => a + b.v, 0); let acc = 0, i = 0;
    while (i < items.length - 1 && acc + items[i].v <= tot / 2) acc += items[i++].v;
    if (i === 0) acc = items[i++].v;
    const f = acc / tot, A = items.slice(0, i), B = items.slice(i);
    if (w >= h) { treemap(A, x, y, w * f, h, out); treemap(B, x + w * f, y, w * (1 - f), h, out); }
    else { treemap(A, x, y, w, h * f, out); treemap(B, x, y + h * f, w, h * (1 - f), out); }
    return out;
  }
  function packBox(r) {
    if (r.free <= 0) return '<p class="note">No free time left in this day.</p>';
    const rw = E.runway(r), inside = {}, out = {};
    for (const sg of rw.segments) if (sg.id && sg.type !== 'room') (sg.type === 'spill' ? out : inside)[sg.id] = ((sg.type === 'spill' ? out : inside)[sg.id] || 0) + sg.to - sg.from;
    const W = 340, Hb = 236, kA = W * Hb / r.free, u = r.usable / r.free;
    const t = (2 * (W + Hb) - Math.sqrt(4 * (W + Hb) ** 2 - 16 * W * Hb * (1 - u))) / 8;
    const items = Object.keys(inside).map(id => ({ id, v: inside[id] })).sort((a, b) => b.v - a.v);
    const used = items.reduce((a, b) => a + b.v, 0), spare = Math.max(0, r.usable - used);
    if (spare > 0.5) items.push({ id: '_spare', v: spare });
    const tiles = treemap(items, t, t, W - 2 * t, Hb - 2 * t, []);
    const oItems = Object.keys(out).map(id => ({ id, v: out[id] })).sort((a, b) => b.v - a.v);
    const oArea = oItems.reduce((a, b) => a + b.v, 0) * kA, Ht = oItems.length ? Math.max(40, oArea / W) : 0;
    const oTiles = treemap(oItems, 0, Hb + 44, W, Ht, []);
    const kind = id => { const p = r.parts.find(x => x.id === id); return p && p.kind === 'routine' ? 'plan rt' : 'plan'; };
    const tile = (o, cls) => { const x = o.x + 1.5, y = o.y + 1.5, w = Math.max(0, o.w - 3), h = Math.max(0, o.h - 3);
      const spareT = o.id === '_spare', name = spareT ? 'Spare' : titleOf(r, o.id), max = Math.floor((w - 10) / 7.2);
      const lab = w > 44 && h > 20 ? `<text x="${x + 6}" y="${y + 15}" class="bt${spareT || cls === 'over' ? ' sp' : ''}">${esc(name.length > max ? name.slice(0, Math.max(1, max - 1)) + '…' : name)}</text>${h > 36 ? `<text x="${x + 6}" y="${y + 30}" class="bm${spareT || cls === 'over' ? ' sp' : ''}">${fmt(Math.round(o.v))}</text>` : ''}` : '';
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="4" class="b ${spareT ? 'spare' : cls || kind(o.id)}"${cls === 'over' ? ' fill="url(#dph-g)"' : ''}/>${lab}`; };
    return `<div class="packbox" role="img" aria-label="${fitLabel(r)}"><svg viewBox="0 0 ${W} ${(Hb + (Ht ? Ht + 50 : 6)).toFixed(0)}">${HATCH('dph-g')}
      <rect x="1" y="1" width="${W - 2}" height="${Hb - 2}" rx="10" class="box"/><rect x="${(t - 1).toFixed(1)}" y="${(t - 1).toFixed(1)}" width="${(W - 2 * t + 2).toFixed(1)}" height="${(Hb - 2 * t + 2).toFixed(1)}" rx="6" class="inner"/>
      ${tiles.map(o => tile(o)).join('')}
      ${Ht ? `<text x="0" y="${Hb + 32}" class="trayh">Won't fit · ${fmt(rw.spill)}</text>${oTiles.map(o => tile(o, 'over')).join('')}` : ''}</svg></div>
      <div class="legend"><span><i class="c plan"></i>Planned</span><span><i class="c room"></i>Breathing room (the edge)</span><span><i class="c free"></i>Spare</span>${Ht ? '<span><i class="c over"></i>Won\'t fit</span>' : ''}</div>`;
  }
  function nowCardHtml(d, r) {
    if (d !== today()) return '';
    const n = nowP(), c = E.nowCard(state, d, n.min, { skip: skipNow, dayRes: r, nowMs: n.ms });
    if (c.kind === 'done') return `<div class="nowcard calm"><span class="nk">Now</span><div class="nt">Nothing left for today</div><div class="ns">Plan tomorrow while it's fresh?</div><button class="btn slim" data-act="tomorrow">Plan tomorrow</button></div>`;
    if (c.kind === 'appt') { const a = A(c.id); return `<div class="nowcard"><span class="nk">Now</span><div class="nt">Leave by ${clock(c.leaveBy)}</div><div class="ns">${esc(a.title)} at ${clock(a.start)}${a.travel ? ` · ${fmt(a.travel)} to get there` : ''}</div>
      <div class="nbtns"><button class="btn slim" data-cal="${a.id}">Add to calendar</button><button class="lnk" data-skip="${a.id}">Not now</button></div></div>`; }
    if (c.kind === 'routine') { const rt = R(c.id), tk = state.routineTicks[c.id + '|' + d] || [], next = rt.steps.find(x => !tk.includes(x.id));
      return `<div class="nowcard"><span class="nk">Now · ${esc(rt.name)} routine</span><div class="nt">${esc(next ? next.t : rt.name)}</div><div class="ns">${c.stepsLeft} step${c.stepsLeft === 1 ? '' : 's'} left</div>
      <div class="nbtns"><button class="btn primary slim" data-rstep="${rt.id}" data-sid="${next ? next.id : ''}">${CHECK} Done</button><button class="btn slim" data-routine="${rt.id}">See all steps</button><button class="lnk" data-skip="${rt.id}">Not now</button></div></div>`; }
    const p = r.parts.find(x => x.id === c.id), t = T(c.id), running = t.timer && t.timer.start;
    return `<div class="nowcard"><span class="nk">Now${p.must ? ' · must-do' : ''}</span><div class="nt">${esc(t.title)}</div><div class="ns">${partLine(p)}</div>
      <div class="nbtns">${state.settings.focus === false ? `<button class="btn primary slim" data-done="${t.id}" data-d="${d}">${CHECK} Done</button>` : `<button class="btn primary slim" data-focus="${t.id}">${running ? PAUSE + ' Timer running' : PLAY + ' Start'}</button><button class="btn slim" data-done="${t.id}" data-d="${d}">${CHECK} Done</button>`}<button class="lnk" data-skip="${t.id}">Not now</button></div></div>`;
  }
  function partRow(p, d) {
    if (p.kind === 'routine') { const rt = R(p.id);
      return `<div class="row tap" data-routine="${p.id}"><span class="ico">${DPIcon(rt.icon || 'loop')}</span><div class="main"><div class="t">${esc(p.title)} routine</div><div class="s">${partLine(p)}</div></div><span class="chev">›</span></div>`; }
    return `<div class="row"><button class="tick" data-done="${p.id}" data-d="${d}" aria-label="Mark ${esc(p.title)} done">${CHECK}</button>
      <button class="main tap" data-task="${p.id}" data-d="${d}"><div class="t">${esc(p.title)}${p.must ? ' <span class="pill must">must-do</span>' : ''}${p.repeat ? ' <span class="pill">repeats</span>' : ''}</div><div class="s">${partLine(p)}</div></button></div>`;
  }
  function apptRows(d) {
    const list = state.appts.filter(a => a.date === d).sort((a, b) => a.start - b.start);
    return list.map(a => `<div class="row tap" data-appt="${a.id}"><span class="ico fixedico">${DPIcon('pin')}</span><div class="main"><div class="t">${esc(a.title)}</div><div class="s">${clock(a.start)}–${clock(a.end)}${a.travel ? ` · leave by ${clock(a.start - a.travel)}` : ''}${a.back ? ` · home by ${clock(a.end + a.back)}` : ''}</div></div></div>`).join('');
  }
  function askCard(d, r) {   // routines whose time has gone and weren't ticked: they stop counting and ask once
    if (d !== today()) return '';
    const asks = r.parts.filter(p => p.kind === 'routine' && p.ask);
    if (!asks.length) return '';
    return `<div class="checkin ask">${asks.map(p => `<div class="askrow"><span><b>Did you do ${esc(p.title)}?</b> It's not counted in your time now.</span>
      <div class="nbtns"><button class="btn slim" data-rans="${p.id}" data-ok="1">${CHECK} Done</button><button class="btn slim" data-rans="${p.id}" data-ok="0">Skipped</button></div></div>`).join('')}</div>`;
  }
  function clashLines(d, r) {   // a quiet line, never a pop-up (research: users ask to hide loud warnings)
    const list = E.clashes(state, r);
    if (!list.length) return '';
    return `<div class="clashes">${list.map(c => { const w = c.withKind === 'appt' ? (A(c.withId) || {}).title || 'an appointment' : 'your busy hours';
      return `<div class="clash"><span><b>${esc(c.title)}</b> at ${clock(c.from)} overlaps ${esc(w)}${c.withKind === 'appt' ? ` (${clock(c.withFrom)}–${clock(c.withTo)} with travel)` : ''}.</span>
        <div class="clb">${c.kind === 'routine' ? `<button class="lnk" data-rskipd="${c.id}" data-d="${d}">Skip today</button><button class="lnk" data-editroutine="${c.id}">Move it</button>` : `<button class="lnk" data-task="${c.id}" data-d="${d}">Change time</button>`}</div></div>`; }).join('')}</div>`;
  }
  function catchCard() {
    const list = E.catchUp(state, today());
    if (!list.length) return '';
    return `<button class="catch" data-act="catchup"><span class="ck">Catch up</span><b>${list.length} thing${list.length > 1 ? 's' : ''} from before today</b><span class="cs">Pick what happens to each. No pressure.</span><span class="chev">›</span></button>`;
  }
  function habitStrip(d) {
    if (!state.habits.length) return '';
    return `<h2>Habits <button class="lnk" data-tabgo="habits">All</button></h2><div class="hstrip">${state.habits.map(h => { const w = E.habitWeek(state, h, d), on = state.habitTicks.some(x => x.habit === h.id && x.date === d);
      return `<button class="hchip ${on ? 'on' : ''}" data-habit="${h.id}" data-d="${d}" aria-pressed="${on}"><span>${DPIcon(h.icon || 'dot')}</span><b>${esc(h.name)}</b><i>${w.done} of ${w.target} this week</i></button>`; }).join('')}</div>`;
  }

  // ---------- the garden (build 13): a Today picture of what the work has added up to. The engine decides growth
  // (E.garden); garden.js only draws. ?gpeek=N is for review boards only: it pretends N more days were tended.
  function gardenState() {
    const n = +qp.get('gpeek') || 0, fresh = qp.get('gfresh') === '1'; if (!n && !fresh) return state;
    const s = clone(), t = today();
    if (fresh) { s.routineTicks = {}; s.habitTicks = []; s.tasks = s.tasks.filter(x => x.status !== 'done' && !(x.steps || []).length); }
    for (let i = 1; i <= n; i++) { const d = E.addDays(t, -i); s.routines.forEach((r, k) => { if ((i * 7 + k * 3) % 8 !== 0) s.routineTicks[r.id + '|' + d] = r.steps.map(x => x.id); });
      s.habits.forEach((h, k) => { if ((i + k) % 2 === 0 && !s.habitTicks.some(x => x.habit === h.id && x.date === d)) s.habitTicks.push({ habit: h.id, date: d }); });
      if (i % 3 === 0) s.tasks.push({ id: 'gp' + i, title: 'Past job', status: 'done', day: d, steps: i % 30 === 0 ? [{ id: 'a', t: 'a' }, { id: 'b', t: 'b' }, { id: 'c', t: 'c' }] : undefined }); }
    return s;
  }
  const dayWord = n => n + (n === 1 ? ' day' : ' days');
  function gardenPic() {
    const g = E.garden(gardenState(), today());
    if (!g.plants.length) return `<div class="garden empty"><p class="note">Nothing planted yet. Add a routine and it goes in the ground.</p><button class="btn slim" data-act="newroutine">Plant a routine</button></div>`;
    const sc = DPGarden.scene(g), grew = g.plants.filter(p => p.grew), v = g.visitors[0];
    const taps = sc.cols.map((c, i) => { const p = g.plants[i];
      return `<button class="gtap" data-plant="${p.id}" style="left:${c.left}%;width:${c.width}%"><b>${esc(p.name)}</b><i>${p.tendedToday ? 'tended today' : p.days ? dayWord(p.days) : 'planted'}</i><span class="gvh">, ${p.stageName.toLowerCase()}. Open</span></button>`; }).join('');
    const note = grew.length ? `<div class="gnote"><small>New growth</small><p>${grew.map(p => `${esc(p.name)} is now ${p.stageName === 'In bud' || p.stageName === 'In bloom' ? p.stageName.toLowerCase() : 'a ' + p.stageName.toLowerCase()}.`).join(' ')}</p></div>`
      : v ? `<p class="gvis">A ${v.kind} is visiting. ${esc(v.why)}</p>` : '';
    return `<div class="garden"><div class="gscene">${sc.svg}${taps}</div>
      <p class="gline"><b>${g.plotName}</b> · ${dayWord(g.days)} tended${g.minutes >= 60 ? ', ' + fmt(g.minutes) : ''}</p>${note}</div>`;
  }
  function plantSheet(rid) {
    const d = today(), draw = () => {
      const g = E.garden(gardenState(), d), p = g.plants.find(x => x.id === rid), rt = R(rid); if (!p || !rt) return closeSheet();
      const fullMin = rt.steps.reduce((a, x) => a + x.min, 0), perDay = 1 + fullMin / 120, more = p.next ? Math.max(1, Math.ceil((p.next.points - p.points) / perDay)) : 0;
      openSheet(`<div class="sheethead"><h2>${DPIcon(rt.icon || '')} ${esc(rt.name)}</h2><p class="note">${p.stageName}${rt.start != null ? ' · ' + E.clock(rt.start) : ''}</p></div>
        <p class="gbig"><b>${dayWord(p.days)}</b>${p.minutes ? ` · ${fmt(p.minutes)} tended` : ' tended'}</p>
        ${DPGarden.single(p)}
        <p class="note">${p.next ? `Next: ${p.next.name.toLowerCase()}, in about ${dayWord(more).replace(' day', ' more day')}.` : 'This is as tall as it grows. It keeps spreading.'} A missed day adds nothing and takes nothing away.</p>
        <ul class="gsteps">${rt.steps.map(x => `<li><span>${esc(x.t)}</span><i>${x.min} min</i></li>`).join('')}</ul>
        <div class="sticky twobtn">${p.tendedToday ? `<button class="btn" data-pundo>Undo</button><button class="btn primary" data-pclose>Tended today</button>`
          : `<button class="btn" data-pno>Didn't happen</button><button class="btn primary" data-ptend>Tend today</button>`}</div>
        <button class="lnk gl" data-psteps>Go through the steps one by one</button>`, sh => {
        sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
          if (x.pclose !== undefined) return closeSheet();
          if (x.psteps !== undefined) { closeSheet(); return routineSheet(rid); }
          if (x.pno !== undefined) { closeSheet(); return answerRoutine(rid, d, false); }
          if (x.pundo !== undefined) { const s = clone(); delete s.routineTicks[rid + '|' + d]; await commit(s, null); return draw(); }
          if (x.ptend !== undefined) { await answerRoutine(rid, d, true); const q = E.garden(gardenState(), d).plants.find(y => y.id === rid); closeSheet();
            toast(q && q.grew ? `${rt.name} grew: ${q.stageName.toLowerCase()}` : `${rt.name} tended`); } };
      });
    };
    draw();
  }

  // the Today picture for a layout (B's stack is drawn beside its list on Today; on its own it's the glass alone)
  function picture(ui, r, d) {
    if (ui === 'i') return minimalHero(r) + gardenPic();
    return (ui === 'e' ? receipt(r, d) : ui === 'h' ? minimalHero(r) : fitLine(r) + sums(r)) +
      (ui === 'a' ? runwayRows(r) : ui === 'c' ? sunArc(r, d) : ui === 'd' ? timeline(r, d) : ui === 'f' ? dayParts(r, d) : ui === 'g' ? packBox(r) : '');
  }
  function checkInCard() {   // one check-in, a week after set-up (research 4.4)
    const su = state.settings.setup;
    if (!su || su.checked || !su.date || E.addDays(su.date, 7) > today()) return '';
    return `<div class="checkin"><b>Is this Today picture working?</b><span>You've used ${UI_NAMES[window.DP_UI]} for a week.</span>
      <div class="nbtns"><button class="btn slim" data-act="keepui">Keep it</button><button class="btn slim" data-act="tryui">Try another</button></div></div>`;
  }

  // ---------- screens ----------
  function screenToday() {
    const d = viewDate(), r = dayNow(d), light = !!state.light[d], ahead = view.ahead; const ui = window.DP_UI;
    const parts = r.parts.filter(p => p.minutes > 0 || p.kind === 'task');
    const head = `<header class="bar"><div><div class="brand"><img class="logo" src="logo-160.png" alt=""><span class="bt">Daily Planner<small>by LayerGryph</small></span></div></div>
      <div class="seg dayseg"><button class="${ahead === 0 ? 'on' : ''}" data-ahead="0">Today</button><button class="${ahead === 1 ? 'on' : ''}" data-ahead="1">Tomorrow</button></div></header>`;
    const hero = `<section class="hero dayhero">
      <div class="hk"><h1 class="dh">${longDate(d)}</h1><button class="lightsw ${light ? 'on' : ''}" data-act="light" aria-pressed="${light}">${DPIcon('light')}Light day</button></div>
      ${picture(ui, r, d)}
      ${light ? '<p class="note">Light day: only must-dos and routines count. Everything else waits, nothing is lost.</p>' : ''}
      ${r.noGuess ? `<p class="note">${r.noGuess} task${r.noGuess > 1 ? 's have' : ' has'} no time guess, counted as 15 min each.</p>` : ''}
    </section>`;
    const list = `<h2>${ahead ? 'Planned' : 'Up next'}</h2><div class="card">${apptRows(d)}${parts.map(p => partRow(p, d)).join('') || '<p class="empty">Nothing planned. Add something, or enjoy the space.</p>'}</div>`;
    if (window.DP_UI === 'b') {
      return head + (ahead ? '' : checkInCard() + catchCard()) + askCard(d, r) + clashLines(d, r) + nowCardHtml(d, r) + hero.replace('</section>', '') +
        `<div class="stackwrap">${stack(r)}<div class="stacklist">${parts.map(p => `<div class="sl ${p.kind}"><i></i><span>${esc(p.title)}</span><b>${fmt(p.minutes)}</b></div>`).join('')}
        <div class="sl roomrow"><i></i><span>Breathing room</span><b>${fmt(r.free - r.usable)}</b></div></div></div></section>` + `<h2>${ahead ? 'Planned' : 'Up next'}</h2><div class="card">${apptRows(d)}${parts.map(p => partRow(p, d)).join('')}</div>` + (ahead ? '' : habitStrip(d));
    }
    if (ui === 'h') return head + (ahead ? '' : checkInCard() + catchCard()) + hero + askCard(d, r) + clashLines(d, r) + nowCardHtml(d, r) + list; // minimal: habits live on their own page
    return head + (ahead ? '' : checkInCard() + catchCard()) + hero + askCard(d, r) + clashLines(d, r) + nowCardHtml(d, r) + list + (ahead ? '' : habitStrip(d));
  }
  function screenInbox() {
    const items = state.tasks.filter(t => !t.day && t.status === 'open');
    return `<header class="bar"><h1>Inbox</h1></header><p class="sub">Every thought, caught. Plan them when you're ready.</p>
      <button class="quick" data-act="add">＋ Catch a thought</button>
      <div class="card">${items.map(t => `<div class="row tap" data-plan="${t.id}"><span class="ico dot"></span><div class="main"><div class="t">${esc(t.title)}</div><div class="s">${t.guess ? fmt(t.guess) + ' guess' : 'Tap to plan'}</div></div><span class="chev">›</span></div>`).join('') || '<p class="empty">Empty. Nice.</p>'}</div>`;
  }
  function screenHabits() {
    const d = today();
    const routines = state.routines.map(rt => { const tk = state.routineTicks[rt.id + '|' + d] || [], left = rt.steps.filter(x => !tk.includes(x.id)).reduce((a, x) => a + x.min, 0);
      const runs = rt.days.includes(E.dow(d));
      return `<div class="card routine"><div class="rhead"><span class="ico">${DPIcon(rt.icon || 'loop')}</span><div class="main"><div class="t">${esc(rt.name)}</div><div class="s">${runs ? (left ? fmt(left) + ' left today' : 'Done today') : 'Not today'}${rt.start != null ? ' · usually ' + clock(rt.start) : ''}</div></div><button class="lnk" data-editroutine="${rt.id}">Edit</button></div>
        ${runs ? rt.steps.map(x => `<button class="step ${tk.includes(x.id) ? 'on' : ''}" data-rstep="${rt.id}" data-sid="${x.id}" aria-pressed="${tk.includes(x.id)}"><span class="tick sm">${CHECK}</span><span class="st">${esc(x.t)}</span><span class="sm">${x.min}m</span></button>`).join('') : ''}</div>`; }).join('');
    const habits = state.habits.map(h => { const w = E.habitWeek(state, h, d), st = E.habitStreak(state, h, d), ws = E.weekStartOf(d, state.settings.weekStart);
      const dots = Array.from({ length: 7 }, (_, i) => { const x = E.addDays(ws, i), on = state.habitTicks.some(t => t.habit === h.id && t.date === x); return `<i class="hd ${on ? 'on' : ''} ${x === d ? 'today' : ''}" title="${DAYS[E.dow(x)]}"></i>`; }).join('');
      const on = state.habitTicks.some(t => t.habit === h.id && t.date === d);
      return `<div class="row habit"><span class="ico">${DPIcon(h.icon || 'dot')}</span><div class="main"><div class="t">${esc(h.name)}</div><div class="s">${w.done} of ${w.target} this week${st ? ` · ${st} good week${st > 1 ? 's' : ''} in a row` : ''}</div><div class="hdots">${dots}</div></div>
        <button class="tick ${on ? 'on' : ''}" data-habit="${h.id}" data-d="${d}" aria-pressed="${on}" aria-label="${esc(h.name)} today">${CHECK}</button></div>`; }).join('');
    return `<header class="bar"><h1>Routines &amp; habits</h1></header>
      <h2>Routines <button class="lnk" data-act="newroutine">＋ New</button></h2>${routines || '<p class="empty">No routines yet.</p>'}
      <h2>Habits <button class="lnk" data-act="newhabit">＋ New</button></h2><p class="sub">Habits count days a week, so one missed day never breaks anything.</p><div class="card">${habits || '<p class="empty">No habits yet.</p>'}</div>`;
  }
  // ---------- Add to Home Screen (build 12). Android/Chrome/Edge give us a real install prompt; iPhone has no such
  // call, so we show Safari's three steps. Hidden once the app runs from the Home Screen. ----------
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
  window.addEventListener('appinstalled', () => { installEvt = null; closeSheet(); toast('Added to your Home Screen'); render(); });
  function installed() { return navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  function installSheet(force) {
    const ua = navigator.userAgent, ios = force ? force === 'ios' : /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const iosOther = ios && /CriOS|FxiOS|EdgiOS/.test(ua), can = !!installEvt && force !== 'ios' && force !== 'other';
    const share = '<svg class="inl" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M6 11H4.5v9.5h15V11H18"/></svg>';
    const steps = ios ? [`Tap the Share button ${share} ${iosOther ? 'by the address bar' : 'at the bottom of Safari'}.`, 'Scroll down and tap <b>Add to Home Screen</b>.', 'Tap <b>Add</b>. The planner is now on your Home Screen.']
      : ['Open the browser menu (the three dots).', 'Tap <b>Add to Home screen</b> or <b>Install app</b>.', 'Tap <b>Add</b> or <b>Install</b>.'];
    openSheet(`<div class="sheethead"><h2>Add to Home Screen</h2><p class="note">The planner opens full screen like any app and works offline. ${ios ? 'On iPhone it also helps stop Safari clearing your plans if it goes unopened for a while.' : 'Your plans stay on this phone.'}</p></div>
      ${can ? '<button class="btn primary big" data-inst>Add to Home Screen</button><p class="note">Your phone will ask you to confirm.</p>'
        : `<ol class="howto">${steps.map(x => `<li>${x}</li>`).join('')}</ol>`}
      <button class="btn" data-instx>${can ? 'Not now' : 'Got it'}</button>`, sh => {
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.instx !== undefined) return closeSheet();
        if (b.dataset.inst !== undefined && installEvt) { const ev = installEvt; installEvt = null; ev.prompt(); try { await ev.userChoice; } catch (err) {} closeSheet(); render(); } };
    });
  }
  function screenMore() {
    const tm = E.myTiming(state), areas = [...new Set(state.tasks.map(t => t.area).filter(Boolean))].map(a => ({ a, t: E.myTiming(state, a) })).filter(x => !x.t.learning);
    const timing = !state.settings.learn ? 'Switched off: your guesses are used as they are.'
      : tm.learning ? `Learning: ${tm.n} of 5 timed tasks so far.` : `Your 30-minute jobs usually take about ${fmt(E.realistic(30, tm.value))}.`;
    return `<header class="bar"><h1>More</h1></header>
      <div class="card pad"><h2 class="ch">My timing</h2><p class="big">${state.settings.learn && !tm.learning ? '×' + tm.value.toFixed(1) : '—'}</p><p class="note">${timing}</p>
      ${areas.map(x => `<div class="kv"><span>${esc(x.a)}</span><b>×${x.t.value.toFixed(1)}</b></div>`).join('')}</div>
      <div class="card">
        <button class="row tap" data-act="settings"><span class="ico">${DPIcon('settings')}</span><div class="main"><div class="t">Settings</div><div class="s">My setup, your day, Today picture, look</div></div><span class="chev">›</span></button>
        <button class="row tap" data-act="calday"><span class="ico">${DPIcon('calendar')}</span><div class="main"><div class="t">Add today to my calendar</div><div class="s">Appointments and timed tasks, with alerts</div></div><span class="chev">›</span></button>
        ${installed() ? '' : `<button class="row tap" data-act="install"><span class="ico">${DPIcon('phone')}</span><div class="main"><div class="t">Add to Home Screen</div><div class="s">Opens like an app, and keeps your plans safer</div></div><span class="chev">›</span></button>`}
        <button class="row tap" data-act="backup"><span class="ico">${DPIcon('save')}</span><div class="main"><div class="t">Save a backup</div><div class="s">Your plans live only on this phone</div></div><span class="chev">›</span></button>
      </div>
      <p class="note center">LayerGryph Daily Planner · build ${APP_BUILD}<br>A planning tool, not a medical device.</p>`;
  }
  function render() {
    applyLook();
    document.querySelectorAll('#tabs .tab').forEach(b => b.classList.toggle('on', b.dataset.tab === view.tab));
    app.innerHTML = view.tab === 'inbox' ? screenInbox() : view.tab === 'habits' ? screenHabits() : view.tab === 'more' ? screenMore() : screenToday();
    app.querySelectorAll('button').forEach(LG.pressable);
  }

  // ---------- sheets ----------
  const chips = (list, cur, attr, label) => `<div class="chips">${list.map(v => `<button class="chip ${v === cur ? 'on' : ''}" data-${attr}="${v}">${label ? label(v) : v}</button>`).join('')}</div>`;
  function addSheet(kind) {
    let k = kind || 'task', when = view.tab === 'today' ? (view.ahead ? 'tomorrow' : 'today') : 'inbox', guess = null, must = false, travel = 0, both = false, rep = 'no';
    const draw = sh => {
      sh.querySelector('.addbody').innerHTML = k === 'task' ? `
        <div class="field"><label>When</label><div class="seg">${[['inbox', 'Inbox'], ['today', 'Today'], ['tomorrow', 'Tomorrow']].map(([v, l]) => `<button class="${when === v ? 'on' : ''}" data-when="${v}">${l}</button>`).join('')}</div></div>
        <div class="field"><label>How long, roughly? <span class="muted">(optional)</span></label>${chips(GUESSES, guess, 'g', fmt)}</div>
        ${when === 'inbox' ? '' : `<div class="field"><label>Repeats</label>${repeatChips(rep)}</div>`}
        <button class="toggle ${must ? 'on' : ''}" data-must aria-pressed="${must}"><span class="sw"></span>Must-do today</button>`
        : `<div class="twocol"><div class="field"><label for="ast">Starts</label><input id="ast" type="time" value="10:00"></div><div class="field"><label for="aen">Ends</label><input id="aen" type="time" value="11:00"></div></div>
        <div class="field"><label for="adt">Day</label><input id="adt" type="date" value="${viewDate()}"></div>
        <div class="field"><label>Travel time</label>${chips([0, 10, 20, 30, 45], travel, 'tr', v => v ? fmt(v) : 'None')}</div>
        ${travel ? `<button class="toggle ${both ? 'on' : ''}" data-both aria-pressed="${both}"><span class="sw"></span>Count the trip back too</button>` : ''}`;
    };
    openSheet(`<div class="sheethead"><h2>Add</h2><div class="seg kseg"><button class="on" data-k="task">Task</button><button data-k="appt">Appointment</button></div></div>
      <div class="field"><label for="att">What is it?</label><input id="att" placeholder="${k === 'task' ? 'e.g. Book the dentist' : 'e.g. Dentist'}" autocomplete="off"></div>
      <div class="addbody"></div><div class="sticky"><button class="btn primary" data-save>Save</button></div>`, sh => {
      draw(sh);
      sh.onclick = async e => {
        const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
        if (d.k) { k = d.k; sh.querySelectorAll('.kseg button').forEach(x => x.classList.toggle('on', x === b)); return draw(sh); }
        if (d.when) { when = d.when; return draw(sh); }
        if (d.g) { guess = guess === +d.g ? null : +d.g; return draw(sh); }
        if (d.must !== undefined) { must = !must; return draw(sh); }
        if (d.tr) { travel = +d.tr; return draw(sh); }
        if (d.both !== undefined) { both = !both; return draw(sh); }
        if (d.rep) { rep = d.rep; return draw(sh); }
        if (d.save === undefined) return;
        const title = sh.querySelector('#att').value.trim(); if (!title) { sh.querySelector('#att').focus(); return toast('Give it a name first'); }
        const s = clone();
        if (k === 'task') {
          const day = when === 'inbox' ? null : E.addDays(today(), when === 'tomorrow' ? 1 : 0);
          s.tasks.push({ id: uid(), title, day, guess, must, status: 'open', moved: 0, order: Date.now() % 1e9, created: today(), repeat: day ? repeatRule(rep, day) : null });
          closeSheet(); return commit(s, day ? `Planned for ${dateLabel(day).toLowerCase()}` : 'Caught in your Inbox');
        }
        const st = parseHM(sh.querySelector('#ast').value), en = parseHM(sh.querySelector('#aen').value), dt = sh.querySelector('#adt').value;
        if (st == null || en == null || en <= st) return toast('The end needs to be after the start');
        s.appts.push({ id: uid(), title, date: dt, start: st, end: en, travel, back: travel && both ? travel : 0 });
        closeSheet(); commit(s, 'Appointment added');
      };
      setTimeout(() => { const i = sh.querySelector('#att'); if (i && !qp.get('sheet')) i.focus(); }, 60);
    });
  }
  function planSheet(id) {
    const t = T(id); if (!t) return;
    let day = 'today', guess = t.guess || null, must = !!t.must, area = t.area || null;
    const draw = sh => { sh.querySelector('.pbody').innerHTML = `
      <div class="field"><label>When</label><div class="seg">${[['today', 'Today'], ['tomorrow', 'Tomorrow'], ['pick', 'Pick a day']].map(([v, l]) => `<button class="${day === v ? 'on' : ''}" data-day="${v}">${l}</button>`).join('')}</div>
      ${day === 'pick' ? `<input id="pdt" type="date" value="${E.addDays(today(), 2)}" aria-label="Day">` : ''}</div>
      <div class="field"><label>How long, roughly?</label>${chips(GUESSES, guess, 'g', fmt)}</div>
      <div class="field"><label>Area <span class="muted">(optional)</span></label>${chips(AREAS, area, 'area')}</div>
      <button class="toggle ${must ? 'on' : ''}" data-must aria-pressed="${must}"><span class="sw"></span>Must-do</button>`; };
    openSheet(`<div class="sheethead"><h2>${esc(t.title)}</h2><p class="note">Plan it. Every choice here can be skipped.</p></div><div class="pbody"></div>
      <div class="sticky twobtn"><button class="btn" data-gone>Let it go</button><button class="btn primary" data-go>Plan it</button></div>`, sh => {
      draw(sh);
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
        if (d.day) { day = d.day; return draw(sh); }
        if (d.g) { guess = guess === +d.g ? null : +d.g; return draw(sh); }
        if (d.area) { area = area === d.area ? null : d.area; return draw(sh); }
        if (d.must !== undefined) { must = !must; return draw(sh); }
        const s = clone(), x = s.tasks.find(y => y.id === id);
        if (d.gone !== undefined) { x.status = 'gone'; closeSheet(); return commit(s, 'Let go. That is allowed.'); }
        if (d.go === undefined) return;
        const dt = day === 'pick' ? (sh.querySelector('#pdt').value || today()) : E.addDays(today(), day === 'tomorrow' ? 1 : 0);
        Object.assign(x, { day: dt, guess, must, area, order: Date.now() % 1e9 });
        closeSheet(); commit(s, `Planned for ${dateLabel(dt).toLowerCase()}`);
      };
    });
  }
  function taskSheet(id, date) {
    const t = T(id); if (!t) return;
    openSheet(`<div class="sheethead"><h2>${esc(t.title)}</h2><p class="note">${dateLabel(date)}${t.guess ? ` · you guessed ${fmt(t.guess)}` : ''}${t.moved ? ` · moved ${t.moved} time${t.moved > 1 ? 's' : ''}` : ''}</p></div>
      <div class="field"><label for="tt">Name</label><input id="tt" value="${esc(t.title)}"></div>
      <div class="field"><label>How long, roughly?</label>${chips(GUESSES, t.guess, 'g', fmt)}</div>
      <div class="field"><label for="tst">At a set time? <span class="muted">(optional)</span></label><input id="tst" type="time" value="${t.start != null ? hm(t.start) : ''}"></div>
      <div class="field"><label>Repeats</label>${repeatChips(repeatKey(t.repeat))}</div>
      <div class="field"><label for="tsteps">Smaller steps <span class="muted">(one per line, also works as a shopping list)</span></label><textarea id="tsteps" rows="3">${esc((t.steps || []).map(x => x.t).join('\n'))}</textarea></div>
      <div class="field"><label>Move it</label><div class="chips"><button class="chip" data-mv="tomorrow">Tomorrow</button><button class="chip" data-mv="inbox">Inbox</button><button class="chip" data-mv="gone">Let it go</button></div></div>
      <div class="sticky ${state.settings.focus === false ? '' : 'twobtn'}">${state.settings.focus === false ? '' : `<button class="btn" data-focus="${t.id}">${PLAY} Start timer</button>`}<button class="btn primary" data-save>Save</button></div>`, sh => {
      let guess = t.guess, rk = repeatKey(t.repeat);
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
        if (d.rep) { rk = d.rep; sh.querySelectorAll('[data-rep]').forEach(x => { const on = x.dataset.rep === rk; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); return; }
        if (d.g) { guess = guess === +d.g ? null : +d.g; sh.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', +x.dataset.g === guess)); return; }
        if (d.focus) { closeSheet(); return focusSheet(d.focus); }
        if (d.mv) { closeSheet(); const to = d.mv === 'tomorrow' ? E.addDays(date, 1) : d.mv === 'inbox' ? null : 'gone';
          return commit(moveItem(clone(), id, date, to), d.mv === 'gone' ? 'Let go' : d.mv === 'inbox' ? 'Back in the Inbox' : 'Moved to tomorrow'); }
        if (d.save === undefined) return;
        const s = clone(), x = s.tasks.find(y => y.id === id);
        x.title = sh.querySelector('#tt').value.trim() || x.title; x.guess = guess; x.start = parseHM(sh.querySelector('#tst').value);
        if (rk !== repeatKey(t.repeat) && rk !== 'custom') {
          if (rk === 'no') Object.assign(x, { repeat: null, day: date, status: 'open' });     // stops repeating; this day's copy stays
          else { if (!t.repeat) x.day = date; x.repeat = repeatRule(rk, date); }
        }
        x.steps = sh.querySelector('#tsteps').value.split('\n').map(v => v.trim()).filter(Boolean).map((v, i) => ({ id: 's' + i, t: v, done: !!((t.steps || [])[i] && t.steps[i].t === v && t.steps[i].done) }));
        closeSheet(); commit(s, 'Saved');
      };
    });
  }
  function fitSheet() {
    const d = viewDate();
    const draw = sh => {
      const r = dayNow(d), c = E.fitCandidates(r);
      sh.querySelector('.fithead').innerHTML = r.fit >= 0 ? `<h2>Make it fit</h2><p class="fitbig">Fits now · ${fmt(r.fit)} spare</p><p class="note">Nice choosing.</p>` : `<h2>Make it fit</h2><p class="fitbig">Over by ${fmt(-r.fit)}</p><p class="note">Pick what moves. Must-dos, routines and appointments stay put.</p>`;
      sh.querySelector('.fitlist').innerHTML = c.map(p => `<div class="frow"><div class="main"><div class="t">${esc(p.title)}</div><div class="s">${fmt(p.minutes)}</div></div>
        <div class="fbtns"><button class="chip" data-fmv="${p.id}" data-to="tomorrow">Tomorrow</button><button class="chip" data-fmv="${p.id}" data-to="inbox">Inbox</button><button class="chip" data-fmv="${p.id}" data-to="gone">Let go</button></div></div>`).join('') || '<p class="empty">Nothing left that can move. A Light day might help.</p>';
    };
    openSheet(`<div class="sheethead fithead"></div><div class="fitlist"></div><div class="sticky"><button class="btn primary" data-fdone>Done</button></div>`, sh => {
      draw(sh);
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.fdone !== undefined) return closeSheet();
        if (!b.dataset.fmv) return;
        const to = b.dataset.to === 'tomorrow' ? E.addDays(d, 1) : b.dataset.to === 'inbox' ? null : 'gone';
        state = moveItem(clone(), b.dataset.fmv, d, to); await S.save(state); render(); draw(sh); };
    });
  }
  function catchSheet() {
    const draw = sh => {
      const list = E.catchUp(state, today());
      if (!list.length) { closeSheet(); return toast('All caught up'); }
      sh.querySelector('.clist').innerHTML = list.map(x => `<div class="frow"><div class="main"><div class="t">${esc(x.task.title)}</div><div class="s">${dateLabel(x.date)}${x.task.repeat ? ' · repeats' : ''}</div>
        ${x.smaller ? `<button class="lnk small" data-smaller="${x.task.id}">Moved ${x.moved} times. Try a smaller first step?</button>` : ''}</div>
        <div class="fbtns"><button class="chip" data-cmv="${x.task.id}" data-from="${x.date}" data-to="today">Today</button><button class="chip" data-cmv="${x.task.id}" data-from="${x.date}" data-to="later">Another day</button><button class="chip" data-cmv="${x.task.id}" data-from="${x.date}" data-to="inbox">Inbox</button><button class="chip" data-cmv="${x.task.id}" data-from="${x.date}" data-to="gone">Let go</button></div></div>`).join('');
    };
    openSheet(`<div class="sheethead"><h2>Catch up</h2><p class="note">Yesterday is done. Choose what happens to these, one tap each.</p></div><div class="clist"></div>
      <div class="sticky"><button class="btn" data-allinbox>Move all to Inbox</button></div>`, sh => {
      draw(sh);
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
        if (d.smaller) { closeSheet(); return taskSheet(d.smaller, today()); }
        if (d.allinbox !== undefined) { let s = clone(); for (const x of E.catchUp(state, today())) s = moveItem(s, x.task.id, x.date, x.task.repeat ? 'gone' : null); closeSheet(); return commit(s, 'Moved to your Inbox'); }
        if (!d.cmv) return;
        if (d.to === 'later') { closeSheet(); return pickDay(async dt => { await commit(moveItem(clone(), d.cmv, d.from, dt), `Moved to ${dateLabel(dt).toLowerCase()}`); catchSheet(); }); }
        const to = d.to === 'today' ? today() : d.to === 'inbox' ? null : 'gone';
        state = moveItem(clone(), d.cmv, d.from, to); await S.save(state); render(); draw(sh);
      };
    });
  }
  function pickDay(cb) {
    openSheet(`<div class="sheethead"><h2>Which day?</h2></div><div class="chips">${[1, 2, 3, 4, 5, 6, 7].map(n => { const x = E.addDays(today(), n); return `<button class="chip" data-pd="${x}">${n === 1 ? 'Tomorrow' : DAYS[E.dow(x)] + ' ' + +x.slice(8, 10)}</button>`; }).join('')}</div>`,
      sh => { sh.onclick = e => { const b = e.target.closest('[data-pd]'); if (!b) return; closeSheet(); cb(b.dataset.pd); }; });
  }
  // focus timer: counts up against the realistic time, one block per 5 minutes; past the time the blocks turn to "over"
  function focusSheet(id) {
    const t = T(id); if (!t) return;
    const s0 = clone(), x0 = s0.tasks.find(y => y.id === id);
    if (!x0.timer || !x0.timer.start) { x0.timer = { spent: (x0.timer && x0.timer.spent) || 0, start: Date.now() }; state = s0; S.save(state); }
    const real = E.realistic(t.guess, E.myTiming(state).value);
    const draw = sh => {
      const x = T(id), used = (x.timer ? (x.timer.spent || 0) + (x.timer.start ? (Date.now() - x.timer.start) / 60000 : 0) : 0);
      const n = Math.max(Math.ceil(real / 5), Math.ceil(used / 5)), full = Math.floor(used / 5);
      sh.querySelector('.ftime').innerHTML = `<b>${Math.floor(used)}</b> of ${real} min`;
      sh.querySelector('.fblocks').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < full ? (i * 5 >= real ? 'over' : 'on') : i === full ? 'now' : ''}"></i>`).join('');
      sh.querySelector('[data-pp]').innerHTML = x.timer && x.timer.start ? PAUSE + ' Pause' : PLAY + ' Resume';
    };
    openSheet(`<div class="sheethead"><h2>${esc(t.title)}</h2><p class="note">Focus timer. It keeps counting if you leave the app.</p></div>
      <div class="focus"><div class="ftime"></div><div class="fblocks" aria-hidden="true"></div>${(t.steps || []).length ? `<ul class="fsteps">${t.steps.map(x => `<li>${esc(x.t)}</li>`).join('')}</ul>` : ''}</div>
      <div class="sticky twobtn"><button class="btn" data-pp></button><button class="btn primary" data-fin>${CHECK} Done</button></div>`, sh => {
      draw(sh); clearInterval(ticker); ticker = setInterval(() => { if (!document.body.contains(sh)) return clearInterval(ticker); draw(sh); }, 1000);
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return;
        const s = clone(), x = s.tasks.find(y => y.id === id);
        if (b.dataset.pp !== undefined) { if (x.timer.start) { x.timer.spent = (x.timer.spent || 0) + (Date.now() - x.timer.start) / 60000; x.timer.start = null; } else x.timer.start = Date.now(); state = s; await S.save(state); render(); return draw(sh); }
        if (b.dataset.fin !== undefined) { clearInterval(ticker); closeSheet(); return doneTask(id, viewDate()); }
      };
    });
  }
  function partsSheet() {
    const d = viewDate(), r = dayNow(d);
    openSheet(`<div class="sheethead"><h2>How ${dateLabel(d).toLowerCase()} adds up</h2></div>
      <div class="card pad"><div class="kv"><span>Day ${clock(r.windowStart)} to ${clock(r.windowEnd)}</span><b>${fmt(r.window)}</b></div>
      <div class="kv"><span>Busy (work, appointments, travel)</span><b>− ${fmt(r.busy)}</b></div><div class="kv tot"><span>Free</span><b>${fmt(r.free)}</b></div>
      <div class="kv"><span>Breathing room ${r.room}%</span><b>− ${fmt(r.free - r.usable)}</b></div><div class="kv tot"><span>Time you can plan</span><b>${fmt(r.usable)}</b></div></div>
      <div class="card pad">${r.parts.map(p => `<div class="kv"><span>${esc(p.title)}${p.kind === 'routine' ? ' routine' : ''}${p.guess && p.realistic !== p.guess ? ` <i class="muted">(${fmt(p.guess)} × ${r.timing.value.toFixed(1)})</i>` : !p.guess && p.kind === 'task' ? ' <i class="muted">(no guess)</i>' : ''}</span><b>${fmt(p.minutes)}</b></div>`).join('')}
      <div class="kv tot"><span>Planned</span><b>${fmt(r.planned)}</b></div><div class="kv tot"><span>${r.fit >= 0 ? 'Spare' : 'Over by'}</span><b>${fmt(Math.abs(r.fit))}</b></div></div>`);
  }
  function routineSheet(rid) {
    const rt = R(rid), d = today();
    const draw = sh => { const tk = state.routineTicks[rid + '|' + d] || [];
      sh.querySelector('.rsteps').innerHTML = rt.steps.map(x => `<button class="step ${tk.includes(x.id) ? 'on' : ''}" data-rstep="${rid}" data-sid="${x.id}" aria-pressed="${tk.includes(x.id)}"><span class="tick sm">${CHECK}</span><span class="st">${esc(x.t)}</span><span class="sm">${x.min}m</span></button>`).join(''); };
    openSheet(`<div class="sheethead"><h2>${DPIcon(rt.icon || '')} ${esc(rt.name)}</h2></div><div class="rsteps"></div><div class="sticky twobtn"><button class="btn" data-rskip>Skip today</button><button class="btn primary" data-rclose>Done</button></div>`, sh => {
      draw(sh); sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.rclose !== undefined) return closeSheet();
        if (b.dataset.rskip !== undefined) { closeSheet(); return answerRoutine(rid, d, false); }
        if (b.dataset.rstep) { await tickRoutine(b.dataset.rstep, b.dataset.sid, d); draw(sh); } };
    });
  }
  const IC_NAMES = { sun: 'Sun', moon: 'Moon', loop: 'Repeat', walk: 'Walk', book: 'Book', plant: 'Plant', drop: 'Water', heart: 'Heart', lift: 'Weights', bag: 'Bag', laptop: 'Laptop', dot: 'Dot' };
  const iconRow = sel => `<div class="field"><label>Icon</label><div class="icpick">${DPIcon.choices.map(k => `<button type="button" class="icb ${k === sel ? 'on' : ''}" data-ic="${k}" aria-label="${IC_NAMES[k]}" aria-pressed="${k === sel}">${DPIcon(k)}</button>`).join('')}</div></div>`;
  const pickIcon = (sh, b) => { sh.querySelectorAll('[data-ic]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); return b.dataset.ic; };
  function editRoutineSheet(rid) {
    const rt = rid ? R(rid) : { id: uid(), name: '', icon: 'loop', start: null, days: [0, 1, 2, 3, 4, 5, 6], steps: [] };
    openSheet(`<div class="sheethead"><h2>${rid ? 'Edit routine' : 'New routine'}</h2></div>
      <div class="field"><label for="rn">Name</label><input id="rn" value="${esc(rt.name)}" placeholder="e.g. After work"></div>${iconRow(DPIcon.has(rt.icon) ? (DPIcon.choices.includes(rt.icon) ? rt.icon : '') : 'loop')}
      <div class="field"><label for="rs">Usually starts <span class="muted">(optional)</span></label><input id="rs" type="time" value="${rt.start != null ? hm(rt.start) : ''}"></div>
      <div class="field"><label for="rl">Steps, one per line, minutes at the end</label><textarea id="rl" rows="6" placeholder="Shoes off, bag away 2">${esc(rt.steps.map(x => `${x.t} ${x.min}`).join('\n'))}</textarea></div>
      <div class="sticky twobtn">${rid ? '<button class="btn danger" data-rdel>Delete</button>' : '<span></span>'}<button class="btn primary" data-rsave>Save</button></div>`, sh => {
      let ic = rt.icon || 'loop';
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.ic) { ic = pickIcon(sh, b); return; } const s = clone();
        if (b.dataset.rdel !== undefined) { s.routines = s.routines.filter(x => x.id !== rid); closeSheet(); return commit(s, 'Routine deleted'); }
        if (b.dataset.rsave === undefined) return;
        const steps = sh.querySelector('#rl').value.split('\n').map(v => v.trim()).filter(Boolean).map((v, i) => { const m = /^(.*?)\s+(\d{1,3})\s*m?$/.exec(v); return { id: 's' + i + uid().slice(0, 3), t: m ? m[1] : v, min: m ? +m[2] : 5 }; });
        const nr = { ...rt, icon: ic, name: sh.querySelector('#rn').value.trim() || 'Routine', start: parseHM(sh.querySelector('#rs').value), steps };
        s.routines = rid ? s.routines.map(x => x.id === rid ? nr : x) : s.routines.concat(nr);
        closeSheet(); commit(s, 'Routine saved'); };
    });
  }
  function habitSheet() {
    let target = 4, ic = 'dot';
    openSheet(`<div class="sheethead"><h2>New habit</h2></div><div class="field"><label for="hn">Habit</label><input id="hn" placeholder="e.g. Walk outside"></div>${iconRow('dot')}
      <div class="field"><label>Days a week</label>${chips([1, 2, 3, 4, 5, 6, 7], target, 'ht')}</div><p class="note">Counting days a week means a missed day never breaks your progress.</p>
      <div class="sticky"><button class="btn primary" data-hsave>Save</button></div>`, sh => {
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.ic) { ic = pickIcon(sh, b); return; }
        if (b.dataset.ht) { target = +b.dataset.ht; sh.querySelectorAll('[data-ht]').forEach(x => x.classList.toggle('on', +x.dataset.ht === target)); return; }
        if (b.dataset.hsave === undefined) return; const name = sh.querySelector('#hn').value.trim(); if (!name) return toast('Name the habit first');
        const s = clone(); s.habits.push({ id: uid(), name, icon: ic, target, created: today() }); closeSheet(); commit(s, 'Habit added'); };
    });
  }
  const UI_NAMES = { a: 'Runway', b: 'Day stack', c: 'Sun arc', d: 'Timeline', e: 'Receipt', f: 'Day parts', g: 'Packing box', h: 'Minimal', i: 'Garden' };
  function settingsSheet() {
    const st = state.settings, busy = (st.busy && st.busy[1] && st.busy[1][0]) || null, looks = LG.themes();
    const LOOK = { daylight: ['Daylight', 'F3EFE7', '355070', 'EAAC8B'], oxblood: ['Oxblood', 'F6EEDC', '1B1714', '7A1E1E'], tide: ['Tide', 'EAF4F4', '13343B', '9ED8CF'],
      oat: ['Oat', 'F2EEE8', '463F3A', 'D5C4B7'], pencil: ['Pencil', 'F0EEE9', '2D3142', 'EF8354'], spruce: ['Spruce', 'EDF0EB', '2F3E46', 'A9C4AF'], sunny: ['Sunny', 'FAF5EA', '264653', 'E9C46A'] };
    const lookChip = v => { const l = LOOK[v]; return l ? `<span class="lsw" aria-hidden="true">${l.slice(1).map(c => `<i style="background:#${c}"></i>`).join('')}</span>${l[0]}` : v; };
    const su = st.setup, card = su && window.DP_CARDS.find(c => c.id === su.card);
    openSheet(`<div class="sheethead"><h2>Settings</h2></div>
      <h3>My setup</h3><div class="mysetup"><span class="ico">${DPIcon(card ? card.icon : 'dot')}</span><div class="main"><div class="t">${card ? esc(card.name) : st.demo ? 'Example day' : 'My own setup'}</div><div class="s">Choosing again adds that card's routines and habits. It never deletes yours.</div></div><button class="chip" data-x="again">Choose again</button></div>
      <h3>Your day</h3><div class="twocol"><div class="field"><label for="sds">Day starts</label><input id="sds" type="time" value="${hm(st.dayStart)}"></div><div class="field"><label for="sde">Day ends</label><input id="sde" type="time" value="${hm(st.dayEnd)}"></div></div>
      <h3>Busy hours on weekdays <span class="muted">(work, school)</span></h3><div class="twocol"><div class="field"><label for="sbs">From</label><input id="sbs" type="time" value="${busy ? hm(busy[0]) : ''}"></div><div class="field"><label for="sbe">To</label><input id="sbe" type="time" value="${busy ? hm(busy[1]) : ''}"></div></div>
      <h3>Breathing room</h3><p class="note">Time kept free for getting from one thing to the next.</p>${chips([10, 20, 30], st.room, 'room', v => v + '%')}
      <button class="toggle ${st.learn ? 'on' : ''}" data-learn aria-pressed="${!!st.learn}"><span class="sw"></span>Learn my timing</button>
      <button class="toggle ${st.focus !== false ? 'on' : ''}" data-focusmod aria-pressed="${st.focus !== false}"><span class="sw"></span>Focus timer</button>
      <h3>Look</h3><div class="looks">${chips(looks, st.skin || looks[0], 'look', lookChip)}</div>
      ${chips(['auto', 'light', 'dark'], st.theme || 'auto', 'th', v => ({ auto: 'Auto', light: 'Light', dark: 'Dark' }[v]))}
      ${(st.skin || looks[0]) === 'daylight' ? `<h3>Daylight paper</h3>${chips(['follow', 'dawn', 'day', 'dusk'], st.paperLock || 'follow', 'paper', v => v === 'follow' ? 'Follows my day' : v[0].toUpperCase() + v.slice(1))}` : ''}
      <h3>Today picture</h3><p class="note">Nine ways to see the same day. Pick the one that reads best to you; getting around stays the same.</p>${chips(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'], window.DP_UI, 'ui', v => UI_NAMES[v])}
      <h3>Your data</h3><div class="chips"><button class="chip" data-x="backup">Save a backup</button><button class="chip" data-x="restore">Restore</button><button class="chip" data-x="csv">Tasks as CSV</button><button class="chip" data-x="demo">Example day</button><button class="chip" data-x="clear">Start over</button></div>
      <input id="file" type="file" accept="application/json" hidden>
      <div class="sticky"><button class="btn primary" data-sdone>Done</button></div>`, sh => {
      const saveTimes = () => { const s = state.settings; const a = parseHM(sh.querySelector('#sds').value), b = parseHM(sh.querySelector('#sde').value);
        if (a != null) s.dayStart = a; if (b != null) s.dayEnd = b <= s.dayStart ? b + 1440 : b;
        const f = parseHM(sh.querySelector('#sbs').value), t = parseHM(sh.querySelector('#sbe').value);
        s.busy = f != null && t != null && t > f ? { 1: [[f, t]], 2: [[f, t]], 3: [[f, t]], 4: [[f, t]], 5: [[f, t]] } : {}; };
      sh.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset, s = state.settings;
        if (d.sdone !== undefined) { saveTimes(); await S.save(state); closeSheet(); return render(); }
        if (d.room) s.room = +d.room; if (d.learn !== undefined) s.learn = !s.learn; if (d.focusmod !== undefined) s.focus = s.focus === false; if (d.look) s.skin = d.look; if (d.th) s.theme = d.th;
        if (d.paper) s.paperLock = d.paper === 'follow' ? null : d.paper;
        if (d.ui) { try { localStorage.setItem('dp-ui', d.ui); } catch (err) { /* private mode */ } window.DP_UI = d.ui; document.documentElement.setAttribute('data-ui', d.ui); }
        if (d.x === 'backup') return S.download(S.backupBlob(state), `daily-planner-backup-${today()}.json`);
        if (d.x === 'csv') return S.download(new Blob([S.tasksCsv(state)], { type: 'text/csv' }), `daily-planner-tasks-${today()}.csv`);
        if (d.x === 'restore') return sh.querySelector('#file').click();
        if (d.x === 'demo') { closeSheet(); state = demoState(); await S.save(state); view = { tab: 'today', ahead: 0 }; render(); return toast('Example day loaded'); }
        if (d.x === 'again') { saveTimes(); await S.save(state); closeSheet(); render(); return onboarding(true); }
        if (d.x === 'clear') { closeSheet(); const keep = { theme: s.theme, skin: s.skin }; state = upgrade({ ...S.blank(), settings: { ...S.blank().settings, ...keep } }); await S.save(state); render(); return onboarding(false); }
        saveTimes(); await S.save(state); closeSheet(); settingsSheet(); render(); };
      sh.querySelector('#file').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const s = S.parseBackup(await f.text()); closeSheet(); await commit(upgrade(s), 'Backup restored'); } catch (err) { toast('That file is not a Daily Planner backup'); } };
    });
  }
  // ---------- start-up: "Which day sounds like yours?" (build 5; research 2026-12-04: a card + 2-3 questions, 5 screens at most) ----------
  // Screen 1 card · 2 day start/end · 3 busy hours · 4 what to start with · 5 preview + Today picture. Choosing again later only ADDS.
  function onboarding(again) {
    const CARDS = window.DP_CARDS, L = $('#layer');
    let i = 0, card = null, o = null;
    const chipsOf = c => [...c.routines.map(r => `${r.name} ${r.steps.reduce((a, x) => a + x[1], 0)} min`), ...c.habits.slice(0, 2).map(h => `${h[0]} ${h[2]}×/wk`)].slice(0, 3);
    const pick = c => { card = c; const st = state.settings, b = st.busy && st.busy[1] && st.busy[1][0];   // choosing again starts from YOUR times, not the card's
      o = again ? { start: st.dayStart, end: st.dayEnd, busy: b ? b.slice() : null, rout: true, hab: true, focus: st.focus !== false, learn: st.learn !== false, ui: c.ui }
        : { start: c.start, end: c.end, busy: c.busy ? c.busy.slice() : null, rout: true, hab: true, focus: c.focus, learn: true, ui: c.ui }; };
    const draft = () => {   // the state this set-up would make (nothing is saved until "Start my day")
      const s = again ? clone() : upgrade({ ...S.blank(), settings: { ...S.blank().settings, theme: state.settings.theme, skin: state.settings.skin } }), st = s.settings;
      st.dayStart = o.start; st.dayEnd = o.end <= o.start ? o.end + 1440 : o.end;
      st.busy = o.busy ? Object.fromEntries([1, 2, 3, 4, 5].map(k => [k, [o.busy.slice()]])) : {};
      st.focus = o.focus; st.learn = o.learn;
      const items = window.DP_CARD_ITEMS(card, st.dayStart, st.dayEnd, today(), uid), has = new Set([...s.routines, ...s.habits].map(x => x.name.toLowerCase()));
      if (o.rout) s.routines.push(...items.routines.filter(x => !has.has(x.name.toLowerCase())));
      if (o.hab) s.habits.push(...items.habits.filter(x => !has.has(x.name.toLowerCase())));
      st.setup = { card: card.id, date: today() }; st.onboarded = true; delete st.demo;
      return s;
    };
    const dots = () => `<div class="obdots" aria-hidden="true">${[0, 1, 2, 3, 4].map(k => `<i class="${k === i ? 'on' : k < i ? 'done' : ''}"></i>`).join('')}</div>`;
    const back = () => i ? '<button class="lnk obback" data-ob="back">‹ Back</button>' : (again ? '<button class="lnk obback" data-ob="close">Cancel</button>' : '');
    const time = (id, lab, v) => `<div class="field"><label for="${id}">${lab}</label><input id="${id}" type="time" value="${v == null ? '' : hm(v)}"></div>`;
    const tog = (k, on, label, sub) => `<button class="toggle ${on ? 'on' : ''}" data-ot="${k}" aria-pressed="${on}"><span class="sw"></span><span class="tl">${label}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`;
    function screen() {
      if (i === 0) return `<div class="obhead">${back()}${dots()}</div><h1 class="obt">Which day sounds like yours?</h1><p class="obsub">Pick the closest. It sets up your routines and habits, and you can change anything later.</p>
        <div class="obcards">${CARDS.map(c => `<button class="obcard ${card && card.id === c.id ? 'on' : ''}" data-card="${c.id}"><span class="obic">${DPIcon(c.icon)}</span><span class="obtx"><b>${esc(c.name)}</b><em>“${esc(c.line)}”</em><span class="obhow">${esc(c.how)}</span>
          ${chipsOf(c).length ? `<span class="obchips">${chipsOf(c).map(x => `<i>${esc(x)}</i>`).join('')}</span>` : ''}</span></button>`).join('')}</div>
        ${again ? '' : '<div class="obfoot"><button class="lnk" data-ob="blank">Skip, start blank</button><button class="lnk" data-ob="demo">See an example day</button></div>'}`;
      if (i === 1) return `<div class="obhead">${back()}${dots()}</div><h1 class="obt">When does your day run?</h1><p class="obsub">The time check counts the hours between these. ${card.id === 'night' ? 'An end after midnight is fine.' : 'Roughly is fine.'}</p>
        <div class="twocol">${time('obs', 'My day starts', o.start)}${time('obe', 'and ends', o.end % 1440)}</div>
        <div class="sticky"><button class="btn primary" data-ob="next">Next</button></div>`;
      if (i === 2) return `<div class="obhead">${back()}${dots()}</div><h1 class="obt">Any set hours on weekdays?</h1><p class="obsub">Work, classes or shifts. These come off your free time. Leave them empty if your days are your own${card.id === 'night' ? ' or your shifts change' : ''}.</p>
        <div class="twocol">${time('obf', 'From', o.busy && o.busy[0])}${time('obt2', 'To', o.busy && o.busy[1])}</div>
        <div class="sticky twobtn"><button class="btn" data-ob="nobusy">No set hours</button><button class="btn primary" data-ob="next">Next</button></div>`;
      if (i === 3) return `<div class="obhead">${back()}${dots()}</div><h1 class="obt">Start me with…</h1><p class="obsub">Turn off what you don't need. You can add or remove anything later.</p>
        ${card.routines.length ? tog('rout', o.rout, 'Starter routines', card.routines.map(r => `${r.name} (${r.steps.reduce((a, x) => a + x[1], 0)} min)`).join(' · ')) : ''}
        ${card.habits.length ? tog('hab', o.hab, 'Starter habits', card.habits.map(h => `${h[0]} ${h[2]}×/wk`).join(' · ')) : ''}
        ${tog('focus', o.focus, 'Focus timer', 'A Start button on the task you’re doing now')}
        ${tog('learn', o.learn, 'Learn my timing', 'Compares your guesses with how long things really take')}
        <p class="note">Nothing here tracks meals or money. It's just your time.</p>
        <div class="sticky"><button class="btn primary" data-ob="next">Next</button></div>`;
      // 5: preview the day with what's preloaded, on the suggested Today picture (swap before starting)
      const s = draft(), keep = state; let pic;
      state = s; try { const n = nowP(), r = E.day(s, n.date, { now: n.min, nowMs: n.ms }); pic = picture(o.ui, r, n.date) + (o.ui === 'b' ? stack(r) : ''); } finally { state = keep; }
      const opts = [...new Set([card.ui, 'a', 'h', 'd'])].slice(0, 3);
      return `<div class="obhead">${back()}${dots()}</div><h1 class="obt">Here's your day</h1><p class="obsub">${esc(card.name)}${s.routines.length || s.habits.length ? `, with ${[s.routines.length ? s.routines.length + ' routine' + (s.routines.length > 1 ? 's' : '') : '', s.habits.length ? s.habits.length + ' habit' + (s.habits.length > 1 ? 's' : '') : ''].filter(Boolean).join(' and ')}` : ''}. Pick how Today looks:</p>
        <div class="chips obpics" role="group" aria-label="Today picture">${opts.map(v => `<button class="chip ${o.ui === v ? 'on' : ''}" data-oui="${v}" aria-pressed="${o.ui === v}">${UI_NAMES[v]}${v === card.ui ? ' · suggested' : ''}</button>`).join('')}</div>
        <section class="hero dayhero obprev" inert>${pic}</section><p class="note">Seven more pictures in Settings > Today picture.</p>
        <div class="sticky"><button class="btn primary" data-ob="go">Start my day</button></div>`;
    }
    function show() {
      L.innerHTML = `<div class="onb" role="dialog" aria-modal="true" aria-label="Set up your day"><div class="obin">${screen()}</div></div>`;
      const t = L.querySelector('.obt'); if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
      L.querySelector('.onb').scrollTop = 0;
    }
    function read() {   // keep typed times when moving between screens
      const v = id => { const x = L.querySelector('#' + id); return x ? parseHM(x.value) : undefined; };
      if (i === 1) { const a = v('obs'), z = v('obe'); if (a != null) o.start = a; if (z != null) o.end = z <= o.start ? z + 1440 : z; }
      if (i === 2) { const f = v('obf'), t = v('obt2'); o.busy = f != null && t != null && t > f ? [f, t] : null; }
    }
    L.onclick = async e => {
      const b = e.target.closest('button'); if (!b || !L.querySelector('.onb')) return; const d = b.dataset;
      if (d.card) { pick(CARDS.find(c => c.id === d.card)); i = 1; return show(); }
      if (d.ot) { o[d.ot] = !o[d.ot]; return show(); }
      if (d.oui) { o.ui = d.oui; return show(); }
      if (d.ob === 'back') { read(); i--; return show(); }
      if (d.ob === 'close') { L.innerHTML = ''; L.onclick = null; return; }
      if (d.ob === 'next') { read(); i++; return show(); }
      if (d.ob === 'nobusy') { o.busy = null; i++; return show(); }
      if (d.ob === 'demo') { L.innerHTML = ''; L.onclick = null; state = demoState(); await S.save(state); return render(); }
      if (d.ob === 'blank') { L.innerHTML = ''; L.onclick = null; const s = clone(); s.settings.onboarded = true; s.settings.setup = { card: 'blank', date: today() }; return commit(s, null); }
      if (d.ob === 'go') {
        const s = draft(); L.innerHTML = ''; L.onclick = null;
        try { localStorage.setItem('dp-ui', o.ui); } catch (err) { /* private mode */ }
        window.DP_UI = o.ui; document.documentElement.setAttribute('data-ui', o.ui);
        view = { tab: 'today', ahead: 0 }; await commit(s, null);
        toast(again ? `Added ${card.name}'s routines and habits` : `Set up as ${card.name}. Change it any time in Settings`);
      }
    };
    if (qp.get('obcard')) { pick(CARDS.find(c => c.id === qp.get('obcard')) || CARDS[0]); i = Math.min(4, +qp.get('obstep') || 1); }
    show();
  }
  function calendarFile(onlyId) {   // the phone's own calendar does the alerts (no server, no push)
    const d = today(), ymd = d.replace(/-/g, ''), stamp = ymd + 'T000000';
    const t2 = m => `${ymd}T${pad(Math.floor(m / 60) % 24)}${pad(m % 60)}00`;
    const ev = [];
    for (const a of state.appts.filter(x => x.date === d && (!onlyId || x.id === onlyId)))
      ev.push(['BEGIN:VEVENT', `UID:${a.id}-${ymd}@daily-planner`, `DTSTAMP:${stamp}`, `DTSTART:${t2(a.start)}`, `DTEND:${t2(a.end)}`, `SUMMARY:${a.title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:Leave by ${clock(a.start - (a.travel || 0))}`, `TRIGGER:-PT${(a.travel || 0) + 10}M`, 'END:VALARM', 'END:VEVENT'].join('\r\n'));
    if (!onlyId) for (const p of dayNow(d).parts.filter(x => x.kind === 'task' && x.start != null))
      ev.push(['BEGIN:VEVENT', `UID:${p.id}-${ymd}@daily-planner`, `DTSTAMP:${stamp}`, `DTSTART:${t2(p.start)}`, `DTEND:${t2(p.start + p.minutes)}`, `SUMMARY:${p.title}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${p.title}`, 'TRIGGER:-PT5M', 'END:VALARM', 'END:VEVENT'].join('\r\n'));
    if (!ev.length) return toast('Nothing with a set time today');
    S.download(new Blob([['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LayerGryph//Daily Planner//EN'].concat(ev, 'END:VCALENDAR').join('\r\n')], { type: 'text/calendar' }), `day-${d}.ics`);
  }

  // ---------- events ----------
  app.addEventListener('click', async e => {
    const b = e.target.closest('button,.row.tap'); if (!b) return; const d = b.dataset;
    if (d.ahead !== undefined) { view.ahead = +d.ahead; return render(); }
    if (d.done) return doneTask(d.done, d.d);
    if (d.focus) return focusSheet(d.focus);
    if (d.skip) { skipNow.push(d.skip); return render(); }
    if (d.task) return taskSheet(d.task, d.d);
    if (d.plan) return planSheet(d.plan);
    if (d.plant) return plantSheet(d.plant);
    if (d.routine) return routineSheet(d.routine);
    if (d.editroutine) return editRoutineSheet(d.editroutine);
    if (d.rstep) return d.sid ? tickRoutine(d.rstep, d.sid, today()) : null;
    if (d.habit) return tickHabit(d.habit, d.d);
    if (d.rans) return answerRoutine(d.rans, today(), d.ok === '1');
    if (d.rskipd) { const s = clone(); s.routineSkip[d.rskipd + '|' + d.d] = true; return commit(s, 'Skipped for that day'); }
    if (d.appt) { const a = A(d.appt); return openSheet(`<div class="sheethead"><h2>${esc(a.title)}</h2><p class="note">${dateLabel(a.date)} · ${clock(a.start)}–${clock(a.end)}${a.travel ? ` · leave by ${clock(a.start - a.travel)}` : ''}${a.back ? ` · home by ${clock(a.end + a.back)}` : ''}</p></div>
      <div class="sticky twobtn"><button class="btn danger" data-adel>Delete</button><button class="btn primary" data-acal>Add to calendar</button></div>`, sh => { sh.onclick = e2 => { const x = e2.target.closest('button'); if (!x) return; closeSheet();
        if (x.dataset.acal !== undefined) return calendarFile(a.id); const s = clone(); s.appts = s.appts.filter(y => y.id !== a.id); commit(s, 'Appointment deleted'); }; }); }
    if (d.cal) return calendarFile(d.cal);
    if (d.tabgo) { view = { tab: d.tabgo, ahead: 0 }; scrollTo(0, 0); return render(); }
    const act = d.act;
    if (act === 'fit') return fitSheet();
    if (act === 'catchup') return catchSheet();
    if (act === 'parts') return partsSheet();
    if (act === 'light') { const s = clone(), x = viewDate(); if (s.light[x]) delete s.light[x]; else s.light[x] = true; return commit(s, s.light[x] ? 'Light day: only must-dos count' : 'Light day off'); }
    if (act === 'tomorrow') { view.ahead = 1; return render(); }
    if (act === 'add') return addSheet();
    if (act === 'newroutine') return editRoutineSheet(null);
    if (act === 'newhabit') return habitSheet();
    if (act === 'settings') return settingsSheet();
    if (act === 'keepui' || act === 'tryui') { const s = clone(); s.settings.setup.checked = true; await commit(s, null); return act === 'tryui' ? settingsSheet() : toast('Kept. Change it any time in Settings'); }
    if (act === 'calday') return calendarFile();
    if (act === 'install') return installSheet();
    if (act === 'backup') return S.download(S.backupBlob(state), `daily-planner-backup-${today()}.json`);
  });
  // ---------- getting around: one familiar bottom bar for every Today picture (build 5; research 2026-12-04) ----------
  const fab = $('#fab');
  const go = t => { view = { tab: t, ahead: 0 }; scrollTo(0, 0); render(); };
  document.querySelectorAll('#tabs .tab').forEach(b => { LG.pressable(b); b.onclick = () => go(b.dataset.tab); });
  fab.onclick = () => addSheet();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state) render(); });   // the runway re-flows from "now"
  setInterval(() => { if (state && !document.hidden && !document.querySelector('.sheet')) render(); }, 60000);

  // ---------- start ----------
  (async function () {
    if (!LG.buildCheck(APP_BUILD)) return;
    try { state = await S.load(); } catch (e) { state = null; }
    state = upgrade(state || S.blank());
    const wantDemo = location.hash === '#demo' || qp.get('demo') === '1' || (SAMPLE_FULL && !state.settings.onboarded && qp.get('tab'));
    if (wantDemo || (state.settings.demo && state.settings.demoBuild !== APP_BUILD)) { state = demoState(); await S.save(state); }
    const t = qp.get('tab'); if (t) view = { tab: t, ahead: +(qp.get('day') || 0) };
    if (qp.get('light') === '1') state.light[viewDate()] = true;
    render();
    const sh = qp.get('sheet');
    if (sh === 'fit') fitSheet(); else if (sh === 'catchup') catchSheet(); else if (sh === 'add') addSheet(); else if (sh === 'settings') settingsSheet(); else if (sh === 'parts') partsSheet(); else if (sh === 'routine') editRoutineSheet('am'); else if (sh === 'habit') habitSheet();
    else if (sh === 'plan') { const x = state.tasks.find(y => !y.day && y.status === 'open'); if (x) planSheet(x.id); }
    else if (sh === 'focus') { const r = dayNow(today()), p = r.parts.find(x => x.kind === 'task'); if (p) focusSheet(p.id); }
    else if (sh === 'setup') onboarding(qp.get('again') === '1');
    else if (sh === 'install') installSheet(qp.get('os'));
    else if (sh === 'plant' && state.routines[0]) plantSheet(state.routines[0].id);
    else if (!state.settings.onboarded) onboarding(false);
    LG.registerSW();
  })();
})();

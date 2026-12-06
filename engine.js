/* LayerGryph Daily Planner: the time engine. Pure functions, no DOM, no storage, no clock reads.
 * Rules are SPEC.md section 3 (approved 2026-12-03). There is no source spreadsheet, so the proof is the
 * independent model in tests/model.js (minute-by-minute, written from the SPEC text) plus hand-worked cases.
 *
 * Units: times of day are whole minutes from midnight of the PLANNER day (0..1440+); a day end after midnight
 * is stored as > 1440 (e.g. 1:30 am = 1530). Dates are 'YYYY-MM-DD'. Durations are whole minutes.
 *
 *   Window    = max(now, day start) .. day end          (planning ahead: the whole day)
 *   Busy      = busy hours + appointments (with travel) inside the window, overlaps once
 *   Free      = Window - Busy
 *   Usable    = Free x (1 - room%)                       (rounded half up to a minute)
 *   Realistic = max(5, guess x my timing, to the nearest 5)   no guess = 15 min
 *   Planned   = Realistic of open tasks (minus timer minutes spent) + unticked routine steps
 *               (Light day: must-dos + routines only)
 *   Fit       = Usable - Planned
 *   My timing = median of capped (0.25..4) actual/guess over the last 30, to 0.1, kept 0.5..3; needs 5
 * Build 8 (2026-12-06, research-backed, see _review/Inbox flow and 15 people):
 *   Appointment busy = start - travel .. end + back (travel there and back)
 *   A routine counts 0 when skipped for that date, or (only when "now" is known) once its whole slot has passed
 *   (start + all its steps' minutes <= now) and it wasn't fully ticked: it waits for "Done / Skipped" instead.
 *   clashes(): routines and timed tasks whose slot (start .. start + counted minutes) overlaps busy hours or an appointment.
 */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const toMs = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const addDays = (d, n) => iso(toMs(d) + n * DAY);
  const dow = d => new Date(toMs(d)).getUTCDay();                    // 0 = Sunday
  const diffDays = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY); // b - a
  const daysInMonth = d => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).getUTCDate();
  const weekStartOf = (d, ws) => addDays(d, -((dow(d) - (ws || 0) + 7) % 7));
  const roundHalfUp = v => Math.floor(Math.round(v * 1e6) / 1e6 + 0.5);

  const DEFAULT_GUESS = 15, MIN_REAL = 5, TIMING_N = 30, TIMING_NEED = 5;
  const CHIP = { quicker: 0.75, right: 1, longer: 1.5, much: 2 };   // "How long did it take?"
  const DEFAULTS = { dayStart: 450, dayEnd: 1350, busy: {}, room: 20, weekStart: 1, learn: true };

  const settingsOf = st => Object.assign({}, DEFAULTS, (st && st.settings) || {});

  // ---------- which planner day "now" belongs to (night owls: 00:40 is still yesterday until day end)
  function plannerNow(date, wallMin, settings) {
    const s = Object.assign({}, DEFAULTS, settings || {});
    if (s.dayEnd > 1440 && wallMin < s.dayEnd - 1440 && wallMin < s.dayStart) return { date: addDays(date, -1), min: wallMin + 1440 };
    return { date, min: wallMin };
  }

  // ---------- repeats
  // rule: {every:'day'} | {every:'weekdays'} | {every:'days', days:[0..6]} | {every:'n', n} | {every:'month', day}
  function occurs(rule, anchor, d) {
    if (!rule) return d === anchor;
    if (d < anchor) return false;
    switch (rule.every) {
      case 'day': return true;
      case 'weekdays': { const w = dow(d); return w >= 1 && w <= 5; }
      case 'days': return (rule.days || []).includes(dow(d));
      case 'n': return diffDays(anchor, d) % Math.max(1, rule.n | 0) === 0;
      case 'month': { const want = Math.min(rule.day | 0 || 1, daysInMonth(d)); return +d.slice(8, 10) === want; }
      default: return false;
    }
  }
  const logFor = (st, id, d) => (st.log || []).find(l => l.task === id && l.date === d);

  // The open task items on a date: one-off tasks planned for it + repeating instances not yet logged.
  function itemsOn(st, d) {
    const out = [];
    for (const t of st.tasks || []) {
      if (!t.day) continue;                                   // Inbox
      if (t.repeat) {
        if (occurs(t.repeat, t.day, d) && !logFor(st, t.id, d) && (!t.until || d <= t.until)) out.push({ task: t, date: d, repeat: true });
      } else if (t.day === d && t.status === 'open') out.push({ task: t, date: d, repeat: false });
    }
    return out;
  }

  // ---------- my timing
  function timingSamples(st, area) {
    const s = [];
    for (const t of st.tasks || []) {
      if (area && t.area !== area) continue;
      if (!t.repeat && t.status === 'done' && t.guess > 0 && t.actual > 0) s.push({ at: t.doneAt || 0, r: t.actual / t.guess });
      if (t.repeat && t.guess > 0) for (const l of st.log || [])
        if (l.task === t.id && l.status === 'done' && l.actual > 0) s.push({ at: l.doneAt || 0, r: l.actual / t.guess });
    }
    return s.sort((a, b) => b.at - a.at).slice(0, TIMING_N);
  }
  function median(xs) {
    const a = xs.slice().sort((x, y) => x - y), n = a.length;
    return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
  }
  function myTiming(st, area) {
    const s = settingsOf(st);
    const samples = timingSamples(st, area);
    if (!s.learn) return { value: 1, n: samples.length, learning: false, off: true };
    if (samples.length < TIMING_NEED) return { value: 1, n: samples.length, learning: true };
    const m = median(samples.map(x => Math.min(4, Math.max(0.25, x.r))));
    const v = Math.min(3, Math.max(0.5, roundHalfUp(m * 10) / 10));
    return { value: v, n: samples.length, learning: false };
  }
  function realistic(guess, timing) {              // no guess = a flat 15 min (SPEC 3), not scaled by my timing
    if (!(guess > 0)) return DEFAULT_GUESS;
    return Math.max(MIN_REAL, roundHalfUp((guess * (timing || 1)) / 5) * 5);
  }
  // minutes already spent on a task's running/paused timer (nowMs only matters while it runs)
  function spent(timer, nowMs) {
    if (!timer) return 0;
    const run = timer.start ? Math.max(0, (nowMs - timer.start) / 60000) : 0;
    return Math.floor((timer.spent || 0) + run);
  }
  const chipActual = (guess, chip) => (guess > 0 && CHIP[chip] ? roundHalfUp(guess * CHIP[chip]) : null);

  // ---------- intervals
  function merge(iv) {
    const a = iv.filter(x => x[1] > x[0]).sort((x, y) => x[0] - y[0]), out = [];
    for (const x of a) { const l = out[out.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else out.push([x[0], x[1]]); }
    return out;
  }
  const clip = (iv, a, b) => iv.map(x => [Math.max(a, x[0]), Math.min(b, x[1])]).filter(x => x[1] > x[0]);
  const total = iv => iv.reduce((s, x) => s + x[1] - x[0], 0);

  function busyOn(st, d) {
    const s = settingsOf(st), raw = [];
    for (const b of (s.busy && s.busy[dow(d)]) || []) raw.push({ from: b[0], to: b[1], kind: 'busy' });
    for (const a of st.appts || []) if (a.date === d)
      raw.push({ from: a.start - (a.travel || 0), to: a.end + (a.back || 0), kind: 'appt', id: a.id, leaveBy: a.start - (a.travel || 0) });
    return raw;
  }

  // ---------- the day's numbers (SPEC 3). opts: { now: minutes or null (planning ahead), nowMs, shift }
  // shift = UTC-offset change across the window in minutes (daylight saving): +60 spring forward, -60 fall back.
  function day(st, d, opts) {
    opts = opts || {};
    const s = settingsOf(st), light = !!(st.light && st.light[d]);
    const wStart = opts.now == null ? s.dayStart : Math.max(opts.now, s.dayStart), wEnd = s.dayEnd;
    const span = wEnd - wStart, windowMin = span > 0 ? Math.max(0, span - (opts.shift || 0)) : 0;  // shift only when the window is open
    const busyRaw = busyOn(st, d), busyIv = merge(clip(busyRaw.map(b => [b.from, b.to]), wStart, wEnd));
    const busy = Math.min(windowMin, total(busyIv));
    const free = Math.max(0, windowMin - busy);
    const usable = roundHalfUp(free * (1 - s.room / 100));
    const tAll = myTiming(st), tArea = {};
    const timingFor = t => {
      if (!t.area || !s.learn) return tAll.value;
      if (!(t.area in tArea)) { const a = myTiming(st, t.area); tArea[t.area] = a.learning ? tAll.value : a.value; }
      return tArea[t.area];
    };
    const parts = [];
    let noGuess = 0;
    for (const it of itemsOn(st, d)) {
      const t = it.task;
      if (light && !t.must) continue;
      const real = realistic(t.guess, timingFor(t));
      const used = it.repeat ? 0 : spent(t.timer, opts.nowMs || 0);
      const left = Math.max(0, real - used);
      if (!(t.guess > 0)) noGuess++;
      parts.push({ kind: 'task', id: t.id, title: t.title, must: !!t.must, guess: t.guess || null, realistic: real, spent: used, minutes: left, start: t.start == null ? null : t.start, order: t.order || 0, repeat: it.repeat });
    }
    for (const r of st.routines || []) {
      if (!(r.days || [0, 1, 2, 3, 4, 5, 6]).includes(dow(d))) continue;
      const ticked = (st.routineTicks && st.routineTicks[r.id + '|' + d]) || [];
      const left = (r.steps || []).filter(x => !ticked.includes(x.id)).reduce((a, x) => a + (x.min || 0), 0);
      const full = (r.steps || []).reduce((a, x) => a + (x.min || 0), 0);
      const skipped = !!(st.routineSkip && st.routineSkip[r.id + '|' + d]);
      const past = !skipped && left > 0 && opts.now != null && r.start != null && r.start + full <= opts.now;   // its time has gone: ask, don't count
      parts.push({ kind: 'routine', id: r.id, title: r.name, minutes: skipped || past ? 0 : left, start: r.start == null ? null : r.start,
        stepsLeft: (r.steps || []).filter(x => !ticked.includes(x.id)).length, full, skipped, ask: past });
    }
    parts.sort(orderCmp);
    const planned = parts.reduce((a, p) => a + p.minutes, 0);
    return { date: d, light, window: windowMin, windowStart: wStart, windowEnd: wEnd, busy, busyIv, busyRaw, free, room: s.room, usable,
      planned, fit: usable - planned, parts, noGuess, timing: tAll };
  }
  // the day's order: things with a start time by time; the rest by the user's order; routines go to their time
  function orderCmp(a, b) {
    const ka = a.start != null ? a.start : Infinity, kb = b.start != null ? b.start : Infinity;
    if (ka !== kb) return ka - kb;
    if (a.kind !== b.kind) return a.kind === 'routine' ? -1 : 1;
    return (a.order || 0) - (b.order || 0) || String(a.id).localeCompare(String(b.id));
  }

  // ---------- clashes: things with a set time that sit on top of busy hours or an appointment (one line each, first overlap)
  function clashes(st, dayRes) {
    const out = [], raw = dayRes.busyRaw.slice().sort((x, y) => x.from - y.from);
    for (const p of dayRes.parts) {
      if (p.start == null || !(p.minutes > 0)) continue;
      const a = p.start, b = p.start + p.minutes;
      if (b <= dayRes.windowStart) continue;
      const hit = raw.find(x => x.from < b && x.to > a);
      if (hit) out.push({ id: p.id, kind: p.kind, title: p.title, from: a, to: b, withKind: hit.kind, withId: hit.id || null, withFrom: hit.from, withTo: hit.to });
    }
    return out;
  }

  // ---------- Make it fit: movable tasks, biggest first (never appointments, must-dos or routines)
  function fitCandidates(dayRes) {
    return dayRes.parts.filter(p => p.kind === 'task' && !p.must && p.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes || String(a.title).localeCompare(String(b.title)));
  }

  // ---------- the runway: segments over the window, tasks in order with proportional breathing room;
  // what doesn't fit spills past the end, drawn at task minutes (so total spill = Over by, to the minute).
  function runway(dayRes) {
    const { windowStart: a, windowEnd: b, busyIv, room } = dayRes;
    const segs = [];
    for (const x of busyIv) segs.push({ type: 'busy', from: x[0], to: x[1] });
    const freeIv = []; let c = a;
    for (const x of busyIv) { if (x[0] > c) freeIv.push([c, x[0]]); c = Math.max(c, x[1]); }
    if (b > c) freeIv.push([c, b]);
    const k = room >= 100 ? Infinity : 1 / (1 - room / 100);            // real minutes a task minute needs, with room
    let spillAt = b;
    // take up to `want` real minutes of free time at or after `from`, earliest first; returns what is left
    const take = (p, from, want) => {
      for (let i = 0; i < freeIv.length && want > 1e-9; i++) {
        const iv = freeIv[i]; if (iv[1] <= from + 1e-9) continue;
        const s0 = Math.max(iv[0], from), got = Math.min(iv[1] - s0, want); if (got <= 1e-9) continue;
        const taskPart = got / k;
        segs.push({ type: p.kind, id: p.id, from: s0, to: s0 + taskPart });
        if (got - taskPart > 1e-9) segs.push({ type: 'room', from: s0 + taskPart, to: s0 + got });
        // cut the used piece out of the free list
        const rest = []; if (s0 > iv[0] + 1e-9) rest.push([iv[0], s0]); if (iv[1] > s0 + got + 1e-9) rest.push([s0 + got, iv[1]]);
        freeIv.splice(i, 1, ...rest); i += rest.length - 1;
        want -= got;
      }
      return want;
    };
    const place = (p, start) => {
      let want = p.minutes * k;
      if (start != null) want = take(p, start, want);                 // things with a time sit at their time...
      want = take(p, a, want);                                         // ...and anything left fills the earliest gaps
      if (want > 1e-9) { const m = want / k; segs.push({ type: 'spill', id: p.id, kind: p.kind, from: spillAt, to: spillAt + m }); spillAt += m; }
    };
    const parts = dayRes.parts.filter(p => p.minutes > 0);
    for (const p of parts) if (p.start != null && p.start > a) place(p, p.start);
    for (const p of parts) if (!(p.start != null && p.start > a)) place(p, null);
    for (const sg of segs) { sg.from = Math.round(sg.from); sg.to = Math.round(sg.to); }
    return { segments: segs.filter(sg => sg.to > sg.from).sort((x, y) => x.from - y.from), start: a, end: b, spill: Math.max(0, roundHalfUp(spillAt - b)) };
  }

  // ---------- Catch up: open one-offs from earlier days + the LATEST missed copy of each repeat (once)
  function catchUp(st, today) {
    const out = [];
    for (const t of st.tasks || []) {
      if (!t.day) continue;
      if (!t.repeat) { if (t.status === 'open' && t.day < today) out.push({ task: t, date: t.day, moved: t.moved || 0, smaller: (t.moved || 0) >= 3 }); continue; }
      for (let d = addDays(today, -1), i = 0; d >= t.day && i < 370; d = addDays(d, -1), i++) {
        if (t.until && d > t.until) continue;
        if (!occurs(t.repeat, t.day, d)) continue;
        if (!logFor(st, t.id, d)) out.push({ task: t, date: d, moved: 0, smaller: false });
        break;                                                         // only the latest occurrence matters
      }
    }
    return out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : String(x.task.id).localeCompare(String(y.task.id))));
  }

  // ---------- Now card (SPEC 4), first match wins. skip = ids the user tapped "Not now" on.
  function nowCard(st, d, nowMin, opts) {
    opts = opts || {};
    const skip = opts.skip || [];
    const res = opts.dayRes || day(st, d, { now: nowMin, nowMs: opts.nowMs });
    const appts = (st.appts || []).filter(a => a.date === d && !skip.includes(a.id))
      .map(a => ({ a, leave: a.start - (a.travel || 0) })).filter(x => x.leave - nowMin <= 30 && nowMin < x.a.start).sort((x, y) => x.leave - y.leave);
    if (appts.length) return { rule: 1, kind: 'appt', id: appts[0].a.id, leaveBy: appts[0].leave };
    const rt = res.parts.find(p => p.kind === 'routine' && p.start != null && p.start <= nowMin && p.minutes > 0 && !skip.includes(p.id));
    if (rt) return { rule: 2, kind: 'routine', id: rt.id, stepsLeft: rt.stepsLeft };
    const tasks = res.parts.filter(p => p.kind === 'task' && !skip.includes(p.id));
    const timed = tasks.filter(p => p.start != null && p.start - nowMin <= 15).sort((x, y) => x.start - y.start)[0];
    if (timed) return { rule: 3, kind: 'task', id: timed.id };
    const must = tasks.find(p => p.must);
    if (must) return { rule: 4, kind: 'task', id: must.id };
    if (tasks.length) return { rule: 5, kind: 'task', id: tasks[0].id };
    return { rule: 6, kind: 'done' };
  }

  // ---------- habits: "x of target this week"; streak = weeks that hit the target (first partial week skipped)
  function habitWeek(st, h, d) {
    const s = settingsOf(st), ws = weekStartOf(d, s.weekStart), we = addDays(ws, 6);
    const days = new Set((st.habitTicks || []).filter(x => x.habit === h.id && x.date >= ws && x.date <= we).map(x => x.date));
    return { done: days.size, target: h.target, hit: days.size >= h.target, weekStart: ws };
  }
  function habitStreak(st, h, d) {
    const s = settingsOf(st), firstFull = weekStartOf(h.created, s.weekStart) === h.created ? h.created : addDays(weekStartOf(h.created, s.weekStart), 7);
    let ws = weekStartOf(d, s.weekStart), n = 0;
    if (habitWeek(st, h, ws).hit && ws >= firstFull) n++;
    for (ws = addDays(ws, -7); ws >= firstFull; ws = addDays(ws, -7)) { if (habitWeek(st, h, ws).hit) n++; else break; }
    return n;
  }

  // ---------- the garden (build 13): what the work has added up to. Read-only: it never changes the day sum.
  // A routine is one plant. Points = full days tended + half a point per hour given (so a 5-minute habit kept daily
  // still grows well). Minutes use the routine's steps as they are today. A missed or skipped day adds nothing and
  // takes nothing away: points can only go up. Stages are fixed thresholds, so growth is the same for everyone.
  const STAGES = [[0, 'Seed'], [1, 'Sprout'], [3, 'Seedling'], [7, 'Young plant'], [14, 'In bud'], [21, 'In bloom'], [40, 'Full grown'],
    [70, 'Clump'], [120, 'Flower bed'], [200, 'Thicket'], [365, 'Old growth'], [550, 'Heirloom'], [800, 'Landmark']];
  const PLOTS = [[0, 'Bare plot'], [10, 'Bed'], [60, 'Garden'], [200, 'Grounds'], [500, 'Old garden'], [1200, 'Estate'], [2500, 'Park']];
  const stageOf = (pts, table) => { let i = 0; for (let k = 0; k < table.length; k++) if (pts >= table[k][0]) i = k; return i; };
  function plantStats(st, r, upTo) {
    const mins = {}; for (const x of r.steps || []) mins[x.id] = x.min || 0;
    const ids = (r.steps || []).map(x => x.id), pre = r.id + '|';
    let days = 0, minutes = 0, last7 = 0; const from7 = addDays(upTo, -6);
    for (const k in st.routineTicks || {}) {
      if (k.slice(0, pre.length) !== pre) continue;
      const d = k.slice(pre.length); if (d > upTo) continue;
      const tk = st.routineTicks[k] || []; if (!tk.length) continue;
      const full = ids.length > 0 && ids.every(id => tk.includes(id));
      minutes += tk.reduce((a, id) => a + (mins[id] || 0), 0);
      if (full) { days++; if (d >= from7) last7++; }
    }
    return { days, minutes, last7, points: days + minutes / 120 };
  }
  function garden(st, d) {
    const yesterday = addDays(d, -1);
    const plants = (st.routines || []).map((r, i) => {
      const a = plantStats(st, r, d), b = plantStats(st, r, yesterday), stage = stageOf(a.points, STAGES), next = STAGES[stage + 1] || null;
      const tk = (st.routineTicks && st.routineTicks[r.id + '|' + d]) || [];
      return { id: r.id, name: r.name, icon: r.icon || '', species: i % 5, days: a.days, minutes: a.minutes, last7: a.last7, points: a.points,
        stage, stageName: STAGES[stage][1], grew: stage > stageOf(b.points, STAGES), tendedToday: (r.steps || []).length > 0 && r.steps.every(x => tk.includes(x.id)),
        height: 1 - Math.exp(-a.points / 18), stems: stage < 7 ? 1 : Math.min(7, stage - 5 + Math.floor(Math.max(0, a.points - 365) / 100)),
        next: next ? { name: next[1], points: next[0], toGo: Math.max(1, Math.ceil(next[0] - a.points)) } : null };
    });
    const flowers = (st.habits || []).map(h => { const n = (st.habitTicks || []).filter(x => x.habit === h.id && x.date <= d).length;
      return { id: h.id, name: h.name, days: n, blooms: n ? Math.min(9, 1 + Math.floor(n / 4)) : 0 }; });
    const trees = (st.tasks || []).filter(t => (t.steps || []).length >= 2).map(t => { const done = t.status === 'done' ? t.steps.length : t.steps.filter(x => x.done).length;
      return { id: t.id, title: t.title, steps: t.steps.length, done, finished: t.status === 'done' }; });
    const grass = (st.tasks || []).filter(t => t.status === 'done').length;
    const points = plants.reduce((a, p) => a + p.points, 0) + flowers.reduce((a, f) => a + f.days, 0) / 2 + trees.reduce((a, t) => a + t.done, 0) + grass / 4;
    const lv = stageOf(points, PLOTS), nx = PLOTS[lv + 1] || null;
    // visitors come only for something true, and the line says what it was
    const visitors = [];
    const steady = plants.filter(p => p.last7 >= 6).sort((a, b) => b.last7 - a.last7)[0];
    if (steady) visitors.push({ kind: 'bird', why: `${steady.name} was tended ${steady.last7} of the last 7 days.` });
    const s = settingsOf(st), ws = weekStartOf(d, s.weekStart);
    if (flowers.length && (st.habits || []).every(h => habitWeek(st, h, ws).hit)) visitors.push({ kind: 'bee', why: 'Every habit has hit its days this week.' });
    if (trees.some(t => t.finished)) visitors.push({ kind: 'butterfly', why: 'A project with steps was finished.' });
    return { plants, flowers, trees, grass, points, level: lv, plotName: PLOTS[lv][1], nextPlot: nx ? { name: nx[1], toGo: Math.max(1, Math.ceil(nx[0] - points)) } : null,
      days: plants.reduce((a, p) => a + p.days, 0), minutes: plants.reduce((a, p) => a + p.minutes, 0), visitors };
  }

  // ---------- small helpers the app uses
  const fmt = m => { m = Math.round(Math.abs(m)); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? h + 'h ' + r + 'm' : h + 'h') : r + 'm'; };
  const clock = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), r = m % 60; return ((h + 11) % 12 + 1) + ':' + String(r).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };

  const E = { DEFAULTS, DEFAULT_GUESS, CHIP, addDays, dow, plannerNow, occurs, itemsOn, myTiming, realistic, spent, chipActual,
    merge, busyOn, day, clashes, fitCandidates, runway, catchUp, nowCard, habitWeek, habitStreak, weekStartOf, fmt, clock, median, garden, GARDEN_STAGES: STAGES, GARDEN_PLOTS: PLOTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = E; else root.DPEngine = E;
})(this);

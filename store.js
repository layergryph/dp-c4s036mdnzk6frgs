/* LayerGryph Daily Planner storage: the shared store (lib/lg-store.js).
 * NEVER change `db` after release: buyers' data lives under 'layergryph-daily-planner'. */
(function (root) {
  'use strict';
  const S = root.LGStore.create({
    db: 'layergryph-daily-planner',
    app: 'LayerGryph Daily Planner',
    blank: () => ({ version: 1, settings: { dayStart: 450, dayEnd: 1350, busy: {}, room: 20, weekStart: 1, learn: true, theme: 'auto' },
      tasks: [], appts: [], routines: [], routineTicks: {}, habits: [], habitTicks: [], log: [], light: {} }),
    validate: s => Array.isArray(s.tasks) && Array.isArray(s.appts) && Array.isArray(s.routines) && Array.isArray(s.habits),
  });
  S.tasksCsv = state => S.csv([['Task', 'Day', 'Guess (min)', 'Actual (min)', 'Status', 'Area', 'Must-do']].concat(
    state.tasks.map(t => [t.title, t.day || 'Inbox', t.guess || '', t.actual || '', t.status, t.area || '', t.must ? 'yes' : ''])));
  root.DPStore = S;
})(window);

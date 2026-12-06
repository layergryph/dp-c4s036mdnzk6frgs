/* The example day (screenshots, testing, "Explore the example day") and the buyers' starter routines.
 * Built relative to today so it always looks current. A weekday job 9 to 5, a dentist after work, a morning and a
 * wind-down routine, a week of finished tasks so "my timing" has learned (about 1.3x), three habits, a full Inbox,
 * and a little too much planned, so the time check has something to say. No real names of anyone we know. */
(function (root) {
  'use strict';
  const MORNING = () => ({ id: 'am', name: 'Morning', icon: 'sun', start: 450, days: [0, 1, 2, 3, 4, 5, 6],
    steps: [{ id: 'a1', t: 'Water + meds', min: 5 }, { id: 'a2', t: 'Shower', min: 10 }, { id: 'a3', t: 'Get dressed', min: 5 }, { id: 'a4', t: 'Breakfast', min: 10 }, { id: 'a5', t: 'Bag check: keys, phone, wallet', min: 5 }] });
  const EVENING = () => ({ id: 'pm', name: 'Wind-down', icon: 'moon', start: 1290, days: [0, 1, 2, 3, 4, 5, 6],
    steps: [{ id: 'b1', t: 'Plan tomorrow (2 min)', min: 5 }, { id: 'b2', t: 'Clothes out for tomorrow', min: 5 }, { id: 'b3', t: 'Phone on charge, away', min: 2 }, { id: 'b4', t: 'Read', min: 15 }] });

  // buyers' copy: no fake tasks, just the two starter routines (SPEC 4)
  root.DP_STARTER = function () { return { routines: [MORNING(), EVENING()] }; };

  // The start-up cards: "Which day sounds like yours?" (research: _research\Daily planner onboarding + personas research 2026-12-04.md, 3.2).
  // Each card = how that person's days work + what comes preloaded + a suggested Today picture. Times are starting guesses the buyer edits.
  // Routine start: 'S' = when the day starts, 'E-60' = an hour before it ends, a number = minutes after midnight, null = no set time.
  const W = [1, 2, 3, 4, 5], ALL = [0, 1, 2, 3, 4, 5, 6];
  const R = (name, icon, start, days, steps) => ({ name, icon, start, days, steps });
  root.DP_CARDS = [
    { id: 'coach', name: 'The Self-Coach', line: 'I keep promises to myself.', icon: 'lift', ui: 'a', start: 390, end: 1350, busy: [540, 1020], focus: true,
      how: 'A job or study, plus targets you hold yourself to: training, steps, one core exercise, a reading or research block.',
      routines: [R('Training morning', 'lift', 'S', ALL, [['Water + stretch', 5], ['Core exercise', 10], ['Plan the day', 5], ['Shower', 5]])],
      habits: [['Gym', 'lift', 3], ['8,000 steps', 'walk', 5], ['Core exercise', 'heart', 5], ['Research block (45 min)', 'book', 4]] },
    { id: 'juggler', name: 'The Juggler', line: "Everyone's schedule runs through me.", icon: 'pin', ui: 'd', start: 390, end: 1320, busy: null, focus: false,
      how: 'School runs, appointments and household jobs. Your day is set by other people’s times.',
      routines: [R('School-run morning', 'sun', 'S', W, [['Wake + dress', 10], ['Breakfast', 15], ['Bags + shoes', 10], ['Leave on time', 5]]),
        R('After school', 'loop', 930, W, [['Snack', 10], ['Homework check', 15], ['Tidy', 5]])],
      habits: [['Plan tomorrow', 'calendar', 5], ['10-minute reset', 'loop', 4]] },
    { id: 'nine', name: 'The 9-to-5er', line: 'Work is set. The rest is life admin.', icon: 'bag', ui: 'h', start: 420, end: 1350, busy: [540, 1020], focus: false,
      how: 'Set work hours. Errands, calls and chores fit before and after. Bills mostly run themselves.',
      routines: [R('Wind-down', 'moon', 'E-60', ALL, [['Tidy', 10], ['Plan tomorrow', 5], ['Screens off', 5]])],
      habits: [['Walk', 'walk', 4], ['Read', 'book', 3]] },
    { id: 'night', name: 'The Night Shift', line: "My day doesn't start in the morning.", icon: 'moon', ui: 'c', start: 840, end: 1800, busy: null, focus: false,
      how: 'Shifts, nights or changing hours. Your day can run past midnight, and the app follows it.',
      routines: [R('Before shift', 'bag', null, ALL, [['Meal', 15], ['Pack bag', 10], ['Leave on time', 5]]), R('After shift', 'moon', null, ALL, [['Wind down', 15], ['Alarm check', 5]])],
      habits: [['Sleep window kept', 'moon', 5], ['Walk', 'walk', 3]] },
    { id: 'student', name: 'The Student', line: 'Classes, deadlines, study blocks.', icon: 'book', ui: 'f', start: 450, end: 1380, busy: [540, 900], focus: true,
      how: 'Set class times, study you steer yourself, and deadlines that creep up.',
      routines: [R('Study start', 'book', null, W, [['Clear the desk', 5], ['Pick one task', 5], ['Phone away', 5]])],
      habits: [['Study block', 'book', 4], ['Review notes', 'dot', 3]] },
    { id: 'fresh', name: 'The Fresh Start', line: 'Lots of ideas. I need one next thing.', icon: 'plant', ui: 'b', start: 480, end: 1350, busy: null, focus: true,
      how: 'Many ideas, hard to start, easy to over-plan. Some days flow and some days are flat.',
      routines: [R('Easy start', 'sun', 'S', ALL, [['Water', 2], ['One small tidy', 5], ['Look at today', 3], ['Pick the first thing', 5]])],
      habits: [['Plan tomorrow', 'calendar', 4], ['Outside for 10 minutes', 'plant', 4]] },
    { id: 'free', name: 'The Freelancer', line: 'I set my own hours, so they leak.', icon: 'laptop', ui: 'g', start: 480, end: 1260, busy: null, focus: true,
      how: 'Client work, admin and deep work all fight for the same hours.',
      routines: [R('Start work', 'laptop', null, W, [['Inbox sweep', 10], ['Choose my top three', 5]])],
      habits: [['Deep work block', 'laptop', 4], ['Admin hour', 'bag', 1], ['Stop on time', 'moon', 5]] },
    { id: 'mix', name: 'Mix my own', line: 'Start with nothing preloaded.', icon: 'plus', ui: 'a', start: 450, end: 1350, busy: null, focus: true,
      how: 'A clean start. Add your own routines and habits as you go.', routines: [], habits: [] },
  ];
  // Turn a card's routines + habits into app items (fresh ids, times resolved against the buyer's own day).
  root.DP_CARD_ITEMS = function (card, dayStart, dayEnd, today, uid) {
    const at = s => s === 'S' ? dayStart : s === 'E-60' ? Math.max(dayStart, dayEnd - 60) : s;
    return {
      routines: card.routines.map(r => ({ id: uid(), name: r.name, icon: r.icon, start: at(r.start), days: r.days.slice(),
        steps: r.steps.map(x => ({ id: uid(), t: x[0], min: x[1] })) })),
      habits: card.habits.map(h => ({ id: uid(), name: h[0], icon: h[1], target: h[2], created: today })),
    };
  };

  root.DP_DEMO = function (today, E) {
    const d = n => E.addDays(today, n);
    const wk = E.dow(today) >= 1 && E.dow(today) <= 5;
    const settings = { dayStart: 450, dayEnd: 1350, busy: { 1: [[540, 1020]], 2: [[540, 1020]], 3: [[540, 1020]], 4: [[540, 1020]], 5: [[540, 1020]] }, room: 20, weekStart: 1, learn: true, theme: 'auto', demo: true, onboarded: true };
    let n = 0;
    const T = (title, day, guess, more) => Object.assign({ id: 'x' + (++n), title, day, guess, status: 'open', moved: 0, order: n, created: d(-3) }, more || {});
    // a week of finished work: guesses vs what really happened (median about 1.3)
    const past = [['Answer school email', 10, 15], ['Pick up prescription', 20, 25], ['Clean the bathroom', 30, 45], ['Online shop', 20, 20], ['Fix bike light', 15, 30],
      ['Call Mum', 20, 25], ['Sort the post', 10, 15], ['Vacuum downstairs', 20, 25], ['Renew parking permit', 15, 20], ['Batch cook soup', 45, 60], ['Change bedding', 15, 20], ['Pay credit card', 5, 5]]
      .map((x, i) => T(x[0], d(-1 - (i % 6)), x[1], { status: 'done', actual: x[2], doneAt: 1000 + i, area: ['Home', 'Errands', 'Home', 'Home', 'Errands', 'People'][i % 6] }));
    const todays = [
      T('Call the bank about the new card', d(0), 15, { must: true, area: 'Errands' }),
      T('Pay the electricity bill', d(0), 10, { must: true, area: 'Home' }),
      T('Groceries for the week', d(0), 45, { area: 'Errands', start: 1110 }),
      T('Reply to Mia about Saturday', d(0), 15, { area: 'People' }),
      T('Laundry: wash and hang', d(0), 30, { area: 'Home' }),
      T('Book the car service', d(0), null, { area: 'Errands' }),
      T('Meal prep for tomorrow', d(0), 45, { area: 'Home' }),
      T('Tidy the desk', d(0), 30, { area: 'Home' }),
    ];
    const later = [
      T('Return library books', d(-1), 10, { moved: 3, area: 'Errands' }),
      T('Birthday card for Dad', d(2), 15, { area: 'People' }),
      T('Paint the hallway', d(3), 60, { area: 'Home', steps: [{ id: 's0', t: 'Buy paint and tape', done: true }, { id: 's1', t: 'Move furniture, cover floor', done: true }, { id: 's2', t: 'First coat', done: false }, { id: 's3', t: 'Second coat', done: false }] }),
      T('Recycling out', d(-12), 5, { repeat: { every: 'days', days: [E.dow(d(-1))] }, area: 'Home' }),
    ];
    const inbox = ['Look up swimming lessons', 'New phone case?', 'Gym: cancel or keep', 'Fix the squeaky door', 'Ideas for the holiday'].map(t => T(t, null, null));
    const appts = [{ id: 'den', title: 'Dentist', date: d(0), start: 1050, end: 1095, travel: 20 }, { id: 'lunch', title: 'Lunch with Sam', date: d(1), start: 750, end: 810, travel: 15 }];
    if (!wk) settings.busy = {};
    const habits = [{ id: 'walk', name: 'Walk outside', icon: 'walk', target: 4, created: d(-30) }, { id: 'read', name: 'Read 10 pages', icon: 'book', target: 5, created: d(-30) }, { id: 'plants', name: 'Water the plants', icon: 'plant', target: 2, created: d(-30) }];
    const ws = E.weekStartOf(today, 1), habitTicks = [];
    for (let i = 1; i <= 21; i++) { const x = d(-i); if (i % 3 !== 0) habitTicks.push({ habit: 'walk', date: x }); if (i % 4 !== 1) habitTicks.push({ habit: 'read', date: x }); if (i % 3 === 0) habitTicks.push({ habit: 'plants', date: x }); }
    const routineTicks = {}; routineTicks['am|' + today] = ['a1', 'a2'];
    for (let i = 1; i <= 34; i++) { if (i % 6 !== 0) routineTicks['am|' + d(-i)] = ['a1', 'a2', 'a3', 'a4', 'a5']; if (i % 3 !== 1 && i < 20) routineTicks['pm|' + d(-i)] = ['b1', 'b2', 'b3', 'b4']; }
    return { version: 1, settings, tasks: past.concat(todays, later, inbox), appts, routines: [MORNING(), EVENING()], routineTicks, habits,
      habitTicks: habitTicks.filter(h => h.date >= E.addDays(ws, -21)), log: [], light: {} };
  };
})(window);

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
      T('Recycling out', d(-12), 5, { repeat: { every: 'days', days: [E.dow(d(-1))] }, area: 'Home' }),
    ];
    const inbox = ['Look up swimming lessons', 'New phone case?', 'Gym: cancel or keep', 'Fix the squeaky door', 'Ideas for the holiday'].map(t => T(t, null, null));
    const appts = [{ id: 'den', title: 'Dentist', date: d(0), start: 1050, end: 1095, travel: 20 }, { id: 'lunch', title: 'Lunch with Sam', date: d(1), start: 750, end: 810, travel: 15 }];
    if (!wk) settings.busy = {};
    const habits = [{ id: 'walk', name: 'Walk outside', icon: 'walk', target: 4, created: d(-30) }, { id: 'read', name: 'Read 10 pages', icon: 'book', target: 5, created: d(-30) }, { id: 'plants', name: 'Water the plants', icon: 'plant', target: 2, created: d(-30) }];
    const ws = E.weekStartOf(today, 1), habitTicks = [];
    for (let i = 1; i <= 21; i++) { const x = d(-i); if (i % 3 !== 0) habitTicks.push({ habit: 'walk', date: x }); if (i % 4 !== 1) habitTicks.push({ habit: 'read', date: x }); if (i % 3 === 0) habitTicks.push({ habit: 'plants', date: x }); }
    const routineTicks = {}; routineTicks['am|' + today] = ['a1', 'a2'];
    return { version: 1, settings, tasks: past.concat(todays, later, inbox), appts, routines: [MORNING(), EVENING()], routineTicks, habits,
      habitTicks: habitTicks.filter(h => h.date >= E.addDays(ws, -21)), log: [], light: {} };
  };
})(window);

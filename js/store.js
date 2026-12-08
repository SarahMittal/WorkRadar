/* Local state for the three basic actions: Assign, Snooze and Mark done.
   Nothing is written back to any tool; this lives in the browser only.
   No DOM access, so it can be tested on its own (see tests.html). */
(function () {
  const WR = (window.WR = window.WR || {});
  const KEY = "workradar.state.v1";

  function createStore(storage, clock = () => Date.now()) {
    let state = { done: {}, snoozed: {}, assigned: {} };
    try {
      const saved = JSON.parse(storage && storage.getItem(KEY));
      if (saved && typeof saved === "object") state = { ...state, ...saved };
    } catch { /* storage missing or corrupt: start clean */ }

    const listeners = [];
    const save = () => {
      try { storage && storage.setItem(KEY, JSON.stringify(state)); }
      catch { /* storage unavailable: changes last until reload */ }
      listeners.forEach((fn) => fn());
    };

    return {
      onChange: (fn) => listeners.push(fn),
      /** "done", "snoozed" or "open". A snooze that has run out counts as open. */
      status(key) {
        if (state.done[key]) return "done";
        if (state.snoozed[key] && state.snoozed[key] > clock()) return "snoozed";
        return "open";
      },
      snoozeUntil: (key) => (state.snoozed[key] > clock() ? state.snoozed[key] : null),
      assignee: (key) => state.assigned[key] || null,
      markDone(key) { state.done[key] = clock(); delete state.snoozed[key]; save(); },
      reopen(key) { delete state.done[key]; save(); },
      snooze(key, untilMs) {
        if (!(untilMs > clock())) throw new Error("Snooze time must be in the future.");
        state.snoozed[key] = untilMs; save();
      },
      unsnooze(key) { delete state.snoozed[key]; save(); },
      assign(key, person) { state.assigned[key] = person; save(); },
      unassign(key) { delete state.assigned[key]; save(); },
      reset() { state = { done: {}, snoozed: {}, assigned: {} }; save(); },
    };
  }

  /** Snooze choices shown in the menu, as absolute times. */
  function snoozeOptions(now = new Date()) {
    const at9 = (d) => { const x = new Date(d); x.setHours(9, 0, 0, 0); return x; };
    const tomorrow = at9(new Date(now.getTime() + 24 * 3600 * 1000));
    const monday = at9(new Date(now));
    do { monday.setDate(monday.getDate() + 1); } while (monday.getDay() !== 1);
    return [
      { label: "1 hour", until: now.getTime() + 3600 * 1000 },
      { label: "Until tomorrow, 9:00 AM", until: tomorrow.getTime() },
      { label: "Until Monday, 9:00 AM", until: monday.getTime() },
    ];
  }

  WR.createStore = createStore;
  WR.snoozeOptions = snoozeOptions;
})();

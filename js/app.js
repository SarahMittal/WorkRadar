/* WorkRadar interface. All text is inserted as text nodes, never as HTML. */
(function () {
  const WR = window.WR;
  const { engine, items, manager, team } = WR;
  const { formatAge, SOURCE_NAMES } = engine;

  const clusters = engine.buildClusters(items);
  const byKey = new Map(clusters.map((c) => [c.key, c]));
  const itemById = new Map(items.map((i) => [i.id, i]));
  const clusterOf = new Map(clusters.flatMap((c) => c.items.map((i) => [i.id, c])));

  function safeStorage() {
    try { return window.localStorage; } catch { return null; }
  }
  const store = WR.createStore(safeStorage());
  const state = { tab: "open", source: "", person: "", level: "", q: "", slackDown: false };
  // With Slack offline, ranking uses the other three tools only.
  const liveClusters = () => (state.slackDown ? engine.buildClusters(items.filter((i) => i.source !== "slack")) : clusters);

  // ---------- helpers ----------
  const $ = (sel) => document.querySelector(sel);

  function h(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs || {})) {
      if (value == null || value === false) continue;
      if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
      else if (name === "class") node.className = value;
      else node.setAttribute(name, value === true ? "" : value);
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  const ICONS = {
    slack: '<path d="M5 9h14M4 15h14M10 3 8 21M16 3l-2 18"/>',
    jira: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    github: '<circle cx="7" cy="6" r="2"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="9" r="2"/><path d="M7 8v8M17 11c0 3-4 3-8 5"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    ext: '<path d="M14 4h6v6M20 4 10 14M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    back: '<path d="m15 6-6 6 6 6"/>',
  };
  function icon(name, size = 18) {
    const doc = new DOMParser().parseFromString(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`,
      "image/svg+xml");
    return document.importNode(doc.documentElement, true);
  }
  const srcBadge = (source, big) =>
    h("span", { class: `src ${source}${big ? " big" : ""}`, title: SOURCE_NAMES[source], role: "img", "aria-label": SOURCE_NAMES[source] },
      icon(source, big ? 19 : 16));
  const levelPill = (level) => h("span", { class: `pill ${level.toLowerCase()}` }, level);
  const fmtTime = (ms) => new Date(ms).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
  const openItems = (c) => c.items.filter((i) => !i.closed);
  const sourcesOf = (c) => [...new Set(openItems(c).map((i) => i.source))];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // Work without a ticket key has no short name, so use its title and its source.
  const nameOf = (c) => (c.primary.ref ? c.key : c.title);
  const refOf = (c) => (c.primary.ref ? c.key : SOURCE_NAMES[c.primary.source]);

  // ---------- toast and undo ----------
  let toastTimer;
  function toast(message, undo) {
    clearTimeout(toastTimer);
    const host = $("#toast-host");
    const close = () => host.replaceChildren();
    host.replaceChildren(h("div", { class: "toast", role: "status" },
      h("span", {}, message),
      undo ? h("button", { type: "button", onclick: () => { undo(); close(); render(); } }, "Undo") : null));
    toastTimer = setTimeout(close, 7000);
  }

  /** Runs an action, redraws, and offers Undo. */
  function act(message, doFn, undoFn) {
    doFn();
    render();
    toast(message, undoFn);
  }

  // ---------- actions ----------
  function markDone(c) {
    const prevSnooze = store.snoozeUntil(c.key);
    act(`Marked ${nameOf(c)} as done.`, () => store.markDone(c.key), () => {
      store.reopen(c.key);
      if (prevSnooze) store.snooze(c.key, prevSnooze);
    });
  }
  function reopen(c) { act(`Reopened ${nameOf(c)}.`, () => store.reopen(c.key), () => store.markDone(c.key)); }
  function snooze(c, option) {
    act(`Snoozed ${nameOf(c)} until ${fmtTime(option.until)}.`, () => store.snooze(c.key, option.until), () => store.unsnooze(c.key));
  }
  function unsnooze(c) {
    const prev = store.snoozeUntil(c.key);
    act(`${nameOf(c)} is back in your list.`, () => store.unsnooze(c.key), () => prev && store.snooze(c.key, prev));
  }
  function assign(c, person) {
    const prev = store.assignee(c.key);
    act(`Assigned ${nameOf(c)} to ${person}.`, () => store.assign(c.key, person),
      () => (prev ? store.assign(c.key, prev) : store.unassign(c.key)));
  }
  function unassign(c) {
    const prev = store.assignee(c.key);
    act(`Cleared the assignee on ${nameOf(c)}.`, () => store.unassign(c.key), () => store.assign(c.key, prev));
  }

  function menu(label, entries, cls) {
    const list = h("div", { class: "menu-list", role: "menu" });
    for (const e of entries.filter(Boolean)) {
      if (e.sep) list.append(h("div", { class: "sep" }));
      else if (e.hd) list.append(h("div", { class: "hd" }, e.hd));
      else list.append(h("button", { type: "button", role: "menuitem", onclick: (ev) => {
        ev.target.closest("details").removeAttribute("open");
        e.on();
      } }, e.label));
    }
    return h("details", { class: "menu" }, h("summary", { class: `btn ${cls || ""}` }, label), list);
  }

  function actionBar(c, small) {
    const cls = small ? "sm" : "";
    const bar = h("div", { class: "actions" });
    const status = store.status(c.key);
    if (status === "done") {
      bar.append(h("button", { type: "button", class: `btn ${cls}`, onclick: () => reopen(c) }, "Reopen"));
      return bar;
    }
    const assignee = store.assignee(c.key);
    bar.append(menu(assignee ? `Assigned: ${assignee}` : "Assign", [
      { hd: "Assign to" },
      ...team.map((p) => ({ label: p, on: () => assign(c, p) })),
      assignee && { sep: true },
      assignee && { label: "Clear assignment", on: () => unassign(c) },
    ], cls));
    if (status === "snoozed") {
      bar.append(h("button", { type: "button", class: `btn ${cls}`, onclick: () => unsnooze(c) }, "Unsnooze"));
    } else {
      bar.append(menu("Snooze", [
        { hd: "Hide until" },
        ...WR.snoozeOptions().map((o) => ({ label: o.label, on: () => snooze(c, o) })),
      ], cls));
    }
    bar.append(h("button", { type: "button", class: `btn primary ${cls}`, onclick: () => markDone(c) }, "Mark done"));
    return bar;
  }

  function statusChips(c) {
    const status = store.status(c.key);
    const assignee = store.assignee(c.key);
    return [
      assignee ? h("span", { class: "chip assigned" }, `Assigned to ${assignee}`) : null,
      status === "snoozed" ? h("span", { class: "chip snoozed" }, `Snoozed until ${fmtTime(store.snoozeUntil(c.key))}`) : null,
      status === "done" ? h("span", { class: "chip donec" }, "Marked done") : null,
    ];
  }

  // ---------- shared pieces ----------
  function workRow(c, opt = {}) {
    return h("li", { class: `row${opt.rank ? "" : " norank"}` },
      opt.rank ? h("span", { class: `rank${opt.rank === 1 ? " r1" : ""}` }, String(opt.rank)) : null,
      h("div", {},
        h("a", { class: "rt", href: `#item-${c.key}` }, c.title),
        h("div", { class: "rm" }, `${refOf(c)} · ${c.owner}`, ...statusChips(c)),
        opt.reason ? h("div", { class: "reason" }, opt.reason) : null,
        h("div", { class: "srcs" }, sourcesOf(c).map((s) => srcBadge(s)))),
      h("div", { class: "side" }, levelPill(c.level),
        opt.quickDone ? h("button", { type: "button", class: "btn sm", onclick: () => markDone(c) }, "Mark done") : null));
  }

  const listOrEmpty = (nodes, text) =>
    h("ul", { class: "list" }, nodes.length ? nodes : [h("li", { class: "sub", style: "padding:6px 0" }, text)]);

  function itemLink(item, label) {
    return h("a", { href: `source.html?id=${encodeURIComponent(item.id)}`, target: "_blank", rel: "noopener" }, label);
  }

  // ---------- AI summary ----------
  function currentSummary() { return WR.savedSummary; }

  function summaryBullets(summary) {
    const live = (id) => { const c = clusterOf.get(id); return c && store.status(c.key) !== "done" && !(state.slackDown && itemById.get(id).source === "slack"); };
    const shown = summary.bullets.filter((b) => b.itemIds.some(live));
    if (!shown.length) return h("p", { class: "sub", style: "margin:0" }, "No updates to show.");
    return h("ul", { class: "bul" }, shown.map((b) => {
      const keys = [...new Set(b.itemIds.filter((id) => itemById.has(id)).map((id) => clusterOf.get(id).key))];
      return h("li", {}, b.text,
        h("span", { class: "lk" }, keys.map((k) => h("a", { href: `#item-${k}`, title: byKey.get(k).title }, k))));
    }));
  }

  // ---------- error state: a source goes offline ----------
  function outageBanner() {
    if (!state.slackDown) return null;
    const btn = h("button", { type: "button", class: "btn", onclick: () => {
      btn.disabled = true;
      btn.textContent = "Reconnecting…";
      setTimeout(() => { state.slackDown = false; render(); toast("Slack reconnected. Its messages are back in the ranking."); }, 800);
    } }, "Reconnect Slack");
    return h("div", { class: "banner", role: "alert" },
      h("div", {}, h("b", {}, "Slack is not connected"),
        h("span", {}, "The ranking below uses Jira, GitHub and email only. Messages in #app-release and #app-design are missing until you reconnect.")),
      btn);
  }

  function demoFooter() {
    return h("footer", {}, "Read-only: WorkRadar never changes anything in your tools. Assign, Snooze and Mark done are saved only in this browser. ",
      h("span", { class: "actions", style: "display:inline-flex;margin-left:6px" },
        h("button", { type: "button", class: "btn sm", onclick: () => { state.slackDown = !state.slackDown; render(); } },
          state.slackDown ? "Demo: restore Slack" : "Demo: simulate a Slack outage"),
        h("button", { type: "button", class: "btn sm", onclick: () => { store.reset(); state.slackDown = false; render(); toast("Demo reset."); } }, "Reset demo")));
  }

  // ---------- views ----------
  function rankedForTop(visible) {
    return visible.map((c) => ({ c, reason: c.reason }));
  }

  function dashboard() {
    const cl = liveClusters();
    const visible = cl.filter((c) => c.open && store.status(c.key) === "open");
    const top = rankedForTop(visible).slice(0, 5);
    const urgent = visible.filter((c) => c.attention.length);
    const blockers = visible.flatMap((c) => c.blockers.map((b) => ({ b, c })))
      .sort((x, y) => y.b.ageHours - x.b.ageHours);
    const summary = currentSummary();
    const now = new Date();
    const part = now.getHours() < 12 ? "morning" : now.getHours() < 18 ? "afternoon" : "evening";
    const snoozedCount = cl.filter((c) => c.open && store.status(c.key) === "snoozed").length;

    const head = h("div", { class: "page-head" },
      h("div", {}, h("h1", {}, `Good ${part}, ${manager}`),
        h("div", { class: "sub" }, `${now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} · Mobile app team, 8 engineers`)),
      h("div", { class: "sync", "aria-label": "Sources" },
        h("span", { class: "chip demo" }, "Demo data"),
        ["slack", "jira", "github", "email"].map((s) => {
          const off = s === "slack" && state.slackDown;
          return h("span", { class: "chip" }, h("span", { class: `dot${off ? " bad" : ""}` }), SOURCE_NAMES[s], off ? h("span", { style: "color:var(--crit)" }, "offline") : null);
        })));

    if (!visible.length) {
      return [outageBanner(), head, h("section", { class: "card brief" },
        h("div", { class: "badge-ai" }, icon("check", 24)),
        h("p", {}, h("b", {}, "Nothing needs you right now. "), "Everything open is done or snoozed."),
        h("div", { class: "kpis" })),
      h("div", { class: "empty" },
        h("h2", {}, "All clear for today"),
        h("p", {}, "WorkRadar will bring work back when a snooze ends or something new becomes urgent."),
        h("div", { class: "actions" },
          h("a", { class: "btn primary", href: "#feed" }, snoozedCount ? `Review ${snoozedCount} snoozed` : "Browse all work")))];
    }

    const brief = h("section", { class: "card brief", "aria-label": "AI summary" },
      h("div", { class: "badge-ai" }, icon("spark", 24)),
      h("div", {},
        h("p", {}, summary.headline),
        h("div", { class: "ai-label" },
          h("span", { class: "tag-ai" }, icon("spark", 13), "AI summary"),
          h("span", {}, `Written by Claude from ${WR.savedSummary.basedOn}. Saved copy.`,
            state.slackDown ? " Slack is offline, so its latest messages are not included." : ""))),
      h("div", { class: "kpis" },
        h("div", { class: "kpi" }, h("b", {}, String(top.length)), h("span", {}, "Top tasks")),
        h("div", { class: "kpi" }, h("b", {}, String(urgent.length)), h("span", {}, "Need attention")),
        h("div", { class: "kpi" }, h("b", {}, String(blockers.length)), h("span", {}, "Blocked"))));

    const left = h("div", { class: "col" },
      h("section", { class: "card", "aria-labelledby": "h-top" },
        h("div", { class: "card-h" }, h("h2", { id: "h-top" }, "Today’s top work"),
          h("a", { href: "#feed" }, `See all ${visible.length} items`)),
        listOrEmpty(top.map((t, n) => workRow(t.c, { rank: n + 1, reason: t.reason, quickDone: true })), "Nothing open.")),
      h("section", { class: "card", "aria-labelledby": "h-ev" },
        h("div", { class: "card-h" }, h("h2", { id: "h-ev" }, "What happened today"), h("span", { class: "count" }, "last 24 hours")),
        summaryBullets(summary)));

    const right = h("div", { class: "col" },
      h("section", { class: "card", "aria-labelledby": "h-att" },
        h("div", { class: "card-h" }, h("h2", { id: "h-att" }, "Needs immediate attention"), h("span", { class: "count" }, String(urgent.length))),
        urgent.length ? urgent.map((c) => {
          const crit = c.attention.some((a) => /impact|CI|due in|overdue/.test(a)) && c.level === "High";
          return h("div", { class: `att${crit ? " crit" : ""}` },
            h("a", { class: "rt", href: `#item-${c.key}` }, c.title),
            h("div", { class: "why" }, cap(c.attention.join(" · "))));
        }) : h("p", { class: "sub" }, "Nothing needs immediate attention.")),
      h("section", { class: "card", "aria-labelledby": "h-blk" },
        h("div", { class: "card-h" }, h("h2", { id: "h-blk" }, "Who is blocked"), h("span", { class: "count" }, String(blockers.length))),
        listOrEmpty(blockers.slice(0, 6).map(({ b, c }) => {
          const item = itemById.get(b.itemId);
          return h("li", { class: "blk" },
            h("span", { class: `age${b.ageHours >= 48 ? " old" : ""}` }, formatAge(b.ageHours)),
            h("div", {},
              h("div", { class: "rt" }, b.person, b.waitingOnManager ? h("span", { class: "chip", style: "margin-left:8px;color:var(--crit);border-color:#F0C4BE" }, "Waiting on you") : null),
              h("a", { class: "rm", href: `#item-${c.key}` }, item.title),
              h("div", { class: "rm" }, b.reason)));
        }), "No blockers detected.")));

    return [outageBanner(), head, brief, h("div", { class: "grid" }, left, right), demoFooter()];
  }

  function matchesFilters(c) {
    const people = (i) => [i.owner, i.from, i.waitingOn];
    return (!state.source || openItems(c).some((i) => i.source === state.source)) &&
      (!state.person || store.assignee(c.key) === state.person || openItems(c).some((i) => people(i).includes(state.person))) &&
      (!state.level || c.level === state.level);
  }

  function feed() {
    const cl = liveClusters();
    const all = cl.filter((c) => c.open && matchesFilters(c));
    const groups = {
      open: all.filter((c) => store.status(c.key) === "open"),
      snoozed: all.filter((c) => store.status(c.key) === "snoozed"),
      done: cl.filter((c) => c.open && store.status(c.key) === "done" && matchesFilters(c)),
    };
    const rows = groups[state.tab];
    const tab = (k, label) => h("button", { type: "button", "aria-pressed": String(state.tab === k),
      onclick: () => { state.tab = k; render(); } }, `${label} (${groups[k].length})`);
    const sel = (label, key, options) => {
      const s = h("select", { class: "sel", "aria-label": label, onchange: (e) => { state[key] = e.target.value; render(); } },
        h("option", { value: "" }, label), options.map(([v, l]) => h("option", { value: v }, l)));
      s.value = state[key];
      return s;
    };

    const emptyText = state.tab === "snoozed" ? "Nothing is snoozed." : state.tab === "done" ? "Nothing marked done yet." : "No items match these filters.";
    return [
      outageBanner(),
      h("div", { class: "page-head" }, h("div", {},
        h("h1", {}, "Priority feed"),
        h("div", { class: "sub" }, "Open work ranked by transparent rules. Each row says why."))),
      h("div", { class: "tabs", role: "group", "aria-label": "Status" }, tab("open", "Open"), tab("snoozed", "Snoozed"), tab("done", "Done")),
      h("div", { class: "filters", role: "group", "aria-label": "Filters" },
        sel("All sources", "source", Object.entries(SOURCE_NAMES)),
        sel("Everyone", "person", [manager, ...team].map((p) => [p, p])),
        sel("Any priority", "level", ["High", "Medium", "Low"].map((l) => [l, l])),
        (state.source || state.person || state.level)
          ? h("button", { type: "button", class: "btn sm", onclick: () => { state.source = state.person = state.level = ""; render(); } }, "Clear filters") : null),
      rows.length
        ? h("div", { class: "card list-card" }, rows.map((c, n) =>
            h("div", { class: "feed-item" },
              h("span", { class: `rank${n === 0 && state.tab === "open" ? " r1" : ""}` }, String(n + 1)),
              h("div", {},
                h("a", { class: "rt", href: `#item-${c.key}` }, c.title),
                h("div", { class: "rm" }, `${refOf(c)} · ${c.owner}`, ...statusChips(c)),
                h("div", { class: "aiwhy" }, icon("spark", 16), h("span", {}, c.reason)),
                h("div", { class: "srcs" }, sourcesOf(c).map((s) => srcBadge(s))),
                actionBar(c, true)),
              h("div", { class: "side" }, levelPill(c.level), h("span", { class: "score" }, h("b", {}, String(c.score)), " pts")))))
        : h("div", { class: "empty" }, h("h2", {}, emptyText),
            h("p", {}, state.tab === "open" ? "Try another source, person or priority." : "Items you snooze or finish appear here.")),
    ];
  }

  function itemFacts(i) {
    const f = [];
    f.push(i.status);
    if (i.from && i.from !== i.owner) f.push(`from ${i.from}`); else f.push(i.owner);
    if (i.waitingOn) f.push(`waiting on ${i.waitingOn}`);
    if (i.dueInHours != null && !i.closed) f.push(i.dueInHours < 0 ? `overdue ${formatAge(-i.dueInHours)}` : `due in ${formatAge(i.dueInHours)}`);
    if (i.reviewRequestedHours) f.push(`review requested ${formatAge(i.reviewRequestedHours)} ago`);
    if (i.ciFailingHours != null) f.push(`CI failing for ${formatAge(i.ciFailingHours)}`);
    if (i.blockedHours) f.push(`blocked ${formatAge(i.blockedHours)}`);
    if (i.blockedReason) f.push(i.blockedReason);
    f.push(`updated ${formatAge(i.updatedHours)} ago`);
    return f;
  }

  function detail(key) {
    const c = byKey.get(key);
    if (!c) {
      return h("div", { class: "empty" }, h("h2", {}, "This item is not available"),
        h("p", {}, "It may have been moved or deleted in the source tool."),
        h("a", { class: "btn primary", href: "#feed" }, "Back to priority feed"));
    }
    const closed = !c.open;
    return [
      h("div", { class: "crumbs" }, h("a", { href: "#feed" }, icon("back", 14), " Priority feed")),
      h("div", { class: "detail" },
        h("div", { class: "col" },
          h("section", { class: "card" },
            h("div", { class: "srcs", style: "margin:0 0 10px" }, sourcesOf(c).map((s) => srcBadge(s, true))),
            h("div", { class: "sub" }, refOf(c)),
            h("div", { class: "d-title" }, h("h1", {}, c.title)),
            h("div", { class: "meta" }, closed ? h("span", { class: "chip donec" }, "Finished in source") : levelPill(c.level),
              h("span", { class: "chip" }, `Owner: ${c.owner}`), ...statusChips(c))),
          h("section", { class: "card" },
            h("div", { class: "card-h" }, h("h2", {}, "Linked work"), h("span", { class: "count" }, String(c.items.length))),
            c.items.map((i) => h("div", { class: "linked" },
              srcBadge(i.source, true),
              h("div", {}, h("div", { class: "rt" }, i.title),
                h("div", { class: "facts" }, itemFacts(i).map((t) => h("span", {}, t)))),
              h("a", { class: "btn sm", href: `source.html?id=${encodeURIComponent(i.id)}`, target: "_blank", rel: "noopener" },
                icon("ext", 14), `Open in ${SOURCE_NAMES[i.source]}`))))),
        h("div", { class: "col" },
          h("section", { class: "card act-card" },
            h("div", { class: "card-h" }, h("h2", {}, "Actions")),
            closed ? h("p", { class: "sub", style: "margin:0" }, "This work is finished in the source tool.") : actionBar(c, false),
            h("p", { class: "note" }, "Saved in this browser only. Nothing changes in Jira, GitHub, Slack or email.")),
          h("section", { class: "card ai-card", "aria-labelledby": "h-ai" },
            h("div", { class: "card-h" }, h("h2", { id: "h-ai" }, icon("spark", 20), "Why it ranks here")),
            h("div", { class: "big-score" }, h("b", {}, String(c.score)), h("span", {}, "points")),
            h("p", { style: "margin:0" }, closed ? "Finished work is not ranked." : c.reason),
            c.signals.length ? h("ul", { class: "sig" }, c.signals.map((s) =>
              h("li", {}, h("span", { style: "color:var(--accent)" }, icon("check", 18)), h("span", {}, cap(s.text)),
                h("span", { class: "w" }, `+${s.points}`)))) : null,
            h("div", { class: "next" }, h("h3", {}, "Suggested next step"), h("div", {}, engine.nextStep(c))),
            h("p", { class: "note" }, "Rule-based score; the rules are listed in the README.")))),
    ];
  }

  // ---------- search ----------
  function highlight(text, query) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [text];
    const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "ig");
    return text.split(re).map((part, n) => (n % 2 ? h("mark", {}, part) : part));
  }

  function searchResults(query) {
    const q = query.trim();
    if (!q) {
      return h("div", { class: "empty" }, h("h2", {}, "Search everything in one place"),
        h("p", {}, "Find a ticket, PR, thread or email by title, person, ticket number or status."));
    }
    const res = engine.search(items, q);
    if (!res.length) {
      return h("div", { class: "empty" }, h("h2", {}, `No results for “${q}”`),
        h("p", {}, "Check the spelling, or try a ticket number, a person’s name or a shorter keyword. Slack, Jira, GitHub and email were all searched."),
        h("button", { type: "button", class: "btn", onclick: () => setQuery("download") }, "Try “download”"));
    }
    const groups = ["jira", "github", "slack", "email"].map((s) => [s, res.filter((i) => i.source === s)]).filter((g) => g[1].length);
    return h("div", {},
      h("p", { class: "sub", style: "margin:0 0 14px" }, `${res.length} result${res.length > 1 ? "s" : ""} for “${q}”`),
      groups.map(([s, arr]) => h("section", { class: "grp" },
        h("h2", {}, srcBadge(s, true), SOURCE_NAMES[s], h("span", { class: "count" }, String(arr.length))),
        h("div", { class: "card list-card" }, arr.map((i) => {
          const c = clusterOf.get(i.id);
          return h("div", { class: "feed-item", style: "grid-template-columns:minmax(0,1fr) auto" },
            h("div", {},
              h("a", { class: "rt", href: `#item-${c.key}` }, highlight(i.title, q)),
              h("div", { class: "rm" }, highlight(`${i.ref || "No ticket"} · ${i.from || i.owner} · ${i.status}`, q), ...statusChips(c))),
            c.open ? levelPill(c.level) : h("span", { class: "chip donec" }, "Finished"));
        })))));
  }

  let setQuery = () => {};
  function searchView() {
    const holder = h("div", {});
    const input = h("input", { id: "sq", type: "search", value: state.q, placeholder: "Try: download, Ravi, APP-482", autocomplete: "off" });
    const draw = () => holder.replaceChildren(searchResults(state.q));
    input.addEventListener("input", () => { state.q = input.value; draw(); });
    setQuery = (q) => { state.q = q; input.value = q; draw(); input.focus(); };
    draw();
    return [
      h("div", { class: "page-head" }, h("div", {}, h("h1", {}, "Search"), h("div", { class: "sub" }, "Across Slack, Jira, GitHub and email"))),
      h("form", { class: "sbox", role: "search", onsubmit: (e) => e.preventDefault() },
        h("label", { for: "sq", class: "sr" }, "Search all work"), icon("search", 22), input),
      h("div", { class: "recent" }, "Recent:", ["download", "release", "Ravi", "blocked"].map((r) =>
        h("button", { type: "button", onclick: () => setQuery(r) }, r))),
      holder,
    ];
  }

  // ---------- router ----------
  function render(keepScroll = true) {
    const y = window.scrollY;
    const hash = (location.hash || "#dashboard").slice(1);
    let nodes, nav = "dashboard";
    if (hash === "feed") { nodes = feed(); nav = "feed"; }
    else if (hash === "search") { nodes = searchView(); nav = "search"; }
    else if (hash.startsWith("item-")) { nodes = detail(decodeURIComponent(hash.slice(5))); nav = "feed"; }
    else nodes = dashboard();
    $("#app").replaceChildren(...[].concat(nodes).filter(Boolean));
    document.querySelectorAll("nav a").forEach((a) => {
      if (a.dataset.nav === nav) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    window.scrollTo(0, keepScroll ? y : 0);
  }

  window.addEventListener("hashchange", () => { render(false); $("#toast-host").replaceChildren(); });
  document.addEventListener("click", (e) => {
    document.querySelectorAll("details.menu[open]").forEach((d) => { if (!d.contains(e.target)) d.removeAttribute("open"); });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.querySelectorAll("details.menu[open]").forEach((d) => d.removeAttribute("open"));
  });
  $("#tsearch-icon").replaceWith(Object.assign(icon("search", 18)));
  $("#tform").addEventListener("submit", (e) => {
    e.preventDefault();
    state.q = $("#tq").value;
    $("#tq").value = "";
    if (location.hash === "#search") render(false); else location.hash = "#search";
  });
  render(false);
})();

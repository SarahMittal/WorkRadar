/* Rules engine: blocker detection, cross-source grouping, ranking, score
   explanations, next steps, search and summary.
   No DOM access here, so it can be tested on its own (see tests.html). */
(function () {
  const WR = (window.WR = window.WR || {});

  const WAIT_THRESHOLD_HOURS = 24; // PRD section 8
  const PRIORITY_POINTS = { P0: 40, P1: 28, P2: 14, P3: 5 };
  const SOURCE_NAMES = { jira: "Jira", github: "GitHub", slack: "Slack", email: "Email" };

  function formatAge(hours) {
    if (hours < 1) return "under 1h";
    if (hours < 48) return `${Math.round(hours)}h`;
    return `${Math.floor(hours / 24)}d`;
  }

  /** Returns a blocker description for an item, or null. */
  function detectBlocker(item, manager = WR.manager) {
    if (item.closed) return null;
    const make = (person, reason, ageHours) => ({
      itemId: item.id,
      person,
      reason,
      ageHours,
      waitingOn: item.waitingOn || null,
      waitingOnManager: item.waitingOn === manager,
    });

    if (item.source === "jira" && (item.status === "Blocked" || item.flagged)) {
      const label = item.status === "Blocked" ? "Jira status is Blocked" : "Flagged in Jira";
      return make(item.owner, `${label}: ${item.blockedReason || "no reason given"}`, item.blockedHours || 0);
    }

    if (item.source === "github") {
      if (item.ciFailingHours != null) {
        return make(item.owner, "CI is failing", item.ciFailingHours);
      }
      if (item.reviewRequestedHours > WAIT_THRESHOLD_HOURS) {
        const who = item.waitingOn ? ` from ${item.waitingOn}` : "";
        return make(item.owner, `PR waiting on review${who}`, item.reviewRequestedHours);
      }
    }

    if ((item.source === "slack" || item.source === "email") &&
        item.unanswered && item.sentHours > WAIT_THRESHOLD_HOURS) {
      const kind = item.source === "slack" ? "Slack mention" : "Email";
      const who = item.waitingOn ? ` by ${item.waitingOn}` : "";
      return make(item.from, `${kind} not answered${who}`, item.sentHours);
    }

    return null;
  }

  function dueText(hours) {
    return hours < 0 ? `overdue by ${formatAge(-hours)}` : `due in ${formatAge(hours)}`;
  }

  /** Groups items that share a work key, then scores each group. */
  function buildClusters(items, manager = WR.manager) {
    const groups = new Map();
    for (const item of items) {
      const key = item.ref || item.id;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return [...groups.entries()]
      .map(([key, group]) => scoreCluster(key, group, manager))
      .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  }

  function scoreCluster(key, group, manager) {
    const open = group.filter((i) => !i.closed);
    const blockers = open.map((i) => detectBlocker(i, manager)).filter(Boolean);

    const priority = open.map((i) => i.priority).filter(Boolean).sort()[0] || null;
    const impact = open.some((i) => i.impact === "production") ? "production"
      : open.some((i) => i.impact === "customer") ? "customer" : null;
    const dues = open.map((i) => i.dueInHours).filter((h) => h != null);
    const due = dues.length ? Math.min(...dues) : null;
    const blockedAge = blockers.length ? Math.max(...blockers.map((b) => b.ageHours)) : null;
    const managerWait = blockers.filter((b) => b.waitingOnManager);
    const ciFailing = open.some((i) => i.ciFailingHours != null);

    let score = 0;
    const signals = []; // every point added, with its reason, so a score can be explained
    const urgent = [];
    const add = (points, text) => { score += points; signals.push({ text, points: Math.round(points) }); };

    if (open.length) {
      if (priority) add(PRIORITY_POINTS[priority], `${priority} priority`);

      if (impact) {
        const text = `${impact} impact`;
        add(impact === "production" ? 30 : 18, text);
        urgent.push(text);
      }
      if (due != null) {
        const pts = due < 0 ? 30 : due <= 24 ? 22 : due <= 72 ? 10 : 0;
        if (due <= 72) add(pts, dueText(due));
        if (due <= 24) urgent.push(dueText(due));
      }
      if (blockedAge != null) {
        add(18 + Math.min((blockedAge / 24) * 6, 24), `blocked ${formatAge(blockedAge)}`);
        if (blockedAge >= 48) urgent.push(`blocked for ${formatAge(blockedAge)}`);
      }
      if (managerWait.length) {
        const text = `waiting on you for ${formatAge(Math.max(...managerWait.map((b) => b.ageHours)))}`;
        add(20, text);
        urgent.push(text);
      }
      if (ciFailing) {
        add(8, "CI failing");
        if (priority === "P0" || priority === "P1") urgent.push("CI failing on high-priority work");
      }
      const sources = new Set(open.map((i) => i.source));
      if (sources.size > 1) {
        add((sources.size - 1) * 5, `signals in ${[...sources].map((s) => SOURCE_NAMES[s]).join(", ")}`);
      }
    }

    // The headline item: the ticket if there is one, otherwise the first item.
    const primary = open.find((i) => i.source === "jira") || open[0] || group[0];
    const reason = signals.map((s) => s.text).join(" · ") || "open item with no urgent signal";

    return {
      key,
      items: group,
      primary,
      title: primary.title,
      owner: primary.owner,
      open: open.length > 0,
      score: Math.round(score),
      level: score >= 70 ? "High" : score >= 35 ? "Medium" : "Low",
      reason: reason.charAt(0).toUpperCase() + reason.slice(1),
      signals,
      attention: urgent,
      blockers,
    };
  }

  /** One plain-language suggestion per group. Rule-based, so it is always checkable. */
  function nextStep(cluster) {
    if (!cluster.open) return "Nothing to do: this work is finished.";
    const you = cluster.blockers.find((b) => b.waitingOnManager);
    if (you) return `Reply to ${you.person}: they have waited ${formatAge(you.ageHours)} for you.`;
    const review = cluster.blockers.find((b) => b.reason.startsWith("PR waiting on review"));
    if (review) return `Ask someone to review ${review.person}'s PR today. It has waited ${formatAge(review.ageHours)}.`;
    const ci = cluster.blockers.find((b) => b.reason === "CI is failing");
    if (ci) return `Assign someone to fix the failing CI. ${ci.person} is currently affected.`;
    const jira = cluster.blockers.find((b) => b.reason.startsWith("Jira status") || b.reason.startsWith("Flagged"));
    if (jira) return `Unblock ${jira.person}: ${jira.reason.split(": ")[1] || "check why it is stuck"}.`;
    const other = cluster.blockers[0];
    if (other) return `Follow up with ${other.waitingOn || "the owner"}: ${other.person} is waiting.`;
    if (cluster.attention.length) return `Check in with ${cluster.owner} and confirm an ETA.`;
    return "No action needed yet. WorkRadar will raise it if something changes.";
  }

  /** Case-insensitive search over the fields a manager would remember. */
  function search(items, query) {
    const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    return items.filter((i) => {
      const hay = [i.title, i.ref, i.owner, i.from, i.waitingOn, i.status, i.blockedReason, SOURCE_NAMES[i.source]]
        .filter(Boolean).join(" ").toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  /** Plain-language recap of the last 24 hours. Each line cites its item. */
  function summarize(items) {
    const recent = items
      .filter((i) => i.updatedHours <= 24 && i.event)
      .sort((a, b) => a.updatedHours - b.updatedHours);
    const closed = recent.filter((i) => i.closed).length;
    const blockers = items.map((i) => detectBlocker(i)).filter(Boolean);
    const headline = recent.length
      ? `${recent.length} notable updates in the last 24 hours, ${closed} of them finished work. ` +
        `${blockers.length} blocker signals are open.`
      : "No notable updates in the last 24 hours for this view.";
    return {
      headline,
      bullets: recent.map((i) => ({ text: `${i.event} (${formatAge(i.updatedHours)} ago).`, itemIds: [i.id] })),
    };
  }

  WR.engine = { detectBlocker, buildClusters, summarize, nextStep, search, formatAge, SOURCE_NAMES };
})();

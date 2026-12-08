/* Mock feeds for Slack, Jira, GitHub and Email: a consumer music-app team.
   All times are "hours ago" (or "hours from now" for due dates), so the demo
   always looks current. Every person other than the manager is fictional.
   To connect a real source, produce objects with this same shape. */
(function () {
  const WR = (window.WR = window.WR || {});

  WR.manager = "Sarah";
  WR.team = ["Karan", "Neha", "Ravi", "Meera", "Dev", "Tara", "Ana", "Jonas"];
  WR.projects = { APP: "Mobile app", REL: "Release v8.4" };

  WR.items = [
    // ---- Download incident (APP-482), visible in all four tools ----
    { id: "j1", source: "jira", ref: "APP-482", title: "Offline downloads fail on Android 14 after v8.3",
      owner: "Karan", status: "In Progress", priority: "P0", impact: "production",
      updatedHours: 2, dueInHours: 6, event: "Karan reproduced APP-482 and started on a fix" },
    { id: "g1", source: "github", ref: "APP-482", title: "PR #1291: Fix download retry on Android 14",
      owner: "Neha", waitingOn: "Karan", status: "Review requested", priority: "P0",
      reviewRequestedHours: 31, updatedHours: 31 },
    { id: "s1", source: "slack", ref: "APP-482", title: "#app-release: failed downloads are still climbing, about 4,100 users so far",
      from: "Tara", owner: "Tara", status: "Active thread", updatedHours: 1,
      event: "Tara reported about 4,100 users affected by failed downloads" },
    { id: "e1", source: "email", ref: "APP-482", title: "Support: 41 tickets about failed downloads",
      from: "Customer Support", owner: "Karan", status: "Unread", impact: "customer", updatedHours: 4,
      event: "Support reported 41 tickets about failed downloads" },
    { id: "s2", source: "slack", ref: "APP-482", title: "#app-design: which error message should users see, A or B?",
      from: "Tara", owner: "Tara", waitingOn: "Sarah", status: "No reply", unanswered: true,
      sentHours: 5, updatedHours: 5 },

    // ---- Release v8.4 ----
    { id: "e3", source: "email", ref: "REL-84", title: "Go / no-go for app release v8.4",
      from: "Nitesh", owner: "Sarah", waitingOn: "Sarah", status: "No reply", priority: "P1",
      unanswered: true, sentHours: 26, dueInHours: 5, updatedHours: 26 },
    { id: "j3", source: "jira", ref: "REL-84", title: "Release v8.4: store submission",
      owner: "Ana", status: "In Review", priority: "P1", dueInHours: 30, updatedHours: 9,
      event: "Ana moved the v8.4 release candidate to In Review" },
    { id: "e4", source: "email", ref: "REL-84", title: "Confirm the store submission window for Thursday",
      from: "Release Ops", owner: "Sarah", waitingOn: "Sarah", status: "No reply", priority: "P2",
      unanswered: true, sentHours: 19, dueInHours: 30, updatedHours: 19 },
    { id: "s3", source: "slack", ref: "REL-84", title: "#app-release: test build won't install on QA devices, can anyone help?",
      from: "Meera", owner: "Meera", waitingOn: "Dev", status: "No reply",
      unanswered: true, sentHours: 27, updatedHours: 27 },

    // ---- Listening-history migration ----
    { id: "j2", source: "jira", ref: "APP-455", title: "Move listening history to the new data model",
      owner: "Ravi", status: "Blocked", priority: "P1", blockedHours: 72, updatedHours: 72,
      blockedReason: "Waiting on the data team's approval", dueInHours: 70 },
    { id: "e2", source: "email", ref: "APP-455", title: "Re: Approval for the listening-history migration",
      from: "Ravi", owner: "Ravi", waitingOn: "Data team", status: "No reply",
      unanswered: true, sentHours: 52, updatedHours: 52 },

    // ---- CI on main ----
    { id: "g4", source: "github", ref: "APP-493", title: "CI failing on main: player UI tests",
      owner: "Dev", status: "Open", priority: "P1", ciFailingHours: 1, updatedHours: 1,
      event: "CI on main started failing: player UI tests time out" },
    { id: "g5", source: "github", ref: "APP-493", title: "PR #1284: Upgrade analytics SDK",
      owner: "Dev", status: "Merged", closed: true, updatedHours: 2,
      event: "PR #1284 (analytics SDK upgrade) was merged" },

    // ---- Other open work ----
    { id: "j4", source: "jira", ref: "APP-471", title: "Playlist screen crashes on iOS 19",
      owner: "Jonas", status: "To Do", priority: "P1", impact: "customer", updatedHours: 11,
      event: "A customer-impacting iOS crash (APP-471) was filed" },
    { id: "j5", source: "jira", ref: "APP-490", title: "Sprint scope: 3 tickets added mid-sprint",
      owner: "Tara", status: "Changed", priority: "P2", dueInHours: 80, updatedHours: 6,
      event: "Tara added 3 tickets to Sprint 48 after planning" },
    { id: "j6", source: "jira", ref: "APP-488", title: "Add download-failure metrics to the app health dashboard",
      owner: "Neha", status: "To Do", priority: "P3", updatedHours: 40 },
    { id: "s4", source: "slack", title: "#app-design: dark-mode tokens for the player are ready",
      from: "Tara", owner: "Tara", status: "FYI", updatedHours: 7,
      event: "Tara shared that the dark-mode player tokens are ready" },
    { id: "e5", source: "email", title: "Dev asks to move your 1:1 to Thursday",
      from: "Dev", owner: "Sarah", status: "Unread", priority: "P3", updatedHours: 15,
      event: "Dev asked to move the weekly 1:1 to Thursday" },

    // ---- Finished work ----
    { id: "g6", source: "github", ref: "APP-480", title: "PR #1280: Offline mode UI polish",
      owner: "Ana", status: "Merged", closed: true, updatedHours: 14,
      event: "PR #1280 (offline mode UI polish) was merged" },
    { id: "j7", source: "jira", ref: "APP-480", title: "Offline mode UI polish",
      owner: "Ana", status: "Done", closed: true, updatedHours: 13,
      event: "APP-480 (offline mode UI polish) was closed" },
    { id: "j8", source: "jira", ref: "APP-470", title: "Localise welcome screens",
      owner: "Tara", status: "Done", closed: true, updatedHours: 40 },
  ];
})();

/* AI-written summary of the demo data, saved so the app shows a real AI summary
   without needing an API key. It was written by Claude from the items in
   js/data.js. Every line cites the items it came from, and tests.html checks
   that those items exist. If data.js changes, regenerate it with the live button. */
(function () {
  const WR = (window.WR = window.WR || {});
  WR.savedSummary = {
    writtenBy: "Claude",
    basedOn: "the demo data in js/data.js",
    headline:
      "Failed offline downloads on Android 14 are the day's first job: the fix has waited 31 hours for review and about 4,100 users are affected. " +
      "You also owe Nitesh a go / no-go on release v8.4, CI on main has just turned red, and Ravi has been blocked for three days.",
    bullets: [
      { text: "Karan reproduced the download bug (APP-482) and is working on a fix.", itemIds: ["j1"] },
      { text: "Tara reported about 4,100 users affected, and Support has 41 tickets about failed downloads.", itemIds: ["s1", "e1"] },
      { text: "CI on main started failing shortly after the analytics SDK upgrade was merged.", itemIds: ["g4", "g5"] },
      { text: "Ana moved the v8.4 release candidate to In Review; Nitesh is waiting on your go / no-go.", itemIds: ["j3", "e3"] },
      { text: "A customer-impacting iOS playlist crash (APP-471) was filed, and Tara added 3 tickets to Sprint 48.", itemIds: ["j4", "j5"] },
    ],
  };
})();

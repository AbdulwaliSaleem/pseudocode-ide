/*
 * PseudoIDE PWA (installable app) support. Mobile only, on purpose.
 * See docs/PWA.md for how it works and how to change it.
 *
 *  - The manifest link and the service worker are only added on phones and tablets
 *    (touch screen or a narrow window), so desktop visitors never get an install prompt.
 *    The decision is made by the tiny inline script in <head> (window.PSEUDO_PWA.mobile).
 *  - Android / Chrome: the browser's install prompt is kept and shown from
 *    File → Install app, and once as a small banner (dismissible, remembered).
 *  - iPhone / iPad Safari has no install prompt, so the same button shows the
 *    "Share → Add to Home Screen" steps instead.
 * Nothing here touches the IDE itself (js/app.js); it only adds its own UI.
 */
(function () {
  "use strict";
  var info = window.PSEUDO_PWA || { mobile: false };
  var standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  if (standalone) document.documentElement.classList.add("pwa-standalone");
  if (!info.mobile) return;

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () { /* offline support is optional */ });
    });
  }
  initTour();
  if (standalone) return; // already installed: nothing to offer

  var ua = navigator.userAgent || "";
  var isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var deferred = null;
  var DISMISS_KEY = "pide.pwaBannerDismissed";

  function menuItem() { return document.querySelector('[data-action="install"]'); }
  function showMenuItem() { var b = menuItem(); if (b) b.hidden = false; }

  function install() {
    if (deferred) {
      deferred.prompt();
      deferred.userChoice.finally(function () { deferred = null; hideBanner(); });
    } else if (isIOS) {
      showIOSHelp();
    }
  }

  function showIOSHelp() {
    var wrap = document.createElement("div");
    wrap.className = "pwa-sheet";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", "Install PseudoIDE");
    wrap.innerHTML =
      '<div class="pwa-sheet-card">' +
      '<img src="assets/brand/icon-192.png" width="48" height="48" alt="">' +
      "<h3>Install PseudoIDE</h3>" +
      "<ol><li>Tap the <b>Share</b> button in Safari's toolbar.</li>" +
      "<li>Choose <b>Add to Home Screen</b>.</li>" +
      "<li>Tap <b>Add</b>. PseudoIDE opens full screen from your home screen.</li></ol>" +
      '<button class="btn accent" type="button">Got it</button></div>';
    wrap.addEventListener("click", function (e) { if (e.target === wrap || e.target.tagName === "BUTTON") wrap.remove(); });
    document.body.appendChild(wrap);
  }

  var banner = null;
  function hideBanner() { if (banner) { banner.remove(); banner = null; } }
  function maybeShowBanner() {
    try { if (localStorage.getItem(DISMISS_KEY)) return; } catch (e) { return; }
    if (banner) return;
    banner = document.createElement("div");
    banner.className = "pwa-banner";
    banner.innerHTML =
      '<img src="assets/brand/icon-192.png" width="28" height="28" alt="">' +
      "<span>Install PseudoIDE on your phone</span>" +
      '<button class="btn accent sm" type="button" data-pwa="install">Install</button>' +
      '<button class="btn ghost icon sm" type="button" data-pwa="close" aria-label="Not now">✕</button>';
    banner.addEventListener("click", function (e) {
      var what = e.target.closest("[data-pwa]");
      if (!what) return;
      try { localStorage.setItem(DISMISS_KEY, "1"); } catch (err) { /* ignore */ }
      if (what.dataset.pwa === "install") install();
      hideBanner();
    });
    document.body.appendChild(banner);
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    showMenuItem();
    setTimeout(maybeShowBanner, 4000);
  });
  window.addEventListener("appinstalled", function () {
    deferred = null;
    hideBanner();
    var b = menuItem(); if (b) b.hidden = true;
  });

  document.addEventListener("DOMContentLoaded", function () {
    var b = menuItem();
    if (b) b.addEventListener("click", install);
    if (isIOS) { showMenuItem(); setTimeout(maybeShowBanner, 4000); }
  });
  if (document.readyState !== "loading") {
    var b0 = menuItem();
    if (b0) b0.addEventListener("click", install);
    if (isIOS) { showMenuItem(); setTimeout(maybeShowBanner, 4000); }
  }
  // ----- welcome tour (phones only, first visit). Same pages as the store app's
  // mobile/src/components/WelcomeTour.tsx, reworded for the website. Remembered in pide.onboarded.
  // It waits until the login page is closed (body.gated), so it never covers sign-in.
  function initTour() {
    var KEY = "pide.onboarded";
    try { if (localStorage.getItem(KEY) || /[?&]notour\b/.test(location.search)) return; } catch (e) { return; }
    var PAGES = [
      { art: '<img src="assets/brand/icon-192.png" width="84" height="84" alt="">', title: "Welcome to PseudoIDE",
        body: "Write, run and fix Cambridge O Level (2210) and IGCSE (0478) pseudocode on your phone. It works offline too." },
      { art: '<pre class="tour-code"><b>FOR</b> I ← 1 <b>TO</b> 5\n    <b>OUTPUT</b> I * I\n<b>NEXT</b> I</pre>', title: "Double-tap to type",
        body: "Your code is locked so it doesn't scroll by accident. Double-tap it to open the keyboard. Typing <- turns into ← by itself." },
      { art: '<span class="tour-run">▶ Run</span><pre class="tour-code">1\n4\n9\n16\n25</pre>', title: "Run it",
        body: "Press Run at the top to see the output. Put INPUT values in Input &amp; tests, one per line, or type them while the program runs." },
      { art: '<pre class="tour-code tour-err">Line 2: Expected THEN after the IF condition</pre>', title: "Fix mistakes fast",
        body: "Errors tell you the line and what went wrong, in plain English. Examples and the syntax guide are one tap away, and the buddy helps when you're stuck." },
      { art: '<div class="tour-feats"><span>＋ New tab</span><span>📝 notes.md</span><span>🗂️ Close several tabs</span></div>', title: "Programs and notes",
        body: "Each program is a tab. Press + for a new one, and name it .md for a Markdown note. File → Close several tabs… deletes many at once." },
      { art: '<div class="tour-feats"><span>🔀 Flowchart</span><span>🐞 Debugger and trace table</span><span>✅ Tests</span><span>💡 Practice questions</span></div>', title: "See how it works",
        body: "Draw your program as a flowchart, step through it with the debugger and its trace table, and check it with tests. The buddy writes practice questions and marks your answers." },
      { art: '<div class="tour-feats"><span>👤 Edit profile</span><span>🏫 Classes</span><span>📝 Mark an exam</span></div>', title: "Your account",
        body: "Sign in with the person button to join your class, earn badges and edit your profile. Teachers can set tasks and have the buddy mark a whole exam." }
    ];
    var i = 0, wrap = null;
    function done() {
      try { localStorage.setItem(KEY, "1"); localStorage.setItem("pide.whatsNew", JSON.stringify("2026-12")); } catch (e) { /* ignore */ }
      if (wrap) { wrap.remove(); wrap = null; }
    }
    function render() {
      var p = PAGES[i], last = i === PAGES.length - 1, dots = "";
      for (var d = 0; d < PAGES.length; d++) dots += '<i class="' + (d === i ? "on" : "") + '"></i>';
      wrap.querySelector(".tour-card").innerHTML =
        '<button type="button" class="tour-skip" data-tour="skip">Skip</button>' +
        '<div class="tour-art">' + p.art + "</div>" +
        '<h2 id="tourTitle">' + p.title + "</h2><p>" + p.body + "</p>" +
        '<div class="tour-dots" aria-label="Page ' + (i + 1) + " of " + PAGES.length + '">' + dots + "</div>" +
        '<button type="button" class="btn accent tour-next" data-tour="next">' + (last ? "Start coding" : "Next") + "</button>";
      var next = wrap.querySelector(".tour-next"); if (next) next.focus();
    }
    function show() {
      if (wrap || !document.body) return;
      wrap = document.createElement("div");
      wrap.className = "tour";
      wrap.setAttribute("role", "dialog");
      wrap.setAttribute("aria-modal", "true");
      wrap.setAttribute("aria-labelledby", "tourTitle");
      wrap.innerHTML = '<div class="tour-card"></div>';
      wrap.addEventListener("click", function (e) {
        var b = e.target.closest("[data-tour]"); if (!b) return;
        if (b.dataset.tour === "skip" || i === PAGES.length - 1) done(); else { i++; render(); }
      });
      document.body.appendChild(wrap);
      render();
    }
    function whenReady() {
      var body = document.body;
      if (!body.classList.contains("gated")) { setTimeout(function () { if (!body.classList.contains("gated")) show(); else whenReady(); }, 600); return; }
      var mo = new MutationObserver(function () { if (!body.classList.contains("gated")) { mo.disconnect(); whenReady(); } });
      mo.observe(body, { attributes: true, attributeFilter: ["class"] });
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", whenReady); else whenReady();
  }
})();

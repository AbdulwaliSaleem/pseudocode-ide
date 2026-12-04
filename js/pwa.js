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
})();

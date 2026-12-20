// InternSignal source tracking. Cookie-free and anonymous: no visitor id, no IP, no email is stored.
// Every link we share carries ?src=<channel>-<date>-<what> (e.g. ?src=li-20261221-tip). This script
// remembers that tag for the visit and logs page views, signups, checkout clicks and purchases with it,
// so the Monday review can tell which post, answer or email brought each signup or sale.
// Rows land in Supabase public.site_events (edge function `hit`).
(function () {
  var API = "https://zlndifxflsisksppjnso.supabase.co/functions/v1/hit";
  var q = new URLSearchParams(location.search);
  var clean = function (v) { v = String(v || "").trim().toLowerCase().slice(0, 80); return /^[a-z0-9][a-z0-9._-]*$/.test(v) ? v : ""; };
  var store = function (s, k, v) { try { if (v === undefined) return s.getItem(k) || ""; s.setItem(k, v); } catch (e) { return ""; } };
  var fromUrl = clean(q.get("src") || q.get("utm_source"));
  if (fromUrl) {
    store(sessionStorage, "is_src", fromUrl);
    if (!store(localStorage, "is_first_src")) store(localStorage, "is_first_src", fromUrl);
    store(localStorage, "is_last_src", fromUrl);
  }
  // Visitors who land on a search page (/internships/...) with no tag get "seo-<page>".
  if (!fromUrl && !store(sessionStorage, "is_src") && location.pathname.indexOf("/internships/") === 0) {
    var seo = clean("seo-" + (location.pathname.replace(/^\/internships\/(field\/)?/, "").replace(/\/.*$/, "") || "all"));
    if (seo) {
      store(sessionStorage, "is_src", seo);
      if (!store(localStorage, "is_first_src")) store(localStorage, "is_first_src", seo);
    }
  }
  var src = function () { return store(sessionStorage, "is_src") || store(localStorage, "is_last_src"); };
  var first = function () { return store(localStorage, "is_first_src"); };
  var refHost = "";
  try { refHost = document.referrer ? new URL(document.referrer).hostname : ""; } catch (e) {}

  function send(kind, extra) {
    var body = JSON.stringify({ k: kind, p: location.pathname, s: src(), f: first(), r: refHost, x: extra || "" });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(API, new Blob([body], { type: "text/plain" }))) return;
    } catch (e) {}
    try { fetch(API, { method: "POST", body: body, keepalive: true, headers: { "Content-Type": "text/plain" } }); } catch (e) {}
  }
  window.isTrack = send;

  // Pages can set <body data-track="purchase" data-product="..."> etc. Default: a page view.
  var b = document.body || document.documentElement;
  var kind = b.getAttribute("data-track") || "view";
  var product = b.getAttribute("data-product") || q.get("p") || "";
  send(kind, kind === "purchase" ? product : "");

  // Signups: any form that posts to Buttondown.
  document.addEventListener("submit", function (e) {
    var f = e.target;
    if (f && f.action && f.action.indexOf("buttondown.com") !== -1) send("signup");
  }, true);

  // Checkouts: pass the source to Stripe (client_reference_id) and log the click.
  function tagStripe(a) {
    var s = src();
    if (!s || a.getAttribute("data-src-tagged")) return;
    try {
      var u = new URL(a.href);
      u.searchParams.set("client_reference_id", s.replace(/[^a-z0-9_-]/g, "_"));
      a.href = u.toString();
      a.setAttribute("data-src-tagged", "1");
    } catch (e) {}
  }
  var links = document.querySelectorAll('a[href*="buy.stripe.com"]');
  for (var i = 0; i < links.length; i++) tagStripe(links[i]);
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href*="buy.stripe.com"]') : null;
    if (!a) return;
    tagStripe(a);
    var h = a.href, p = /aFadRac6a7cy5fg0xl1ck03/.test(h) ? "monthly" : /dRm4gA9Y2fJ4bDE0xl1ck02/.test(h) ? "season" : /cNiaEYb262WigXY7ZN1ck01/.test(h) ? "bundle" : "playbook";
    send("checkout_click", p);
  }, true);
})();

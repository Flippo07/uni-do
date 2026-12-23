// Uni Do – Service Worker: push messages, plus (1.90) a minimal offline fallback for the
// app shell itself. Previously no caching at all, so a dead spot/no signal meant the app
// could not even open — not just "no fresh data", but a blank/failed load.
// Strategy: always try the network first (so a new index.html on GitHub is still picked
// up right away whenever there IS a connection — nothing here ever serves a stale page
// over a working one), and only fall back to the last successfully loaded copy when the
// network request fails outright. Only this app's own origin is touched; Supabase and
// other API calls go to a different origin and are left alone (not cached, not intercepted).
var SHELL_CACHE = "unido-shell-v1";
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) {
  e.waitUntil(Promise.all([
    self.clients.claim(),
    caches.keys().then(function (names) { return Promise.all(names.filter(function (n) { return n !== SHELL_CACHE; }).map(function (n) { return caches.delete(n); })); })
  ]));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  var url;
  try { url = new URL(e.request.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return; // never cache/intercept cross-origin (Supabase etc.)
  e.respondWith(
    fetch(e.request).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(SHELL_CACHE).then(function (c) { c.put(e.request, copy); }).catch(function () {}); }
      return res;
    }).catch(function () {
      return caches.match(e.request).then(function (hit) { return hit || caches.match("./index.html") || caches.match("/"); });
    })
  );
});

self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: "Uni Do", body: e.data ? e.data.text() : "" }; }
  var tasks = [self.registration.showNotification(d.title || "Uni Do", {
    body: d.body || "",
    tag: d.tag || undefined,
    icon: "icon-192.png",
    badge: "icon-192.png",
    data: { hash: /^#(home|schedule|tasks|exams|termine-pruefen|ergebnisse|feedback-mine)$/.test(d.url || "") ? d.url : "#home" }
  })];
  // Rote Zahl am Home-Bildschirm-Icon (seit 1.88, Badging API): funktioniert auch bei geschlossener
  // App, weil der Service Worker den Push-Event bearbeitet, ohne dass die App selbst laufen muss.
  // "d.appBadge" (vom Server mitgeschickt) sagt, ob für diese Mitteilung ein Badge gesetzt werden soll;
  // defensiv, da die API nicht auf jedem Gerät/Browser existiert.
  if (d.appBadge && "setAppBadge" in self.navigator) {
    tasks.push(self.navigator.setAppBadge(1).catch(function () {}));
  }
  e.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var hash = (e.notification.data && e.notification.data.hash) || "#home";
  var target = new URL(hash, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0 && "focus" in c) {
        c.postMessage({ type: "open", hash: hash });
        return c.focus();
      }
    }
    return self.clients.openWindow(target);
  }));
});

// Uni Do – Service Worker: only push messages. Deliberately no caching,
// so a new index.html on GitHub is always picked up right away.
self.addEventListener("install", function () { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });

self.addEventListener("push", function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: "Uni Do", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Uni Do", {
    body: d.body || "",
    tag: d.tag || undefined,
    icon: "icon-192.png",
    badge: "icon-192.png",
    data: { hash: /^#(home|schedule|tasks|exams|termine-pruefen|ergebnisse|feedback-mine)$/.test(d.url || "") ? d.url : "#home" }
  }));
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

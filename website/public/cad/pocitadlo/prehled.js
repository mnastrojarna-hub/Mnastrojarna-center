/* Přehled počítadla: klíč je v adrese za „#“ a zůstane v tomto prohlížeči; na server jde jen v hlavičce. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var KEY = "mcad.pocitadlo.klic", OFF = "mcad.pocitadlo.ne", store = null;
  try { store = window.localStorage; } catch (e) { store = null; }
  var key = decodeURIComponent(location.hash.slice(1));
  if (key) { if (store) store.setItem(KEY, key); } else key = (store && store.getItem(KEY)) || "";
  if (!key) { $("stav").textContent = "Otevřete stránku celým tajným odkazem, včetně části za #."; return; }
  var el = function (tag, text, cls) { var x = document.createElement(tag); if (text !== undefined) x.textContent = text; if (cls) x.className = cls; return x; };
  var zero = { lide: 0, agenti: 0, navstevy: 0 };
  function card(title, now, before, note) {
    var k = el("div", undefined, "karta"); k.appendChild(el("h3", title));
    [["lidé", "lide"], ["agenti", "agenti"]].forEach(function (r) { var d = el("div"); d.appendChild(el("span", r[0])); d.appendChild(el("b", String(now[r[1]]))); k.appendChild(d); });
    k.appendChild(el("small", note + ": " + before.lide + " lidí, " + before.agenti + " agentů")); k.appendChild(el("small", "Web otevřelo: " + now.navstevy + " (" + note.toLowerCase() + " " + before.navstevy + ")")); return k;
  }
  function chart(days) {
    var NS = "http://www.w3.org/2000/svg", W = 900, H = 220, L = 30, B = 24;
    var s = function (t, a) { var x = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { x.setAttribute(k, a[k]); }); return x; };
    var top = Math.max.apply(null, days.map(function (d) { return Math.max(d.v.lide, d.v.agenti); }).concat([4]));
    var step = Math.pow(10, Math.floor(Math.log(top) / Math.LN10)); if (top / step <= 2) step /= 2; else if (top / step > 5) step *= 2; step = Math.max(1, step);
    var y = function (n) { return H - B - (n / top) * (H - B - 10); };
    var g = s("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Lidé a agenti po dnech" });
    for (var n = 0; n <= top; n += step) { g.appendChild(s("line", { x1: L, x2: W, y1: y(n), y2: y(n), "class": "osa" })); var t = s("text", { x: L - 6, y: y(n) + 4, "text-anchor": "end" }); t.textContent = String(n); g.appendChild(t); }
    var w = (W - L) / days.length;
    days.forEach(function (d, i) {
      var x = L + i * w, q = s("g", { "class": "den" }), ti = s("title", {}); ti.textContent = d.label + ": " + d.v.lide + " lidí, " + d.v.agenti + " agentů"; q.appendChild(ti);
      q.appendChild(s("rect", { x: x, y: 0, width: w, height: H - B, "class": "pod-dnem" }));
      [["lide", "sl-c", 0], ["agenti", "sl-a", 1]].forEach(function (r) { var v = d.v[r[0]]; if (v) q.appendChild(s("rect", { x: x + w * 0.14 + r[2] * w * 0.37, y: y(v), width: w * 0.33, height: H - B - y(v), rx: 2, "class": r[1] })); });
      if ((days.length - 1 - i) % 5 === 0) { var l = s("text", { x: x + w / 2, y: H - 7, "text-anchor": "middle" }); l.textContent = d.label; q.appendChild(l); }
      g.appendChild(q);
    });
    return g;
  }
  fetch("?stav", { headers: { "X-Klic": key }, cache: "no-store" }).then(function (r) {
    if (r.status === 403) { if (store) store.removeItem(KEY); throw new Error("Odkaz neplatí. Zkontrolujte, že je celý."); }
    if (!r.ok) throw new Error("Počítadlo teď neodpovídá, zkuste to za chvíli.");
    return r.json();
  }).then(function (s) {
    var day = 86400000, now = new Date(s.dnes.d + "T00:00:00Z").getTime(), days = [];
    for (var i = 29; i >= 0; i--) { var d = new Date(now - i * day), id = d.toISOString().slice(0, 10); days.push({ label: d.getUTCDate() + ". " + (d.getUTCMonth() + 1) + ".", v: s.d[id] || zero }); }
    var prev = function (m, cur) { var k = Object.keys(m).filter(function (x) { return x !== cur; }).sort(); return k.length ? m[k[k.length - 1]] : zero; };
    var put = $("karty");
    put.appendChild(card("Dnes", s.d[s.dnes.d], days[28].v, "Včera"));
    put.appendChild(card("Tento týden", s.t[s.dnes.t], prev(s.t, s.dnes.t), "Předchozí týden"));
    put.appendChild(card("Tento měsíc", s.m[s.dnes.m], prev(s.m, s.dnes.m), "Předchozí měsíc"));
    $("graf").appendChild(chart(days));
    var tb = $("mesice"), head = el("tr"); ["Měsíc", "Lidé", "Agenti", "Web otevřelo"].forEach(function (x) { head.appendChild(el("th", x)); }); tb.appendChild(head);
    Object.keys(s.m).sort().reverse().slice(0, 24).forEach(function (id) { var r = el("tr"), p = id.split("-"); r.appendChild(el("td", Number(p[1]) + "/" + p[0])); r.appendChild(el("td", String(s.m[id].lide))); r.appendChild(el("td", String(s.m[id].agenti))); r.appendChild(el("td", String(s.m[id].navstevy))); tb.appendChild(r); });
    $("stav").textContent = s.od ? "Počítá se od " + s.od.split("-").reverse().map(Number).join(". ") + "." : "Zatím není co ukázat.";
    $("obsah").hidden = false;
    var ja = $("ja"); ja.checked = !!store && store.getItem(OFF) === "1"; ja.disabled = !store;
    ja.onchange = function () { if (ja.checked) store.setItem(OFF, "1"); else store.removeItem(OFF); };
  }).catch(function (e) { $("stav").textContent = e.message; });
})();

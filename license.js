/* Tam sürüm lisansı. Anahtar Gumroad'da doğrulanır, sonuç tarayıcıda saklanır.
   Statik sitede kilit tarayıcıda çalışır; teknik bilgisi olan biri aşabilir. Ürün kimliği yoksa kilit kapalıdır. */
(function () {
  "use strict";
  var P = window.CFG.pro, t = window.CFG.t, KEY = "pro.license", WEEK = 6048e5, boxes = [], cbs = [], lic = null;
  try { lic = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* kayıt yok veya bozuk */ }
  if (!lic || !lic.k || P.ids.indexOf(lic.id) < 0) lic = null;
  function keep() { try { if (lic) localStorage.setItem(KEY, JSON.stringify(lic)); else localStorage.removeItem(KEY); } catch (e) { /* kayıt kapalı */ } }
  function valid(p) { return !!p && !p.refunded && !p.chargebacked && (!p.disputed || !!p.dispute_won) && !p.subscription_ended_at && !p.subscription_failed_at; }
  // true geçerli, false geçersiz; sunucudan yanıt alınamazsa hata verir
  function ask(id, key, count) {
    return fetch("https://api.gumroad.com/v2/licenses/verify", { method: "POST", body: new URLSearchParams({ product_id: id, license_key: key, increment_uses_count: count ? "true" : "false" }) })
      .then(function (r) { if (r.status !== 404 && !r.ok) throw new Error("http " + r.status); return r.json(); })
      .then(function (j) { return j.success === true && valid(j.purchase); });
  }
  function activate(key) {
    var i = 0;
    return (function next() {
      if (i >= P.ids.length) return Promise.resolve(false);
      var id = P.ids[i++];
      return ask(id, key, true).then(function (ok) { if (!ok) return next(); lic = { k: key, id: id, t: Date.now() }; keep(); return true; });
    })();
  }
  function changed() { cbs.forEach(function (f) { f(); }); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function panel(box) {
    if (box.firstChild) return;
    var f = el("form"), lab = el("label", "", t.p_have), key = el("input"), go = el("button", "ghost", t.p_go), msg = el("p", "pmsg"), buy = el("a", "btn", t.p_buy);
    box.appendChild(el("p", "ptop", t.p_lim.replace("{n}", P.limit))); box.appendChild(el("p", "", t.p_one));
    buy.href = P.url; buy.target = "_blank"; buy.rel = "noopener"; box.appendChild(buy);
    key.autocomplete = "off"; key.spellcheck = false; key.maxLength = 60; go.type = "submit"; msg.setAttribute("role", "status");
    lab.appendChild(key); f.appendChild(lab); f.appendChild(go); box.appendChild(f); box.appendChild(msg); box.appendChild(el("small", "", t.p_priv));
    f.addEventListener("submit", function (e) {
      e.preventDefault(); var k = key.value.trim(); if (!k) return; go.disabled = true; msg.textContent = "…";
      activate(k).then(function (ok) { msg.textContent = ok ? "" : t.p_bad; if (ok) changed(); }, function () { msg.textContent = t.p_net; }).then(function () { go.disabled = false; });
    });
  }
  window.Pro = {
    // n kişi ücretsiz sınırı aşıyorsa kutuyu gösterir ve true döner
    locked: function (n, box) { var no = P.ids.length > 0 && !lic && n > P.limit; if (no) panel(box); box.hidden = !no; return no; },
    onChange: function (f) { cbs.push(f); }
  };
  if (lic && Date.now() - lic.t > WEEK) ask(lic.id, lic.k, false).then(function (ok) { if (ok) lic.t = Date.now(); else lic = null; keep(); if (!ok) changed(); }, function () { /* çevrimdışı: lisans geçerli kalır */ });
})();

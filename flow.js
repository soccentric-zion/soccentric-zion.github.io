// Scroll flow for the platform pages: progress bar, section rail, scroll-lit text,
// board parallax, count-up numbers and a one-pass walk through the architecture diagram.
// Everything here is decoration: without JavaScript, or with reduced motion, the page is unchanged.
(function () {
  "use strict";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var root = document.documentElement, vh = innerHeight, fine = matchMedia("(pointer:fine)").matches;
  root.classList.add("flow");
  addEventListener("resize", function () { vh = innerHeight; });

  // ---- scroll-lit text: words brighten as their paragraph moves through the reading band
  var lit = [];
  document.querySelectorAll(".why-grid > div > p:not(.built), section > .wrap > .sub:not(.catb)").forEach(function (p) {
    var words = [];
    (function walk(node) {
      [].slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach(function (t) {
            if (!t) return;
            if (/^\s+$/.test(t)) { frag.appendChild(document.createTextNode(t)); return; }
            var s = document.createElement("span"); s.className = "w"; s.textContent = t; frag.appendChild(s); words.push(s);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && !/^(SCRIPT|STYLE|SVG)$/i.test(n.tagName)) walk(n);
      });
    })(p);
    if (words.length > 3) { p.classList.add("lit"); lit.push({ p: p, w: words }); }
  });

  // ---- hero board: slow drift on scroll, small follow on the pointer
  var pcb = document.querySelector(".hero-pcb"), hero = document.querySelector(".hero"), px = 0, py = 0, tx = 0, ty = 0;
  if (pcb && hero && fine) {
    hero.addEventListener("pointermove", function (e) {
      var r = hero.getBoundingClientRect();
      tx = ((e.clientX - r.left) / r.width - 0.5) * 40; ty = ((e.clientY - r.top) / r.height - 0.5) * 26;
    }, { passive: true });
    hero.addEventListener("pointerleave", function () { tx = ty = 0; });
  }

  // ---- section rail (dots at the right edge, wide screens only)
  var secs = [].slice.call(document.querySelectorAll("main section[id], section[id]")).filter(function (s, i, a) { return a.indexOf(s) === i; });
  var rail = null, dots = [];
  if (secs.length > 2 && matchMedia("(min-width:1280px)").matches) {
    rail = document.createElement("nav"); rail.className = "rail"; rail.setAttribute("aria-label", "Sections");
    secs.forEach(function (s) {
      var h = s.querySelector("h2"), label = h ? h.textContent.trim() : s.id;
      var a = document.createElement("a"); a.href = "#" + s.id; a.setAttribute("aria-label", label);
      a.innerHTML = "<i></i><span>" + label.replace(/</g, "&lt;") + "</span>"; rail.appendChild(a); dots.push({ a: a, s: s });
    });
    document.body.appendChild(rail);
  }

  // ---- one frame of everything that depends on scroll position.
  // Reads first, then writes, and only where a value changed: no layout thrash, no document-wide custom property.
  var drifters = [].slice.call(document.querySelectorAll(".cards > *, .diffs > *, .pillars > div, .hw > *"));
  drifters.forEach(function (el, i) { el._k = 14 + (i % 3) * 9; el._d = null; });
  var bar = document.querySelector(".scroll-progress"), lastBar = -1, ticking = false;
  lit.forEach(function (it) { it.o = it.w.map(function () { return -1; }); });
  function frame() {
    ticking = false;
    var y = scrollY, max = root.scrollHeight - vh, i, it, r;
    // read phase
    var litT = lit.map(function (it) {
      r = it.p.getBoundingClientRect();
      if (r.bottom < -40 || r.top > vh + 40) return -1;
      return Math.min(1, Math.max(0, (vh * 0.88 - r.top) / (vh * 0.42 + r.height * 0.6)));
    });
    var dr = drifters.map(function (el) {
      r = el.getBoundingClientRect();
      return (r.bottom < -80 || r.top > vh + 80) ? null : ((r.top + r.height / 2 - vh / 2) / vh) * el._k;
    });
    var cur = null;
    if (rail) {
      var line = vh * 0.4;
      dots.forEach(function (d) { if (d.s.getBoundingClientRect().top <= line) cur = d; });
    }
    // write phase
    if (bar) {
      var p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      if (Math.abs(p - lastBar) > 0.0005) { lastBar = p; bar.style.transform = "scaleX(" + p.toFixed(4) + ")"; }
    }
    lit.forEach(function (it, n) {
      var t = litT[n]; if (t < 0) return;
      var cnt = it.w.length, k = t * (cnt + 4);
      for (i = 0; i < cnt; i++) {
        var o = Math.round((0.12 + 0.88 * Math.min(1, Math.max(0, k - i))) * 25) / 25;
        if (o !== it.o[i]) { it.o[i] = o; it.w[i].style.opacity = o; }
      }
    });
    drifters.forEach(function (el, n) {
      if (dr[n] === null) return;
      var d = Math.round(dr[n] * 2) / 2;
      if (d !== el._d) { el._d = d; el.style.translate = "0 " + d + "px"; }
    });
    var again = false;
    if (pcb) {
      px += (tx - px) * 0.1; py += (ty - py) * 0.1;
      var drift = Math.min(vh * 1.2, y) * 0.24;
      pcb.style.translate = px.toFixed(1) + "px " + (py + drift).toFixed(1) + "px";
      again = Math.abs(tx - px) > 0.2 || Math.abs(ty - py) > 0.2;
    }
    if (rail) {
      dots.forEach(function (d) { d.a.classList.toggle("on", d === cur); });
      rail.classList.toggle("show", y > vh * 0.5);
    }
    if (again) request();
  }
  function request() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener("scroll", request, { passive: true }); addEventListener("resize", request);
  frame();

  // ---- count-up for "N public repositories" style chips
  var counters = [];
  document.querySelectorAll(".chips span").forEach(function (el) {
    var m = el.textContent.match(/^(\d+)(\s.+)$/);
    if (m && +m[1] > 1) { counters.push({ el: el, n: +m[1], rest: m[2] }); el.textContent = "0" + m[2]; }
  });
  function countUp(c) {
    var t0 = performance.now(), d = 900;
    (function step(now) {
      var p = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - p, 3);
      c.el.textContent = Math.round(c.n * e) + c.rest; if (p < 1) requestAnimationFrame(step);
    })(t0);
  }
  if (counters.length) setTimeout(function () { counters.forEach(countUp); }, 450);

  // ---- architecture diagram: walk each entry path once when it first comes into view
  var svg = document.querySelector(".arch-svg");
  if (svg && "IntersectionObserver" in window) {
    var edges = [].slice.call(svg.querySelectorAll(".edge-g")), from = {}, to = {};
    edges.forEach(function (g) { from[g.getAttribute("data-from")] = 1; to[g.getAttribute("data-to")] = 1; });
    var starts = [].slice.call(svg.querySelectorAll(".node")).filter(function (n) {
      var k = n.getAttribute("data-node"); return from[k] && !to[k];
    });
    var timers = [], running = false;
    function stop() { timers.forEach(clearTimeout); timers = []; running = false; }
    svg.addEventListener("pointerenter", stop);
    var io = new IntersectionObserver(function (es) {
      if (!es[0].isIntersecting) { stop(); return; }
      if (running) return; running = true;
      starts.forEach(function (n, i) {
        timers.push(setTimeout(function () { n.dispatchEvent(new Event("mouseenter")); }, 500 + i * 1700));
      });
      timers.push(setTimeout(function () { svg.dispatchEvent(new Event("mouseleave")); running = false; }, 500 + starts.length * 1700));
    }, { threshold: 0.55 });
    io.observe(svg);
  }
})();

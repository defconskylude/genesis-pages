/*!
 * Genesis Health · "7 Things" listicle (stage 2) · loaded by one line in GHL:
 *   <div id="genesis-listicle"></div><script src="https://defconskylude.github.io/genesis-pages/listicle.js"></script>
 *
 * EDIT HERE ↓  Headlines, the intake link and the tracker live in CONFIG.
 * - Self-optimizing: each visitor gets one headline. Headlines that get more people to click the
 *   button get more traffic. If a headline's click rate dips, it automatically gets less traffic.
 * - Force one headline (for a specific ad): add ?h=<key> to the GHL page URL, e.g. ?h=alone
 * - Stop the testing and show one headline to everyone: set mode to "fixed".
 * - Retire a headline: set active: false. Add one: copy a block, give it a new short key.
 * After editing: commit + push. GitHub Pages serves the new version within ~10 minutes.
 */
(function () {
  var CONFIG = {
    intakeUrl: "https://intake.trygenesis.com/",
    // Google Apps Script web app URL (see README). Leave "" to turn tracking and auto-testing off.
    statsUrl: "",
    mode: "auto",              // "auto" = test and shift traffic to winners · "fixed" = always defaultHeadline
    defaultHeadline: "quiet",  // used in "fixed" mode, and when the tracker can't be reached
    windowDays: 14,            // judge headlines on the last 14 days only, so a dip shows up fast
    explore: 0.15,             // 15% of new visitors always get a random headline, so losers can make a comeback
    minViews: 100,             // even split until every active headline has this many views
    headlines: {
      quiet: {
        active: true,
        h1: "7 Things First-Timers Discover When Food Gets Quiet",
        sub: "Why food can feel so loud. How a weekly shot may help. If it may be right for you. And how to find out online for $99 a month."
      },
      alone: {
        active: true,
        h1: "7 Things People Discover When They Stop Fighting Hunger Alone",
        sub: "Why diets feel like a fight. How a weekly shot may help. Who helps you along the way. And how to find out online for $99 a month."
      },
      control: {
        active: true,
        h1: "7 Things First-Timers Discover About Feeling in Control of Food",
        sub: "Why food can take over the day. How a weekly shot may help. If it may be right for you. And how to find out online for $99 a month."
      },
      willpower: {
        active: true,
        h1: "It Was Never Just Willpower: 7 Things First-Timers Discover",
        sub: "Your gut and brain send hunger signals. Here is how a weekly shot works on them, if it may fit you, and what it costs."
      },
      price: {
        active: false,
        h1: "7 Things First-Timers Discover About a $99 Weekly Shot Program",
        sub: "How it works. Who it may fit. What the care team does. And why the price stays the same each month."
      }
    },
    imgBase: "https://defconskylude.github.io/genesis-pages/img/",
    // Ad-click IDs and UTM tags on the page URL are passed through to the intake so attribution survives.
    forwardParams: ["utm_source", "utm_medium", "utm_campaign", "utm_term", "fbclid", "gclid", "ttclid"]
  };
  // ── nothing below needs editing for headline changes ─────────────────────────

  if (window.__gnListicleLoaded) return;
  window.__gnListicleLoaded = true;

  var qs = new URLSearchParams(window.location.search);
  var KEY_RE = /^[a-z0-9_-]{1,30}$/;
  var store = {
    get: function (k) { try { return JSON.parse(window.localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    sget: function (k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } },
    sset: function (k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} }
  };
  var isBot = navigator.webdriver || /bot|crawl|spider|slurp|facebookexternalhit|adsbot|mediapartners|inspectiontool|lighthouse|headless/i.test(navigator.userAgent);

  function activeKeys() {
    return Object.keys(CONFIG.headlines).filter(function (k) { return KEY_RE.test(k) && CONFIG.headlines[k].active !== false; });
  }

  // Beta(a,b) draw via two Gamma draws (Marsaglia–Tsang). Used for Thompson sampling.
  function gamma(k) {
    if (k < 1) return gamma(k + 1) * Math.pow(Math.random(), 1 / k);
    var d = k - 1 / 3, c = 1 / Math.sqrt(9 * d), x, v, u;
    for (;;) {
      do { x = normal(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v; u = Math.random();
      if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }
  function normal() {
    var u = 1 - Math.random(), v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function beta(a, b) { var x = gamma(a), y = gamma(b); return x / (x + y); }

  function pick(keys, stats) {
    var learning = !stats || keys.some(function (k) { return !stats[k] || stats[k].views < CONFIG.minViews; });
    if (learning || Math.random() < CONFIG.explore) return keys[Math.floor(Math.random() * keys.length)];
    var best = keys[0], bestDraw = -1;
    keys.forEach(function (k) {
      var s = stats[k] || { views: 0, clicks: 0 };
      var clicks = Math.min(s.clicks, s.views);
      var draw = beta(1 + clicks, 1 + s.views - clicks);
      if (draw > bestDraw) { bestDraw = draw; best = k; }
    });
    return best;
  }

  function fetchStats(done) {
    var cached = store.get("gn_stats");
    if (cached && Date.now() - cached.t < 30 * 60 * 1000) return done(cached.v);
    var finished = false;
    var timer = setTimeout(function () { if (!finished) { finished = true; done(null); } }, 900);
    fetch(CONFIG.statsUrl + "?stats=1&days=" + CONFIG.windowDays, { method: "GET", credentials: "omit" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        var v = j && j.variants ? j.variants : null;
        if (v) store.set("gn_stats", { t: Date.now(), v: v });
        if (!finished) { finished = true; clearTimeout(timer); done(v); }
      })
      .catch(function () { if (!finished) { finished = true; clearTimeout(timer); done(null); } });
  }

  function choose(done) {
    var keys = activeKeys();
    var forced = qs.get("h");
    if (forced && CONFIG.headlines[forced] && KEY_RE.test(forced)) return done(forced, "forced");
    if (CONFIG.mode !== "auto" || !CONFIG.statsUrl || keys.length < 2) {
      return done(CONFIG.headlines[CONFIG.defaultHeadline] ? CONFIG.defaultHeadline : keys[0], "fixed");
    }
    // a returning visitor keeps the headline they saw first (for 7 days)
    var mine = store.get("gn_variant");
    if (mine && keys.indexOf(mine.k) > -1 && Date.now() - mine.t < 7 * 864e5) return done(mine.k, "returning");
    fetchStats(function (stats) {
      var k = pick(keys, stats);
      store.set("gn_variant", { k: k, t: Date.now() });
      done(k, stats ? "auto" : "random");
    });
  }

  function sid() {
    var s = store.sget("gn_sid");
    if (!s) { s = Math.random().toString(36).slice(2, 12); store.sset("gn_sid", s); }
    return s;
  }
  // events: view (page loaded) · offer (offer box seen) · click (intake button). Each counted once per visit.
  function track(event, variant) {
    if (!CONFIG.statsUrl || isBot) return;
    var once = "gn_" + event + "_" + variant;
    if (store.sget(once)) return;
    store.sset(once, "1");
    var payload = JSON.stringify({
      e: event, v: variant, sid: sid(),
      s: (qs.get("utm_source") || (qs.get("fbclid") ? "facebook" : qs.get("gclid") ? "google" : "direct")).slice(0, 40),
      c: (qs.get("utm_campaign") || "").slice(0, 60)
    });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(CONFIG.statsUrl, new Blob([payload], { type: "text/plain" }))) return;
    } catch (e) {}
    try { fetch(CONFIG.statsUrl, { method: "POST", mode: "no-cors", keepalive: true, body: payload, headers: { "Content-Type": "text/plain" } }); } catch (e) {}
  }

  function esc(t) {
    return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  var CSS = `
#gn-lst{--bg:#f7f6f2; --surface:#ffffff; --ink:#111114; --muted:#5a5a63; --line:#e5e3dc;
    --brand:#3755ef; --brand-ink:#ffffff; --brand-dark:#2a42c4; --deep:#111114;
    --lav:#9b6fe0; --lav-tint:#f2ecfc; --tint:#eef1fe; --ok:#16a34a; --bad:#b42318; --warm:#fff7ea;
    --ff-display:'Fraunces',Georgia,serif;
    --ff-body:'DM Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
    --col:640px; --pad:18px; --radius:16px;}
#gn-lst *,#gn-lst *::before,#gn-lst *::after{box-sizing:border-box}
#gn-lst{margin:0;background:var(--bg);color:var(--ink);font:400 16px/1.62 var(--ff-body)}
@media(min-width:768px){#gn-lst{font-size:17px}
#gn-lst{--pad:40px}}
#gn-lst img,#gn-lst svg{max-width:100%;height:auto;display:block}
#gn-lst a{color:var(--brand)}
#gn-lst .wrap{max-width:calc(var(--col) + var(--pad)*2);margin:0 auto;padding:0 var(--pad)}
#gn-lst h1,#gn-lst h2,#gn-lst h3{font-family:var(--ff-display);line-height:1.1;letter-spacing:-.015em;margin:0 0 .5em;font-weight:700}
#gn-lst h1{font-size:clamp(30px,7vw,44px)}
#gn-lst h2{font-size:clamp(23px,5vw,31px);margin-top:1.6em}
#gn-lst h3{font-size:19px}
#gn-lst p{margin:0 0 1em}
#gn-lst .muted{color:var(--muted)}
#gn-lst .fine{font-size:12.5px;color:var(--muted);line-height:1.5}
#gn-lst .strip{background:var(--deep);color:#fff;font-size:13px;text-align:center;padding:9px 12px;line-height:1.4}
#gn-lst .strip b{color:#c9d2ff;font-weight:700}
#gn-lst .brandbar{display:flex;justify-content:space-between;align-items:center;padding:14px 0 0}
#gn-lst .logo{width:100px;height:30px;border-radius:0}
#gn-lst .wordmark{font:800 21px/1 var(--ff-body);letter-spacing:-.02em;color:var(--ink);text-decoration:none}
#gn-lst .wordmark span{color:var(--brand)}
#gn-lst .meta{display:flex;gap:10px;align-items:center;margin:20px 0 12px;font-size:11.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}
#gn-lst .adlabel{background:var(--ink);color:#fff;padding:3px 8px;border-radius:4px}
#gn-lst .eyebrow{color:var(--brand)}
#gn-lst .sub{font-size:1.1em;color:#2b2b31}
#gn-lst .byline{font-size:14px;color:var(--muted);border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:9px 0;margin:16px 0 18px;display:flex;flex-wrap:wrap;gap:4px 14px}
#gn-lst .hero{background:linear-gradient(160deg,#eef1fe 0%,#f5efff 55%,#fff 100%);border:1px solid var(--line);border-radius:22px;padding:22px 18px 18px;margin:0 0 14px;position:relative;overflow:hidden}
#gn-lst .hero .adtag{position:absolute;top:12px;right:12px;font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;background:rgba(17,17,20,.82);color:#fff;padding:2px 7px;border-radius:4px}
#gn-lst .bubbles{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 16px}
#gn-lst .bub{background:#fff;border:1px solid #dcd9f5;border-radius:18px 18px 18px 4px;padding:7px 12px;font-size:14px;color:#3a3a46;box-shadow:0 1px 0 rgba(0,0,0,.03)}
#gn-lst .bub.f1{opacity:.95}
#gn-lst .bub.f2{opacity:.75}
#gn-lst .bub.f3{opacity:.55}
#gn-lst .bub.f4{opacity:.38}
#gn-lst .bub.f5{opacity:.24}
#gn-lst .hero .quiet{font:700 22px/1.2 var(--ff-display);color:var(--ink);margin:0 0 4px}
#gn-lst .hero .quiet em{font-style:normal;color:var(--brand)}
#gn-lst .hero .cap{font-size:13px;color:var(--muted);margin:0}
#gn-lst .trustrow{display:grid;grid-template-columns:auto 1fr;gap:14px;align-items:center;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:12px 14px;margin:0 0 22px}
#gn-lst .trustrow img{width:62px}
#gn-lst .chips{display:flex;flex-wrap:wrap;gap:6px}
#gn-lst .tchip{font-size:12.5px;font-weight:700;background:var(--tint);color:#23308f;border-radius:999px;padding:4px 10px;white-space:nowrap}
#gn-lst .tchip:before{content:"✓ ";color:var(--ok)}
#gn-lst .toc{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:14px 16px;margin:20px 0}
#gn-lst .toc b{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:6px}
#gn-lst .toc ol{margin:0;padding-left:20px}
#gn-lst .toc li{margin:3px 0}
#gn-lst .toc a{color:var(--ink);text-decoration:none;border-bottom:1px solid var(--line)}
#gn-lst .btn{display:block;width:100%;text-align:center;background:var(--brand);color:var(--brand-ink);text-decoration:none;font:800 17px/1.2 var(--ff-body);padding:17px 18px;border-radius:12px;margin:18px 0 8px;min-height:54px;box-shadow:0 6px 16px rgba(55,85,239,.25)}
#gn-lst .btn:hover{background:var(--brand-dark)}
#gn-lst .reassure{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 14px;font-size:12.5px;color:var(--muted);margin:0 0 6px}
#gn-lst .reassure span:before{content:"✓ ";color:var(--ok);font-weight:800}
#gn-lst .reason{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:20px 18px;margin:28px 0;scroll-margin-top:14px}
#gn-lst .rhead{display:flex;align-items:center;gap:12px;margin-bottom:8px}
#gn-lst .num{font:700 46px/1 var(--ff-display);color:var(--brand);min-width:34px}
#gn-lst .chip{display:inline-block;background:var(--lav-tint);color:#5b33a8;font-weight:700;font-size:12.5px;padding:4px 10px;border-radius:999px}
#gn-lst .reason h2{margin:.2em 0 .55em}
#gn-lst .visual{background:var(--bg);border:1px solid var(--line);border-radius:14px;padding:14px;margin:14px 0 16px}
#gn-lst .visual .vcap{font-size:12px;color:var(--muted);margin:8px 0 0;text-align:center}
#gn-lst table{width:100%;border-collapse:collapse;font-size:14.5px;background:var(--surface);border-radius:12px;overflow:hidden}
#gn-lst th,#gn-lst td{padding:10px 12px;text-align:left;border-bottom:1px solid var(--line)}
#gn-lst th{background:var(--tint);font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#23308f}
#gn-lst td.likely{color:var(--ok);font-weight:700}
#gn-lst .chat{display:flex;flex-direction:column;gap:8px}
#gn-lst .msg{max-width:82%;padding:9px 12px;border-radius:16px;font-size:14px;line-height:1.4}
#gn-lst .msg.me{align-self:flex-end;background:var(--brand);color:#fff;border-bottom-right-radius:4px}
#gn-lst .msg.them{align-self:flex-start;background:#fff;border:1px solid var(--line);border-bottom-left-radius:4px}
#gn-lst .msg small{display:block;font-size:11px;opacity:.7;margin-bottom:2px;font-weight:700}
#gn-lst .pricecard{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center}
#gn-lst .pm{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 4px}
#gn-lst .pm small{display:block;font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.05em}
#gn-lst .pm b{font:700 20px/1.2 var(--ff-display);color:var(--ink)}
#gn-lst .checks{list-style:none;padding:0;margin:0 0 1em}
#gn-lst .checks li{padding-left:28px;position:relative;margin:0 0 10px}
#gn-lst .checks li:before{content:"✓";position:absolute;left:0;top:0;color:var(--ok);font-weight:800}
#gn-lst .asklist{counter-reset:q;list-style:none;padding:0;margin:0}
#gn-lst .asklist li{counter-increment:q;position:relative;padding:8px 10px 8px 40px;background:#fff;border:1px solid var(--line);border-radius:10px;margin:0 0 6px;font-size:14.5px}
#gn-lst .asklist li:before{content:counter(q);position:absolute;left:10px;top:8px;width:22px;height:22px;border-radius:50%;background:var(--tint);color:var(--brand);font-weight:800;font-size:12px;display:grid;place-items:center}
#gn-lst .sealrow{display:flex;gap:14px;align-items:center;margin-bottom:12px}
#gn-lst .sealrow img{width:74px;flex:0 0 74px}
#gn-lst .steps{display:grid;gap:8px}
#gn-lst .step{display:grid;grid-template-columns:34px 1fr;gap:10px;align-items:start;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 12px;font-size:14.5px}
#gn-lst .step i{font-style:normal;width:30px;height:30px;border-radius:50%;background:var(--brand);color:#fff;font-weight:800;display:grid;place-items:center}
#gn-lst .step b{display:block}
#gn-lst .vialimg{border-radius:14px;margin:0 0 12px;aspect-ratio:570/654;width:100%;max-width:300px;margin-left:auto;margin-right:auto}
#gn-lst .honest{background:var(--warm);border:1px solid #f1dfbf;border-radius:var(--radius);padding:18px;margin:28px 0}
#gn-lst .honest h3{margin-top:0}
#gn-lst .honest ul{margin:0;padding-left:20px}
#gn-lst .honest li{margin:0 0 8px}
#gn-lst .buybox{background:var(--surface);border:2px solid var(--brand);border-radius:20px;padding:20px 18px;margin:30px 0;text-align:center;scroll-margin-top:14px;box-shadow:0 10px 30px rgba(55,85,239,.10)}
#gn-lst .badge{display:inline-block;background:var(--tint);color:#23308f;font-weight:800;font-size:12.5px;padding:5px 11px;border-radius:999px}
#gn-lst .buybox img{width:220px;margin:6px auto 0}
#gn-lst .buybox h2{margin:.2em 0 .1em}
#gn-lst .price{font:700 46px/1 var(--ff-display);margin:12px 0 2px}
#gn-lst .price small{font:600 16px var(--ff-body);color:var(--muted)}
#gn-lst .per{font-weight:700;color:var(--brand);font-size:15px}
#gn-lst .buybox .checks{text-align:left;max-width:420px;margin:16px auto 4px;font-size:15px}
#gn-lst .rxnote{font-size:12.5px;color:var(--muted);margin:10px auto 0;max-width:440px}
#gn-lst .compare{display:grid;grid-template-columns:1fr 1fr;gap:10px;font-size:14px}
#gn-lst .compare > div{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:12px}
#gn-lst .compare h3{font-size:16px;margin-bottom:8px}
#gn-lst .compare .us{border:2px solid var(--brand)}
#gn-lst .compare ul{padding-left:18px;margin:0}
#gn-lst .compare li{margin-bottom:8px}
#gn-lst .compare .them li::marker{content:"✗  ";color:var(--bad)}
#gn-lst .compare .us li::marker{content:"✓  ";color:var(--ok)}
#gn-lst .reviews{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding:4px 2px 12px}
#gn-lst .review{flex:0 0 84%;max-width:330px;scroll-snap-align:start;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:16px;font-size:15px}
#gn-lst .who{display:flex;gap:10px;align-items:center;font-weight:700;font-size:14px}
#gn-lst .av{width:34px;height:34px;border-radius:50%;background:var(--lav-tint);color:#5b33a8;display:grid;place-items:center;font-size:13px}
#gn-lst .who small{display:block;font-weight:500;color:var(--muted);font-size:12px}
#gn-lst details{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin:10px 0}
#gn-lst summary{font-weight:700;cursor:pointer;list-style:none;padding-right:22px;position:relative}
#gn-lst summary::-webkit-details-marker{display:none}
#gn-lst summary::after{content:"+";position:absolute;right:0;top:-2px;color:var(--brand);font-size:20px}
#gn-lst details[open] summary::after{content:"–"}
#gn-lst details p{margin:.7em 0 0}
#gn-lst .final{background:var(--deep);color:#fff;border-radius:20px;padding:26px 20px;margin:32px 0;text-align:center}
#gn-lst .final h2{color:#fff;margin-top:0}
#gn-lst .final .btn{background:#fff;color:var(--ink);box-shadow:none}
#gn-lst .final .reassure{color:#c7c7d1}
#gn-lst .isi{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:18px;margin:28px 0;font-size:14px}
#gn-lst .isi h3{margin-top:0}
#gn-lst footer{font-size:12.5px;color:var(--muted);border-top:1px solid var(--line);padding:22px 0 120px;line-height:1.55}
#gn-lst footer a{color:var(--muted)}
#gn-lst .sticky{position:fixed;left:0;right:0;bottom:0;background:var(--surface);border-top:1px solid var(--line);padding:10px 14px calc(10px + env(safe-area-inset-bottom));display:flex;gap:10px;align-items:center;transform:translateY(110%);transition:transform .25s ease;z-index:50;box-shadow:0 -6px 20px rgba(0,0,0,.06)}
#gn-lst .sticky.show{transform:none}
#gn-lst .sticky .txt{flex:1;font-size:13px;line-height:1.3}
#gn-lst .sticky .btn{width:auto;margin:0;padding:12px 16px;font-size:15px;min-height:46px;box-shadow:none}
@media(min-width:900px){#gn-lst .sticky{display:none}}
#gn-lst{display:block;width:100%;margin:0;padding:0 0 1px;text-align:left}
#gn-lst h1,#gn-lst h2,#gn-lst h3{color:var(--ink);text-transform:none}
#gn-lst .final h2{color:#fff}
#gn-lst p{color:inherit}
#gn-lst svg text{font-family:'DM Sans',Arial,sans-serif}
#gn-lst .bmiwhat{background:var(--tint);border-radius:14px;padding:14px 16px;margin:12px 0 16px}
#gn-lst .bmiwhat p{margin:0 0 .6em}
#gn-lst .bmiwhat p:last-child{margin:0}
#gn-lst .plain{font-size:15px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:12px 0 8px}
`;

  function render(variant) {
    var v = CONFIG.headlines[variant];
    var H1 = esc(v.h1), SUB = esc(v.sub), IMG = CONFIG.imgBase;
    function cta(tag) {
      try {
        var u = new URL(CONFIG.intakeUrl);
        CONFIG.forwardParams.forEach(function (k) { if (qs.get(k)) u.searchParams.set(k, qs.get(k)); });
        if (!u.searchParams.get("utm_campaign")) u.searchParams.set("utm_campaign", "listicle_7things");
        u.searchParams.set("utm_content", "lst7_" + variant + "_" + tag);
        u.searchParams.set("lp_variant", variant);
        return esc(u.toString());
      } catch (e) { return esc(CONFIG.intakeUrl); }
    }
    var HTML = `<div class="strip">LegitScript-certified · Licensed providers · <b>$99 a month, same price each month</b></div>
     <main class="wrap">
       <div class="brandbar"><a href="#gn-offer" aria-label="Genesis"><img class="logo" src="${IMG}genesis-logo.svg" width="100" height="30" alt="Genesis"></a></div>
       <div class="meta"><span class="eyebrow">Weight Care Guide</span><span class="adlabel">Advertisement</span></div>
       <h1>${H1}</h1>
       <p class="sub">${SUB}</p>
       <div class="byline"><span>From Genesis</span><span>Dec. 1, 2026</span><span>4 min read</span></div>
       <div class="hero" id="gn-hero" role="img" aria-label="Thought bubbles about food fading from loud to quiet">
         <span class="adtag">Ad</span>
         <div class="bubbles" aria-hidden="true">
           <span class="bub f1">What's for lunch?</span>
           <span class="bub f1">Just one more…</span>
           <span class="bub f2">I already blew it today</span>
           <span class="bub f2">Is there something sweet?</span>
           <span class="bub f3">Start over Monday</span>
           <span class="bub f4">Still hungry?</span>
           <span class="bub f5">…</span>
         </div>
         <p class="quiet">Picture a day when food is <em>just food.</em></p>
         <p class="cap">Food noise means thinking about food all day long. Most people just want it to get quiet.</p>
       </div>
       <p><b>This is for anyone who eats a meal and right away thinks about the next one.</b></p>
       <p>Most people who look into weight loss shots don't just want a lower number.</p>
       <p>They want the quiet.</p>
       <p>They want to eat, feel full, and get on with the day.</p>
       <p>Here is what first-timers find out. The good parts and the hard parts.</p>
       <nav class="toc" aria-label="In this guide">
         <b>In this guide</b>
         <ol>
           <li><a href="#gn-r1">It was never just willpower</a></li>
           <li><a href="#gn-r2">How the shot works on hunger</a></li>
           <li><a href="#gn-r3">How to know if it may fit you</a></li>
           <li><a href="#gn-r4">Why the follow-up matters</a></li>
           <li><a href="#gn-r5">What it costs each month</a></li>
           <li><a href="#gn-r6">How to spot a real program</a></li>
           <li><a href="#gn-r7">How to get started</a></li>
         </ol>
       </nav>
       <section class="reason" id="gn-r1">
         <div class="rhead"><span class="num">1</span><span class="chip">🧠 It's not you</span></div>
         <h2>It was never just about willpower</h2>
         <div class="visual">
           <svg viewBox="0 0 320 170" role="img" aria-label="The diet loop: new plan, hungry, slip, guilt, start over Monday">
             <defs><marker id="gn-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#9b6fe0"/></marker></defs>
             <ellipse cx="160" cy="85" rx="118" ry="62" fill="none" stroke="#d9cdf5" stroke-width="2" stroke-dasharray="4 5"/>
             <path d="M95 34 A118 62 0 0 1 225 34" fill="none" stroke="#9b6fe0" stroke-width="2.5" marker-end="url(#gn-ar)"/>
             <path d="M278 85 A118 62 0 0 1 225 136" fill="none" stroke="#9b6fe0" stroke-width="2.5" marker-end="url(#gn-ar)"/>
             <path d="M95 136 A118 62 0 0 1 42 85" fill="none" stroke="#9b6fe0" stroke-width="2.5" marker-end="url(#gn-ar)"/>
             <g font-family="DM Sans,Arial" font-size="12.5" font-weight="700" fill="#111114" text-anchor="middle">
               <rect x="112" y="8" width="96" height="26" rx="13" fill="#fff" stroke="#e5e3dc"/><text x="160" y="25">New plan</text>
               <rect x="232" y="56" width="84" height="26" rx="13" fill="#fff" stroke="#e5e3dc"/><text x="274" y="73">Hungry</text>
               <rect x="196" y="132" width="84" height="26" rx="13" fill="#fff" stroke="#e5e3dc"/><text x="238" y="149">Slip</text>
               <rect x="40" y="132" width="84" height="26" rx="13" fill="#fff" stroke="#e5e3dc"/><text x="82" y="149">Guilt</text>
               <rect x="4" y="56" width="94" height="26" rx="13" fill="#fff" stroke="#e5e3dc"/><text x="51" y="73">Monday</text>
             </g>
             <text x="160" y="90" text-anchor="middle" font-family="Fraunces,Georgia" font-size="15" font-weight="700" fill="#3755ef">Sound familiar?</text>
           </svg>
         </div>
         <p>Points apps. Meal boxes. Early morning runs. Most people have tried them all. Some more than once.</p>
         <p>Here is what no one tells you. Your gut and your brain talk to each other. They send signals that say "I'm hungry" or "I'm full."</p>
         <p>When those signals work against a person, each diet turns into a fight with their own body.</p>
         <p>That's why "eat less, move more" can feel like holding your breath. You can do it for a while. But not forever.</p>
       </section>
       <section class="reason" id="gn-r2">
         <div class="rhead"><span class="num">2</span><span class="chip">🔬 How it works</span></div>
         <h2>The shot works on two hunger signals, not one</h2>
         <div class="visual">
           <svg viewBox="0 0 320 150" role="img" aria-label="Simple picture: tirzepatide works on GLP-1 and GIP, two signals tied to hunger and fullness">
             <g font-family="DM Sans,Arial" text-anchor="middle">
               <rect x="8" y="22" width="112" height="40" rx="12" fill="#eef1fe" stroke="#3755ef"/><text x="64" y="47" font-size="14" font-weight="800" fill="#23308f">GLP-1</text>
               <rect x="8" y="88" width="112" height="40" rx="12" fill="#f2ecfc" stroke="#9b6fe0"/><text x="64" y="113" font-size="14" font-weight="800" fill="#5b33a8">GIP</text>
               <path d="M120 42 C160 42 160 75 196 75" fill="none" stroke="#3755ef" stroke-width="3"/>
               <path d="M120 108 C160 108 160 75 196 75" fill="none" stroke="#9b6fe0" stroke-width="3"/>
               <rect x="196" y="48" width="116" height="54" rx="14" fill="#111114"/>
               <text x="254" y="71" font-size="13" font-weight="800" fill="#fff">Hungry &amp; full</text>
               <text x="254" y="89" font-size="13" font-weight="800" fill="#fff">signals</text>
               <text x="64" y="12" font-size="11" fill="#5a5a63">The shot works on both</text>
             </g>
           </svg>
           <p class="vcap">A simple picture. Your provider can tell you more.</p>
         </div>
         <p>Tirzepatide is the name of the medicine. It works on two natural signals from your gut. They are called GLP-1 and GIP.</p>
         <p>Your body uses them to help control hunger and feeling full. They also help with blood sugar.</p>
         <p>This kind of medicine may help you feel full sooner. It may help you stay full longer. That's why so many people say food gets "quieter."</p>
         <p>It's a shot you give yourself once a week. You need a prescription to get it. It does not work the same for everyone. And it is not right for everyone. That's why the next part matters.</p>
       </section>
       <section class="reason" id="gn-r3">
         <div class="rhead"><span class="num">3</span><span class="chip">✅ Will it work for me?</span></div>
         <h2>You don't have to guess if you can get it</h2>
         <p>A provider is a licensed health pro. Your provider looks at your health history and your goals. Then they decide if it's a good fit for you.</p>
         <div class="bmiwhat">
           <p><b>First, what is BMI?</b></p>
           <p>BMI is just a number. It compares how much you weigh to how tall you are.</p>
           <p>Providers use it as a quick first check. It is not the whole story about your health.</p>
           <p><b>Example:</b> A person who is 5 feet 6 inches tall and weighs 186 pounds has a BMI of about 30.</p>
           <p>Not sure what yours is? That's okay. Your provider will look at it with you.</p>
         </div>
         <p>Here is the simple guide Genesis shares:</p>
         <div class="visual" style="padding:0;overflow:hidden">
           <table>
             <thead><tr><th>Your BMI</th><th>Could the shot be an option?*</th></tr></thead>
             <tbody>
               <tr><td>24.9 or less</td><td>Maybe. A provider looks closer.</td></tr>
               <tr><td>25.0 – 26.9</td><td>Maybe. A provider looks closer.**</td></tr>
               <tr><td>27.0 – 29.9</td><td class="likely">Likely**</td></tr>
               <tr><td>30.0 or above</td><td class="likely">Likely</td></tr>
             </tbody>
           </table>
         </div>
         <p class="plain"><b>In plain words:</b> This chart is only a guide. It does not tell you if you are sick. Your provider makes the final call, and no one is promised a yes. If your BMI is 25 to 29, your provider also checks for other health problems that can come with extra weight.</p>
         <p class="fine">* This chart is not meant for medical diagnosis. A licensed prescriber evaluates each patient's health profile and determines whether treatment is appropriate; approval is not guaranteed by the criteria above.<br>** Those with a BMI of 25–29 may be considered after further review for the presence of additional weight-related medical issues.</p>
         <p>Here's the point. You answer some health questions. A real provider reads them. You get a real answer. No guessing. No pressure.</p>
         <a class="btn" href="${cta("r3")}" data-gn-cta="r3" target="_top" rel="noopener">See If I Can Get It →</a>
         <div class="reassure"><span>Takes a few minutes</span><span>A provider decides</span></div>
       </section>
       <section class="reason" id="gn-r4">
         <div class="rhead"><span class="num">4</span><span class="chip">💬 You're not alone</span></div>
         <h2>A prescription is not a plan. The follow-up is.</h2>
         <div class="visual">
           <div class="chat" aria-label="Made-up example of a message to a care team">
             <div class="msg me"><small>You</small>Week 2. I feel a little sick after dinner. Is that normal?</div>
             <div class="msg them"><small>Genesis care team</small>Thanks for telling us. Here are a few things that may help. Your provider can look at it too.</div>
           </div>
           <p class="vcap">A made-up chat to show how it works.</p>
         </div>
         <p>Here is the big fear with online care. You get a box in the mail. Then no one answers.</p>
         <p>Genesis is built to stay with you:</p>
         <ul class="checks">
           <li><b>Chat with your care team</b> when you have questions</li>
           <li><b>Pick a weight loss coach</b> and message them as much as you want</li>
           <li><b>Build good food and workout habits</b> along the way</li>
           <li><b>Track how you're doing</b> and change the plan with your provider when it makes sense</li>
         </ul>
         <p>The shot is one part. The habits you build are what you keep.</p>
       </section>
       <section class="reason" id="gn-r5">
         <div class="rhead"><span class="num">5</span><span class="chip">💲 No surprises</span></div>
         <h2>$99 a month. The same price each month.</h2>
         <div class="visual">
           <div class="pricecard" aria-label="Same $99 price in month 1, 2, 3 and 4">
             <div class="pm"><small>Month 1</small><b>$99</b></div>
             <div class="pm"><small>Month 2</small><b>$99</b></div>
             <div class="pm"><small>Month 3</small><b>$99</b></div>
             <div class="pm"><small>Month 4</small><b>$99</b></div>
           </div>
           <p class="vcap">Price if your provider prescribes it.</p>
         </div>
         <p>Lots of people put this off. They think it means a fight with insurance. Or a huge bill at the drug store.</p>
         <p>Genesis keeps it simple. The shot is $99 a month. You pay for it yourself. The price is the same each month. You don't need insurance. Shipping is free.</p>
         <p>Want to stop? When you cancel, the future bills stop too.</p>
         <a class="btn" href="${cta("r5")}" data-gn-cta="r5" target="_top" rel="noopener">Check If I Qualify →</a>
         <div class="reassure"><span>$99 a month if prescribed</span><span>Free shipping</span></div>
       </section>
       <section class="reason" id="gn-r6">
         <div class="rhead"><span class="num">6</span><span class="chip">🛡️ Check first</span></div>
         <h2>It's easy to see if a program is real (and you should)</h2>
         <div class="sealrow">
           <a href="https://www.legitscript.com/websites/?checker_keywords=trygenesis.com" target="_blank" rel="noopener"><img src="https://static.legitscript.com/seals/30880939.png" width="292" height="316" alt="LegitScript certified seal for trygenesis.com" loading="lazy"></a>
           <p style="margin:0">Genesis is <b>LegitScript-certified</b>. LegitScript is a group that checks online health companies. <a href="https://www.legitscript.com/websites/?checker_keywords=trygenesis.com" target="_blank" rel="noopener">Check it yourself →</a></p>
         </div>
         <p>Before you trust any online weight loss program, ask these 5 questions:</p>
         <ol class="asklist">
           <li>Is it LegitScript-certified?</li>
           <li>Does a licensed provider read your health history first?</li>
           <li>Do you know the monthly price before you start?</li>
           <li>Do they tell you the side effects? Do they tell you what "compounded" means?</li>
           <li>Can you message a real person after you start?</li>
         </ol>
         <p style="margin-top:14px">Genesis says yes to all 5. A licensed provider makes every call about your prescription. And they tell you the truth up front. Compounded medicines are not FDA-approved. The risks and side effects are listed below.</p>
       </section>
       <section class="reason" id="gn-r7">
         <div class="rhead"><span class="num">7</span><span class="chip">🏠 From home</span></div>
         <h2>Getting started takes minutes. No waiting room.</h2>
         <img class="vialimg" src="${IMG}tirzepatide-vial.jpg" width="570" height="654" alt="Genesis compounded tirzepatide vial, Rx only" loading="lazy">
         <div class="steps">
           <div class="step"><i>1</i><div><b>Answer a few questions</b>Tell Genesis about your health and your goals online.</div></div>
           <div class="step"><i>2</i><div><b>Meet your provider and coach</b>A licensed provider reads your answers. They talk with you about your choices.</div></div>
           <div class="step"><i>3</i><div><b>Get it at your door</b>If your provider prescribes it, it ships for free. Your care team is just a message away.</div></div>
         </div>
         <p style="margin-top:14px">No office visit. No waiting room. One shot a week, at home.</p>
       </section>
       <h2>So, is Genesis worth a look?</h2>
       <p>Does food run your day? Are you tired of fighting it? Then finding out takes just a few minutes.</p>
       <p>You get a real answer from a licensed provider. You get a clear price. And you get a team that stays with you.</p>
       <section class="buybox" id="gn-offer">
         <span class="badge">Care from home, with a real provider</span>
         <img src="${IMG}tirzepatide-box.jpg" width="900" height="900" alt="Genesis compounded tirzepatide vial" loading="lazy">
         <h2>Genesis Compounded Tirzepatide</h2>
         <p class="muted" style="margin:0">One shot a week · You pay, no insurance</p>
         <div class="price">$99<small> / month</small></div>
         <div class="per">Same price each month</div>
         <ul class="checks">
           <li>A licensed provider reads your health history</li>
           <li>A care team and coach to help you</li>
           <li>Fast, free shipping to your door</li>
           <li>No insurance needed</li>
         </ul>
         <a class="btn" href="${cta("offer")}" data-gn-cta="offer" target="_top" rel="noopener">Get Started Online →</a>
         <div class="reassure"><span>Takes a few minutes</span><span>LegitScript-certified</span><span>Cancel any time</span></div>
         <p class="rxnote">Eligibility evaluation and prescription required. Medication is provided only if deemed medically appropriate by a licensed provider. Compounded medications are not FDA-approved.</p>
       </section>
       <h2>On your own vs. with Genesis</h2>
       <div class="compare">
         <div class="them"><h3>On your own</h3><ul><li>Guessing what plan fits your body</li><li>No one to ask when something feels off</li><li>Starting over every Monday</li></ul></div>
         <div class="us"><h3>Genesis</h3><ul><li>A licensed provider reads your health history</li><li>A care team and coach you can message</li><li>A plan that changes with you when it makes sense</li></ul></div>
       </div>
       <h2>What Genesis members say</h2>
       <div class="reviews">
         <div class="review"><div class="who"><span class="av">GM</span><div>Genesis member<small>Individual experiences vary</small></div></div><p>"Everything was easy to start online, and I appreciated having clear information from my care team at every step."</p></div>
         <div class="review"><div class="who"><span class="av">GM</span><div>Genesis member<small>Individual experiences vary</small></div></div><p>"The process felt simple and organized. I liked being able to ask questions without needing to make an office visit."</p></div>
         <div class="review"><div class="who"><span class="av">GM</span><div>Genesis member<small>Individual experiences vary</small></div></div><p>"I found the support and consistency helpful as I worked on the habits behind my health goals."</p></div>
       </div>
       <p class="fine">Testimonials reflect individual experiences. Results vary.</p>
       <div class="honest">
         <h3>The honest part most ads skip</h3>
         <ul>
           <li><b>It's not for everyone.</b> Your provider may say no. That means the system is working.</li>
           <li><b>Compounded is not brand name.</b> Compounded tirzepatide is not FDA-approved. Your provider can talk about the risks, the good parts, and other choices.</li>
           <li><b>Side effects can happen.</b> The most common is an upset stomach. Your care team is there to help.</li>
           <li><b>Results are not the same for everyone.</b> The shot works best with good habits. Your coach helps you build them.</li>
         </ul>
       </div>
       <h2>Questions first-timers ask</h2>
       <details><summary>Is it a pill or a shot?</summary><p>It's a shot. You give it to yourself once a week, just under the skin. Your care team tells you how.</p></details>
       <details><summary>Is it the same as the brand name shot?</summary><p>No. A pharmacy makes compounded medicine. It is not FDA-approved. A licensed provider looks at your health before they prescribe it. They can tell you the risks, the good parts, and other choices.</p></details>
       <details><summary>Do I need insurance?</summary><p>No. You pay for it yourself. It's $99 a month if your provider prescribes it. The price is the same each month.</p></details>
       <details><summary>How do I know if I can get it?</summary><p>You answer health questions online. A licensed provider reads them. The BMI guide above shows who may be a fit. But no one is promised a yes. Your provider makes the call.</p></details>
       <details><summary>What side effects are common?</summary><p>Common side effects of GLP-1 medicines may include feeling sick to your stomach, throwing up, diarrhea, stomach pain, constipation, and not feeling hungry. Tell your provider about all your health problems and the medicines you take.</p></details>
       <details><summary>Can I cancel?</summary><p>Yes. When you cancel, future bills stop. You can still use the service until your billing month ends. You can't send back medicine once the pharmacy sends it out. See the <a href="https://shop.trygenesis.com/refunds" target="_blank" rel="noopener">refund &amp; cancellation policy</a>.</p></details>
       <section class="final">
         <h2>Find out if the quiet could be for you</h2>
         <p style="color:#d7d7e0">A few minutes online. A real answer from a licensed provider.</p>
         <a class="btn" href="${cta("final")}" data-gn-cta="final" target="_top" rel="noopener">Check If I Qualify →</a>
         <div class="reassure"><span>$99 a month if prescribed</span><span>Free shipping</span><span>LegitScript-certified</span></div>
       </section>
       <section class="isi" id="gn-safety">
         <h3>Important safety information</h3>
         <p>Prescription required. Medication is provided only if deemed medically appropriate by a licensed provider.</p>
         <p>Compounded tirzepatide is not FDA-approved. A licensed provider may prescribe it only after considering your individual health history and treatment needs.</p>
         <p>Tell your clinician about all medical conditions and medicines you take. Common side effects of GLP-1 medications may include nausea, vomiting, diarrhea, stomach pain, constipation, and decreased appetite. Your clinician can discuss serious risks, benefits, and alternatives.</p>
       </section>
       <footer>
         <p><b>Advertisement.</b> This page is paid content from Genesis Health International, not a news article or independent review. Testimonials reflect individual experiences; results vary.</p>
         <p>This content is for general information only and is not medical advice. Talk with a licensed healthcare provider about whether any treatment is right for you. Compounded medications are not FDA-approved. Branded medications are not offered on this page. Services are available only where Genesis providers are licensed to practice.</p>
         <p>Genesis Health International · 2500 Quantum Lakes Blvd, Boynton Beach, Florida · <a href="mailto:info@trygenesis.com">info@trygenesis.com</a><br>
         <a href="https://shop.trygenesis.com/refunds">Refund &amp; Cancellation</a> · <a href="https://shop.trygenesis.com/privacy-policy">Privacy Policy</a> · <a href="https://shop.trygenesis.com/terms">Terms of Use</a> · <a href="https://shop.trygenesis.com/telehealth-consent">Consent to Telehealth</a></p>
       </footer>
     </main>
     <div class="sticky" id="gn-sticky">
       <div class="txt"><b>Compounded tirzepatide</b><br>$99 a month · same price each month</div>
       <a class="btn" href="${cta("sticky")}" data-gn-cta="sticky" target="_top" rel="noopener">Check Now →</a>
     </div>`;
    return HTML;
  }

  function mount(variant) {
    var host = document.getElementById("genesis-listicle");
    if (!host) {
      host = document.createElement("div");
      host.id = "genesis-listicle";
      var me = document.currentScript || document.querySelector('script[src*="genesis-pages/listicle.js"]');
      if (me && me.parentNode) me.parentNode.insertBefore(host, me); else document.body.appendChild(host);
    }
    if (!document.getElementById("gn-fonts")) {
      var lf = document.createElement("link");
      lf.id = "gn-fonts"; lf.rel = "stylesheet";
      lf.href = "https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700;9..40,800&family=Fraunces:opsz,wght@9..144,600;9..144,700&display=swap";
      document.head.appendChild(lf);
    }
    var st = document.createElement("style");
    st.textContent = CSS;
    var root = document.createElement("div");
    root.id = "gn-lst";
    root.setAttribute("data-variant", variant);
    root.innerHTML = render(variant);
    host.innerHTML = "";
    host.appendChild(st);
    host.appendChild(root);

    track("view", variant);
    root.addEventListener("click", function (ev) {
      var a = ev.target.closest && ev.target.closest("[data-gn-cta]");
      if (a) track("click", variant);
    });

    // sticky mobile button appears once the hero scrolls away
    var sticky = root.querySelector("#gn-sticky"), hero = root.querySelector("#gn-hero"), offer = root.querySelector("#gn-offer");
    if ("IntersectionObserver" in window) {
      if (sticky && hero) new IntersectionObserver(function (e) {
        sticky.classList.toggle("show", !e[0].isIntersecting && e[0].boundingClientRect.top < 0);
      }).observe(hero);
      if (offer) {
        var seen = new IntersectionObserver(function (e) {
          if (e[0].isIntersecting) { track("offer", variant); seen.disconnect(); }
        }, { threshold: 0.4 });
        seen.observe(offer);
      }
    } else if (sticky) { sticky.classList.add("show"); }
  }

  function start() { choose(function (variant) { mount(variant); }); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

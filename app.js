"use strict";
// UPL match analysis: vanilla JS, no libraries. Data: data/matches.json, data/<id>.json, data/<id>_replay.json.
// Coordinates in metres, origin at the centre spot, home team attacking left to right; SVG y = -y.

const $ = (s, el = document) => el.querySelector(s);
const tip = $("#tip");
const cache = {};
const getJSON = (u) => (cache[u] = cache[u] || fetch(u).then((r) => r.json()));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = (x) => `${Math.round(100 * x)}%`;
const mmss = (c) => `${Math.floor(c / 60)}:${String(Math.floor(c % 60)).padStart(2, "0")}`;
const MUTED = "#5b6b7c", TEXT = "#1f2a37", GRID = "#e3e9ef", REF = "#8a96a3";
// Light theme: kit colours fill shapes; text uses a darker "ink" shade when the kit is light (yellow on white).
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h) => { const [r, g, b] = rgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
const ink = (h) => lum(h) < 0.62 ? h : `rgb(${rgb(h).map((c) => Math.round(c * 0.62)).join(",")})`;
const textOn = (h) => (lum(h) > 0.55 ? TEXT : "#ffffff");
let INK = {};
const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
const median = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n ? (n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2) : NaN; };

function showTip(e, html) {
  tip.innerHTML = html;
  tip.style.display = "block";
  tip.style.left = Math.min(e.clientX + 14, innerWidth - 280) + "px";
  tip.style.top = e.clientY + 14 + "px";
}
const hideTip = () => (tip.style.display = "none");
document.addEventListener("scroll", hideTip, { passive: true });
function bindTips(root) {
  root.querySelectorAll("[data-tip]").forEach((n) => {
    n.addEventListener("mousemove", (e) => showTip(e, n.dataset.tip));
    n.addEventListener("mouseleave", hideTip);
    n.addEventListener("click", (e) => showTip(e, n.dataset.tip));
  });
}

// ------------------------------------------------------------------ pitch (SVG, metres)
function pitchSVG(L, W, stripes = true, fun = true, linesOnly = false) {
  const s = fun ? 'stroke="#ffffff" stroke-opacity=".95" stroke-width=".45" fill="none" stroke-linecap="round"' : 'stroke="#d9e2ec" stroke-opacity=".8" stroke-width=".3" fill="none"';
  let g = linesOnly ? "" : `<rect x="${-L / 2 - 4}" y="${-W / 2 - 4}" width="${L + 8}" height="${W + 8}" fill="${fun ? "#2f8f4e" : "#0f1923"}" ${fun ? 'rx="3"' : ""}/>`;
  if (!linesOnly) g += `<rect x="${-L / 2 - 2}" y="${-W / 2 - 2}" width="${L + 4}" height="${W + 4}" fill="${fun ? "#3aa35c" : "#1b3a2b"}" rx="${fun ? 1.5 : 0}"/>`;
  if (stripes && !linesOnly) for (let k = 0; k < 12; k += 2) g += `<rect x="${-L / 2 + (k * L) / 12}" y="${-W / 2}" width="${L / 12}" height="${W}" fill="${fun ? "#44b268" : "#1f4231"}"/>`;
  g += `<rect x="${-L / 2}" y="${-W / 2}" width="${L}" height="${W}" ${s}/>`;
  g += `<line x1="0" y1="${-W / 2}" x2="0" y2="${W / 2}" ${s}/><circle cx="0" cy="0" r="9.15" ${s}/>`;
  for (const sg of [-1, 1]) {
    const gx = (sg * L) / 2, bx = sg < 0 ? -L / 2 : L / 2 - 16.5, sx = sg < 0 ? -L / 2 : L / 2 - 5.5, lx = gx - sg * 16.5;
    g += `<rect x="${bx}" y="-20.16" width="16.5" height="40.32" ${s}/><rect x="${sx}" y="-9.16" width="5.5" height="18.32" ${s}/>`;
    g += `<circle cx="${gx - sg * 11}" cy="0" r=".35" fill="#d9e2ec"/>`;
    g += `<path d="M ${lx} -7.31 A 9.15 9.15 0 0 ${sg < 0 ? 1 : 0} ${lx} 7.31" ${s}/>`;
    g += `<rect x="${sg < 0 ? -L / 2 - 1.5 : L / 2}" y="-3.66" width="1.5" height="7.32" ${s}/>`;
  }
  return g;
}
const pitchBox = (L, W) => `viewBox="${-L / 2 - 4} ${-W / 2 - 4} ${L + 8} ${W + 8}"`;
function attackArrow(L, W, name, colour) {
  const y = W / 2 + 2.6;
  return `<line x1="-12" y1="${y}" x2="10" y2="${y}" stroke="${colour}" stroke-width=".5"/>
    <path d="M 10 ${y - 1} L 12.5 ${y} L 10 ${y + 1} z" fill="${colour}"/>
    <text x="-13.5" y="${y + 0.9}" font-size="2.6" font-weight="800" fill="#ffffff" text-anchor="end">${esc(name)} attack</text>`;
}

// ------------------------------------------------------------------ overview
let matches;
async function init() {
  matches = await getJSON("data/matches.json");
  $("#matches").innerHTML = matches.map((m) => `
    <button class="pill" role="tab" data-id="${m.id}" title="${esc(m.teams.home.name)} v ${esc(m.teams.away.name)}, ${esc(m.date)}">
      <span class="dot" style="background:${m.teams.home.colour}"></span>${esc(m.teams.home.short)}
      <span class="sc">${m.score.home}–${m.score.away}</span>${esc(m.teams.away.short)}<span class="dot" style="background:${m.teams.away.colour}"></span>
    </button>`).join("");
  $("#matches").querySelectorAll(".pill").forEach((b) => b.addEventListener("click", () => select(b.dataset.id, true)));
  const row = (lab, f) => `<tr><td>${lab}</td>${matches.map((m) => `<td>${f(m)}</td>`).join("")}</tr>`;
  const both = (m, h, a) => `<b style="color:${ink(m.teams.home.colour)}">${h}</b> · <b style="color:${ink(m.teams.away.colour)}">${a}</b>`;
  $("#compare").innerHTML = `<tr><th></th>${matches.map((m) => `<th>${esc(m.teams.home.short)} v ${esc(m.teams.away.short)}</th>`).join("")}</tr>` +
    row("Score", (m) => both(m, m.score.home, m.score.away)) +
    row("Play in the opponent's third", (m) => both(m, pct(m.territory.home_final || 0), pct(m.territory.away_final || 0))) +
    row("Play into the opponent's box", (m) => both(m, m.box_entries.home, m.box_entries.away)) +
    row("Back of the block, m from own goal", (m) => both(m, m.line.home, m.line.away)) +
    row("Live play seen in wide view", (m) => pct(m.coverage.live_share));
  getJSON("data/cross.json").then((cx) => { if (cx.length) gallery(cx, "#crossgal", null); }).catch(() => {});
  const id = location.hash.slice(1);
  select(matches.some((m) => m.id === id) ? id : "fb-upl-vip-bul", false);
}

let replayStop = null;
async function select(id, scroll) {
  if (replayStop) replayStop();
  if (flowStop) flowStop();
  if (galIO) galIO.disconnect();
  clearInterval(heatTimer);
  if (shapeAnim) { cancelAnimationFrame(shapeAnim); shapeAnim = null; }
  history.replaceState(null, "", "#" + id);
  document.querySelectorAll(".pill").forEach((b) => { b.classList.toggle("on", b.dataset.id === id); b.setAttribute("aria-selected", b.dataset.id === id); });
  const d = await getJSON(`data/${id}.json`);
  renderMatch(d);
  if (scroll) $("#m-top").scrollIntoView({ behavior: RM ? "auto" : "smooth" });
}

// ------------------------------------------------------------------ match page
function statBars(d, col) {
  const L = d.pitch[0], rows = [];
  const add = (lab, h, a, fmt = (x) => x, note = "") => rows.push({ lab, h, a, fmt, note });
  if (d.shots) {
    const sh = (t) => d.shots.filter((x) => x.team === t), on = (t) => sh(t).filter((x) => x.outcome === "goal" || x.outcome.includes("saved")).length;
    add("Shots", sh("home").length, sh("away").length);
    add("Shots on target", on("home"), on("away"));
  }
  add("Play in the opponent's third", d.territory.match.home_final || 0, d.territory.match.away_final || 0, pct);
  add("Times play reached the opponent's box", d.box_entries.home.length, d.box_entries.away.length);
  const lh = (t) => median(d.line.filter((x) => x.team === t).map((x) => x.m));
  add("Defensive line, m from own goal", lh("home"), lh("away"), (x) => `${Math.round(x)} m`);
  add("Team length (outfield)", d.blocks.home.match.length, d.blocks.away.match.length, (x) => `${Math.round(x)} m`);
  add("Team width (outfield)", d.blocks.home.match.width, d.blocks.away.match.width, (x) => `${Math.round(x)} m`);
  return `<div class="statbars">${rows.map((r) => {
    const tot = r.h + r.a || 1;
    return `<div class="sb"><div class="top"><span class="val" style="color:${INK.home}">${r.fmt(r.h)}</span><span class="lab">${r.lab}</span>
      <span class="val r" style="color:${INK.away}">${r.fmt(r.a)}</span></div>
      <div class="bar"><span data-g="${r.h / tot}" style="flex-grow:0.5;background:${col.home}"></span><span data-g="${r.a / tot}" style="flex-grow:0.5;background:${col.away}"></span></div></div>`;
  }).join("")}</div>`;
}

function insightIcon(f) {
  const rules = [[/Final score|goalless/, "⚽"], [/shots/, "🥅"], [/territory/, "🗺️"], [/box/, "🎯"], [/defended deeper/, "🛡️"],
    [/line/, "📉"], [/strongest spell/, "🔥"], [/sent off/, "🟥"]];
  return (rules.find(([re]) => re.test(f)) || [null, "💡"])[1];
}

function growOnView() {
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("in");
    e.target.querySelectorAll("[data-g]").forEach((x) => (x.style.flexGrow = x.dataset.g));
    io.unobserve(e.target);
  }), { threshold: 0.25 });
  document.querySelectorAll("#mom, .statbars").forEach((el) => io.observe(el));
}

let spy = null;
function sectionNav(d) {
  const secs = [["m-top", "Overview"], ["rep", "Replay"], ["mom-s", "Momentum"], ...(d.shots ? [["shots-s", "Shots"]] : []),
    ["setup-s", "Set-up"], ["heat-s", "Where play was"], ["flow-s", "Flow"], ["line-s", "Defensive line"], ["gal-s", "Animations"], ["tl-s", "Key moments"], ["data-s", "Data"]];
  $("#secnav").innerHTML = secs.map(([id, lab]) => `<a href="#${id}" data-s="${id}">${lab}</a>`).join("");
  $("#secnav").querySelectorAll("a").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); document.getElementById(a.dataset.s).scrollIntoView({ behavior: RM ? "auto" : "smooth" });
  }));
  if (spy) spy.disconnect();
  spy = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) $("#secnav").querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.s === e.target.id));
  }), { rootMargin: "-130px 0px -65% 0px" });
  secs.forEach(([id]) => { const el = document.getElementById(id); if (el) spy.observe(el); });
}

function renderMatch(d) {
  const T = d.teams, nm = { home: T.home.name, away: T.away.name }, col = { home: T.home.colour, away: T.away.colour };
  INK = { home: ink(col.home), away: ink(col.away) };
  const ev = [...d.goals.map((g) => `⚽ ${esc(nm[g.team])} ${g.minute}′`), ...d.reds.map((r) => `🟥 ${esc(nm[r.team])} ${r.minute}′`)];
  $("#match").innerHTML = `
  <div class="hero" id="m-top">
    <div class="scoreboard"><div class="comp">${esc(d.competition)} · ${esc(d.venue)} · ${esc(d.date)}</div>
      <div class="row"><span class="team h" style="background:${col.home};color:${textOn(col.home)}">${esc(nm.home)}</span><span class="num">${d.score.home} – ${d.score.away}</span>
      <span class="team a" style="background:${col.away};color:${textOn(col.away)}">${esc(nm.away)}</span></div><div class="events">${ev.join(" · ") || "No goals"}</div></div>
    ${statBars(d, col)}
  </div>
  <section class="card"><h2><span class="ico">💡</span>Key insights</h2><p class="lead">Worded automatically from the measurements on this page.</p>
    <div class="insights">${d.findings.map((f) => `<div class="insight"><span class="ico">${insightIcon(f)}</span><span>${esc(f)}</span></div>`).join("")}</div></section>
  <section class="card" id="rep"><h2><span class="ico">🎬</span>Tracking replay</h2>
    <p class="lead">Every player the TV camera showed, seen from above, twice per second. The spotlight is the part of the pitch on screen; nobody in the dark is tracked. Close-ups and replays are skipped. Tap the pitch to play.</p>
    <canvas id="rc" tabindex="0" aria-label="Top-down tracking replay. Space to play or pause, arrow keys to step."></canvas>
    <div class="controls"><button id="rplay">▶ Play</button><span class="clock" id="rclock">0:00</span>
      <div class="track"><input type="range" id="rslider" min="0" value="0" aria-label="Replay position"><div id="rmarks"></div></div>
      <span class="seg" id="rspeed"><button data-s="1" title="real time">🐢 1×</button><button data-s="4" class="on">🚶 4×</button><button data-s="15">🏃 15×</button><button data-s="60">🚀 60×</button></span></div>
    ${d.goal_moves && d.goal_moves.length ? `<div class="controls buildups"><span class="note">🎥 How the goals came about:</span><span class="jump" id="rbuild">${d.goal_moves.map((g, n) =>
      `<button data-n="${n}" class="bu" style="border-color:${col[g.team]}">⚽ ${esc(T[g.team].short)} ${g.minute}′ build-up</button>`).join("")}</span></div>` : ""}
    <div class="controls"><span class="note">Jump to:</span><span class="jump" id="rjump"></span>
      <label class="tog"><input type="checkbox" id="rtrail" checked> trails</label><label class="tog"><input type="checkbox" id="rview" checked> spotlight</label>
      <span class="kbd"><kbd>Space</kbd> play/pause · <kbd>←</kbd><kbd>→</kbd> step</span></div>
    <div class="legend"><span><i style="background:${col.home}"></i>${esc(nm.home)} →</span><span><i style="background:${col.away}"></i>${esc(nm.away)} ←</span>
      <span><i style="background:${REF}"></i>referees</span><span><i style="background:#fff;box-shadow:0 0 8px 3px rgba(255,240,170,.9)"></i>where the camera pointed (it follows the ball)</span></div>
    <p class="foot" id="rnote">Loading tracking data…</p></section>
  <section class="card" id="mom-s"><h2><span class="ico">📈</span>Who was on top</h2><p class="lead">Bars up: play in ${esc(nm.away)}'s third (${esc(nm.home)} attacking). Bars down: play in ${esc(nm.home)}'s third. Hover or tap for each minute.</p>
    <div id="mom"></div><p class="foot">Share of live play in each attacking third per minute (3-minute smoothing). Minutes with mostly close-ups or replays are left blank.</p></section>
  ${d.shots ? `<section class="card" id="shots-s"><h2><span class="ico">🥅</span>Shots</h2><div id="shots"></div><p class="foot">Shots tagged by hand from the broadcast (this match only). Shots the broadcast did not show may be missing.</p></section>` : ""}
  <section class="card" id="setup-s"><h2><span class="ico">🧩</span>How the teams set up</h2><p class="lead">Each team's block (the area its 10 outfield players covered) and its average positions. Switch to see each team when attacking and when defending.</p>
    <div class="controls"><span class="seg" id="pseg" style="flex-wrap:wrap"><button data-k="match" class="on">Whole match</button><button data-k="1">1st half</button><button data-k="2">2nd half</button>
      <button data-k="h_att">⚔️ ${esc(T.home.short)} attacking</button><button data-k="a_att">⚔️ ${esc(T.away.short)} attacking</button><button data-k="anim">▶ Through the match</button></span></div>
    <div id="pos"></div><div id="shape" style="margin-top:12px"></div>
    <p class="foot">"Attacking" = play in the opponent's half, "defending" = play in the team's own half, judged from where the TV camera pointed (more than 5 m from halfway). Not possession, which is not tracked. Block = median length × width around the team's median centre; positions = places in the team shape, not named players (shaded: 95% uncertainty). Both corrected for players off camera (tested on complete tracking: length within ~2 m, positions median error 3.3 m). The block's centre is not corrected and leans about 4 m towards the play, so in the attacking and defending views blocks sit a little closer to the ball than they really were. Goalkeepers not shown.</p></section>
  <section class="card" id="heat-s"><h2><span class="ico">🔥</span>Where the play was</h2><p class="lead">Where the camera pointed during live play (it follows the ball). Hotter means more time. ${esc(nm.home)} attack left to right.</p>
    <div class="controls"><span class="seg" id="hseg"><button data-k="match" class="on">Whole match</button><button data-k="swipe">↔ Swipe halves</button><button data-k="time">▶ Time-lapse</button></span></div>
    <div id="heat"></div><div id="hctl"></div><h3 style="margin:16px 0 4px;font-size:16px">By third</h3><div id="terr"></div></section>
  <section class="card" id="flow-s"><h2><span class="ico">🌊</span>Flow of play</h2><p class="lead">Each streak drifts the way play usually moved in that part of the pitch: <b style="color:${INK.home}">towards ${esc(nm.away)}'s goal</b> or <b style="color:${INK.away}">towards ${esc(nm.home)}'s goal</b>.</p>
    <div class="controls"><span class="seg" id="fseg"><button data-k="match" class="on">Whole match</button><button data-k="1">1st half</button><button data-k="2">2nd half</button></span></div>
    <canvas id="flowc" style="border-radius:18px;background:#3aa35c;aspect-ratio:104/76" aria-label="Animated flow of play"></canvas>
    <p class="foot">Average movement of the camera's aim point (it follows the ball) in each of 13 × 8 zones, from consecutive live frames; zones with fewer than 15 movements are left still. It shows the usual direction of play, not individual passes.</p></section>
  <section class="card" id="line-s"><h2><span class="ico">🛡️</span>How high each team defended</h2><p class="lead">Back of each team's block, in metres from its own goal (rolling 7 minutes). Hover to compare.</p><div id="line"></div>
    <p class="foot">Back of the block = team centre minus half its length, both corrected for players off camera. Gaps mean too few frames.</p></section>
  <section class="card" id="tl-s"><h2><span class="ico">⏱️</span>Key moments</h2><p class="lead">Goals, red cards, broadcast replays/graphics, and each time play went into a penalty box.</p><div id="tl"></div>
    <div class="controls" style="margin-top:14px"><h3 style="margin:0;font-size:16px;flex:1">🏁 Race to the box</h3><button id="raceb">▶ Replay race</button></div>
    <p class="lead">Running count of times play went into the opponent's box.</p><div id="race"></div></section>
  ${d.gallery && d.gallery.length ? `<section class="card" id="gal-s"><h2><span class="ico">🎞️</span>Animations & graphics</h2>
    <p class="lead">Every animation made for this match. They play as you scroll; tap one to watch it large or download the MP4.</p>
    <div class="controls"><span class="seg" id="gseg" style="flex-wrap:wrap"></span></div><div class="gallery" id="gal"></div></section>` : ""}
  <section class="card" id="data-s"><h2><span class="ico">📊</span>Data behind this match</h2><div class="tiles">
    <div class="tile"><div class="k">Frames analysed (2 per second)</div><div class="v">${d.coverage.match_frames.toLocaleString()}</div></div>
    <div class="tile"><div class="k">Camera matched to the pitch</div><div class="v">${pct(d.coverage.calibrated_share)}</div></div>
    <div class="tile"><div class="k">Live play in wide view</div><div class="v">${pct(d.coverage.live_share)} <small>${d.coverage.live_frames.toLocaleString()} frames</small></div></div>
  </div><p class="foot">The rest is close-ups, replays, graphics or views the software could not match to the pitch.</p></section>`;
  sectionNav(d);
  momentum(d, nm, col);
  if (d.shots) shots(d, nm, col);
  territory(d, nm, col);
  heatmap(d, nm, col);
  lines(d, nm, col);
  positions(d, nm, col, "match");
  $("#pseg").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    $("#pseg").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
    if (shapeAnim) { cancelAnimationFrame(shapeAnim); shapeAnim = null; }
    if (b.dataset.k === "anim") shapeThroughMatch(d, nm, col); else positions(d, nm, col, b.dataset.k);
  }));
  const segWire = (id, fn) => $(id).querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    $(id).querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); fn(b.dataset.k);
  }));
  segWire("#hseg", (k) => heatmap(d, nm, col, k));
  segWire("#fseg", (k) => flow(d, nm, col, k));
  flow(d, nm, col);
  race(d, nm, col);
  if (d.gallery && d.gallery.length) gallery(d.gallery, "#gal", "#gseg");
  growOnView();
  timeline(d, nm, col);
  bindTips($("#match"));
  replay(d, nm, col);
}

const minX = (m) => 50 + (m / 97) * 930;
function minuteAxis(y) {
  return [0, 15, 30, 45, 60, 75, 90].map((m) => `<text x="${minX(m)}" y="${y}" fill="${MUTED}" font-size="13" text-anchor="middle">${m}′</text>`).join("");
}

function momentum(d, nm, col) {
  const H = 280, c = 135;
  let s = `<svg class="chart" viewBox="0 0 1000 ${H}">`;
  s += `<line x1="40" x2="985" y1="${c}" y2="${c}" stroke="${MUTED}" stroke-width="1"/><line x1="${minX(45.5)}" x2="${minX(45.5)}" y1="15" y2="${H - 30}" stroke="${MUTED}" stroke-dasharray="3 4"/>`;
  s += `<text x="${minX(45.5)}" y="12" fill="${MUTED}" font-size="12" text-anchor="middle">HT</text>`;
  for (const [m, v] of d.momentum) {
    const h = Math.abs(v) * 110, up = v >= 0, who = up ? "home" : "away";
    const t = `Minute ${m}: ${v === 0 ? "even" : `play mostly in ${esc(nm[up ? "away" : "home"])}'s third (${esc(nm[who])} attacking)`}`;
    s += `<rect class="gb" style="transform-origin:${up ? "50% 100%" : "50% 0%"};transition-delay:${m * 9}ms" x="${minX(m) - 4.3}" y="${up ? c - h : c}" width="8.6" height="${Math.max(h, 0.5)}" fill="${col[who]}" data-tip="${t}"/>`;
  }
  for (const g of d.goals) {
    const y = g.team === "home" ? 28 : H - 48;
    s += `<circle cx="${minX(g.minute)}" cy="${y}" r="9" fill="#fff" stroke="${col[g.team]}" stroke-width="4" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))" data-tip="Goal ${esc(nm[g.team])} ${g.minute}′"/>`;
    const right = g.minute > 80;
    s += `<text x="${minX(g.minute) + (right ? -14 : 14)}" y="${y + 5}" fill="${TEXT}" font-size="13" font-weight="700" text-anchor="${right ? "end" : "start"}">⚽ ${g.minute}′</text>`;
  }
  for (const r of d.reds) {
    const y = r.team === "home" ? 28 : H - 48;
    s += `<rect x="${minX(r.minute) - 5}" y="${y - 8}" width="10" height="16" fill="#d62728"/><text x="${minX(r.minute) - 10}" y="${y + 5}" fill="${TEXT}" font-size="13" text-anchor="end">Red card ${esc(nm[r.team])} ${r.minute}′</text>`;
  }
  s += `<text x="2" y="40" fill="${INK.home}" font-size="13" font-weight="700">${esc(d.teams.home.short)}</text><text x="2" y="${H - 40}" fill="${INK.away}" font-size="13" font-weight="700">${esc(d.teams.away.short)}</text>`;
  $("#mom").innerHTML = s + minuteAxis(H - 8) + "</svg>";
}

function shots(d, nm, col) {
  const cats = [["goal", "Goal", 1], ["shot on target (saved)", "Saved", 0.8], ["shot blocked", "Blocked", 0.45], ["shot off target", "Off target", 0.25]];
  let html = "";
  for (const t of ["home", "away"]) {
    const sh = d.shots.filter((x) => x.team === t), on = sh.filter((x) => x.outcome === "goal" || x.outcome.includes("saved")).length;
    html += `<div style="display:flex;align-items:center;gap:10px;margin:6px 0"><div style="width:120px;color:${INK[t]};font-weight:800">${esc(nm[t])}<br><span class="note">${sh.length} shots, ${on} on target</span></div><div style="flex:1;display:flex;height:34px">`;
    for (const [k, lab, a] of cats) {
      const n = sh.filter((x) => x.outcome === k).length;
      if (n) html += `<div style="flex:${n};background:${col[t]};opacity:${a};border-right:2px solid #fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:${a > 0.6 ? textOn(col[t]) : TEXT}" title="${lab}">${n} ${lab}</div>`;
    }
    html += `</div></div>`;
  }
  let s = `<svg class="chart" viewBox="0 0 1000 120" style="margin-top:10px"><line x1="40" x2="985" y1="60" y2="60" stroke="${MUTED}"/>`;
  for (const x of d.shots) {
    const y = x.team === "home" ? 35 : 85, on = x.outcome === "goal" || x.outcome.includes("saved");
    s += `<circle cx="${minX(x.minute)}" cy="${y}" r="${x.outcome === "goal" ? 12 : 7}" fill="${on ? col[x.team] : "#ffffff"}" stroke="${col[x.team]}" stroke-width="2.5" data-tip="${esc(nm[x.team])} ${x.minute}′: ${esc(x.outcome)}"/>`;
  }
  $("#shots").innerHTML = html + s + minuteAxis(115) + `</svg><p class="note">Filled = on target (large = goal); open = blocked or off target.</p>`;
}

function territory(d, nm, col) {
  const rows = [["1st half", d.territory["1"]], ["2nd half", d.territory["2"]], ["Match", d.territory.match]];
  $("#terr").innerHTML = rows.map(([lab, t]) => {
    const a = t.away_final || 0, m = t.middle || 0, h = t.home_final || 0;
    const seg = (w, bg, fg, tipx) => `<div data-tip="${tipx}" style="flex:${w};background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px">${w > 0.07 ? pct(w) : ""}</div>`;
    return `<div style="display:flex;align-items:center;gap:10px;margin:8px 0"><div style="width:70px" class="note">${lab}</div><div style="flex:1;display:flex;height:32px;border-radius:6px;overflow:hidden">
      ${seg(a, col.away, textOn(col.away), `${pct(a)} in ${esc(nm.home)}'s third`)}${seg(m, "#e3e9ef", TEXT, `${pct(m)} in the middle third`)}${seg(h, col.home, textOn(col.home), `${pct(h)} in ${esc(nm.away)}'s third`)}</div></div>`;
  }).join("") + `<div class="note" style="display:flex;justify-content:space-between;margin-left:80px"><span>← ${esc(nm.home)}'s third</span><span>${esc(nm.away)}'s third →</span></div>`;
}

const HSTOPS = [[0, [255, 255, 178]], [0.35, [254, 204, 92]], [0.6, [253, 141, 60]], [0.8, [240, 59, 32]], [1, [189, 0, 38]]];
function heatCol(x) {
  for (let i = 1; i < HSTOPS.length; i++) if (x <= HSTOPS[i][0]) {
    const [a, ca] = HSTOPS[i - 1], [b, cb] = HSTOPS[i], f = (x - a) / (b - a);
    return `rgb(${ca.map((c, k) => Math.round(c + f * (cb[k] - c))).join(",")})`;
  }
  return "rgb(189,0,38)";
}
function heatRects(L, W, h) {
  const dx = L / h.nx, dy = W / h.ny;
  let s = "";
  for (let j = 0; j < h.ny; j++) for (let i = 0; i < h.nx; i++) {
    const x = h.v[j * h.nx + i];
    if (x >= 0.06) s += `<rect x="${-L / 2 + i * dx}" y="${-(-W / 2 + (j + 1) * dy)}" width="${dx + 0.05}" height="${dy + 0.05}" fill="${heatCol(x)}"/>`;
  }
  return s;
}
let heatTimer = null;
function heatmap(d, nm, col, mode = "match") {
  const [L, W] = d.pitch;
  clearInterval(heatTimer);
  const defs = `<defs><filter id="hb" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.1"/></filter>
    <clipPath id="hc"><rect x="${-L / 2}" y="${-W / 2}" width="${L}" height="${W}"/></clipPath>
    <clipPath id="hsw"><rect id="hswr" x="0" y="${-W / 2 - 4}" width="${L / 2 + 4}" height="${W + 8}"/></clipPath></defs>`;
  const layer = (h, extra = "") => `<g opacity=".88" filter="url(#hb)" clip-path="url(#hc)" ${extra}>${heatRects(L, W, h)}</g>`;
  const top = `${pitchSVG(L, W, false, true, true)}${attackArrow(L, W, nm.home, col.home)}`;
  const box = $("#heat");
  if (mode === "match") {
    box.innerHTML = `<svg class="chart" ${pitchBox(L, W)}>${defs}${pitchSVG(L, W, false)}${layer(d.heatmap)}${top}</svg>`;
    $("#hctl").innerHTML = "";
  } else if (mode === "swipe") {
    box.innerHTML = `<svg class="chart" ${pitchBox(L, W)}>${defs}${pitchSVG(L, W, false)}${layer(d.heat_halves["1"])}
      <g clip-path="url(#hsw)">${pitchSVG(L, W, false)}${layer(d.heat_halves["2"])}</g>
      <line id="hswl" x1="0" x2="0" y1="${-W / 2 - 3}" y2="${W / 2 + 3}" stroke="#fff" stroke-width=".7"/>
      <text x="${-L / 2 + 1}" y="${-W / 2 - 1}" font-size="2.6" font-weight="800" fill="#fff">◀ 1st half</text>
      <text x="${L / 2 - 1}" y="${-W / 2 - 1}" font-size="2.6" font-weight="800" fill="#fff" text-anchor="end">2nd half ▶</text>${top}</svg>`;
    $("#hctl").innerHTML = `<input type="range" id="hsws" min="0" max="100" value="50" aria-label="Swipe between halves" style="width:100%">`;
    const set = () => { const x = -L / 2 + (L * $("#hsws").value) / 100; $("#hswr").setAttribute("x", x); $("#hswr").setAttribute("width", L / 2 + 4 - x);
      $("#hswl").setAttribute("x1", x); $("#hswl").setAttribute("x2", x); };
    $("#hsws").oninput = set; set();
  } else {
    const T = d.heat_time;
    let k = 0;
    const show = () => {
      const h = T[k];
      box.innerHTML = `<svg class="chart" ${pitchBox(L, W)}>${defs}${pitchSVG(L, W, false)}${layer(h)}${top}
        <text x="0" y="${-W / 2 - 1}" font-size="3" font-weight="800" fill="#fff" text-anchor="middle">⏱ minutes ${h.from}–${h.to}</text></svg>`;
      $("#hcl").textContent = `${h.from}–${h.to}′`;
      $("#hbar").style.width = `${(100 * (k + 1)) / T.length}%`;
    };
    $("#hctl").innerHTML = `<div class="controls"><button id="hplay">❚❚ Pause</button><span class="clock" id="hcl"></span>
      <div style="flex:1;height:8px;background:var(--soft);border-radius:99px;overflow:hidden"><div id="hbar" style="height:100%;background:var(--green);width:0"></div></div></div>`;
    let on = true;
    const step = () => { show(); k = (k + 1) % T.length; };
    step();
    heatTimer = setInterval(() => on && step(), 900);
    $("#hplay").onclick = () => { on = !on; $("#hplay").textContent = on ? "❚❚ Pause" : "▶ Play"; };
  }
}

// ---------- gallery of animations and graphics (lazy videos that play in view, lightbox, download)
let galIO = null;
function card(it) {
  const media = it.type === "video"
    ? `<video muted loop playsinline preload="none" poster="${it.poster}" data-src="${it.src}"></video>`
    : `<img loading="lazy" src="${it.src}" alt="${esc(it.title)}">`;
  return `<figure class="gcard" data-group="${esc(it.group || "")}" tabindex="0">${media}
    <figcaption><b>${esc(it.title)}</b><span>${esc(it.caption)}</span>
    ${it.type === "video" ? `<a class="dl" href="${it.src}" download onclick="event.stopPropagation()">⬇ MP4</a>` : `<a class="dl" href="${it.src}" download onclick="event.stopPropagation()">⬇ Image</a>`}</figcaption></figure>`;
}
function gallery(items, gridSel, segSel) {
  const groups = ["All", ...new Set(items.map((x) => x.group).filter(Boolean))];
  if (segSel) {
    $(segSel).innerHTML = groups.map((g, k) => `<button data-g="${esc(g)}" class="${k ? "" : "on"}">${esc(g)}</button>`).join("");
    $(segSel).querySelectorAll("button").forEach((b) => (b.onclick = () => {
      $(segSel).querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
      $(gridSel).querySelectorAll(".gcard").forEach((c) => (c.style.display = b.dataset.g === "All" || c.dataset.group === b.dataset.g ? "" : "none"));
    }));
  }
  $(gridSel).innerHTML = items.map(card).join("");
  if (galIO) galIO.disconnect();
  galIO = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target.querySelector("video");
    if (!v) return;
    if (e.isIntersecting && !RM) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause();
  }), { threshold: 0.5 });
  $(gridSel).querySelectorAll(".gcard").forEach((c, k) => {
    galIO.observe(c);
    const open = () => lightbox(items[k]);
    c.addEventListener("click", open);
    c.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); });
  });
}
function lightbox(it) {
  const box = document.createElement("div");
  box.className = "lightbox";
  box.innerHTML = `<div class="lb-in">${it.type === "video" ? `<video src="${it.src}" controls autoplay loop playsinline muted></video>` : `<img src="${it.src}" alt="${esc(it.title)}">`}
    <div class="lb-cap"><b>${esc(it.title)}</b> ${esc(it.caption)} <a href="${it.src}" download>Download</a></div>
    <button class="lb-x" aria-label="Close">✕</button></div>`;
  const close = () => { box.remove(); document.removeEventListener("keydown", esc_); };
  const esc_ = (e) => { if (e.key === "Escape") close(); };
  box.addEventListener("click", (e) => { if (e.target === box || e.target.classList.contains("lb-x")) close(); });
  document.addEventListener("keydown", esc_);
  document.body.appendChild(box);
}

// ---------- flow of play (particles following the average camera movement per zone)
let flowStop = null;
function flow(d, nm, col, key = "match") {
  if (flowStop) flowStop();
  if (galIO) galIO.disconnect();
  const [L, W] = d.pitch, { nx, ny } = d.flow, cells = d.flow.cells[key];
  const cv = $("#flowc"), ctx = cv.getContext("2d"), PAD = 4;
  const w = cv.clientWidth || 800, dpr = devicePixelRatio || 1, sc = w / (L + 2 * PAD), h = (W + 2 * PAD) * sc;
  cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + "px"; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const trail = document.createElement("canvas"); trail.width = cv.width; trail.height = cv.height;
  const tc = trail.getContext("2d"); tc.setTransform(dpr, 0, 0, dpr, 0, 0);
  const X = (x) => (x + L / 2 + PAD) * sc, Y = (y) => (W / 2 + PAD - y) * sc;
  const vmax = Math.max(...cells.map((c) => Math.hypot(c[0], c[1]))) || 1;
  const field = (x, y) => {                                           // bilinear interpolation of the zone vectors
    const fx = ((x + L / 2) / L) * nx - 0.5, fy = ((y + W / 2) / W) * ny - 0.5;
    const i0 = Math.max(0, Math.min(nx - 1, Math.floor(fx))), j0 = Math.max(0, Math.min(ny - 1, Math.floor(fy)));
    const i1 = Math.min(nx - 1, i0 + 1), j1 = Math.min(ny - 1, j0 + 1), u = Math.max(0, Math.min(1, fx - i0)), v = Math.max(0, Math.min(1, fy - j0));
    const g = (i, j) => cells[j * nx + i];
    const mix = (k) => (1 - u) * (1 - v) * g(i0, j0)[k] + u * (1 - v) * g(i1, j0)[k] + (1 - u) * v * g(i0, j1)[k] + u * v * g(i1, j1)[k];
    return [mix(0) / vmax, mix(1) / vmax];
  };
  const bg = new Image();
  bg.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" ${pitchBox(L, W)}>${pitchSVG(L, W)}</svg>`);
  const N = RM ? 0 : Math.round(700 * (w / 1000) + 200);
  const rnd = () => [(Math.random() - 0.5) * L, (Math.random() - 0.5) * W, 40 + Math.random() * 80];
  const P = Array.from({ length: N }, rnd);
  let raf = null, visible = true;
  const tick = () => {
    tc.save(); tc.globalCompositeOperation = "destination-out"; tc.fillStyle = "rgba(0,0,0,0.07)"; tc.fillRect(0, 0, w, h); tc.restore();
    tc.lineWidth = Math.max(1.2, sc * 0.25); tc.lineCap = "round";
    for (const p of P) {
      const [u, v] = field(p[0], p[1]), sp = Math.hypot(u, v);
      const nx2 = p[0] + u * 0.9, ny2 = p[1] + v * 0.9;
      if (sp > 0.04) {
        tc.strokeStyle = u >= 0 ? col.home : col.away; tc.globalAlpha = Math.min(1, 0.35 + sp);
        tc.beginPath(); tc.moveTo(X(p[0]), Y(p[1])); tc.lineTo(X(nx2), Y(ny2)); tc.stroke();
      }
      p[0] = nx2; p[1] = ny2; p[2]--;
      if (p[2] <= 0 || sp < 0.02 || Math.abs(p[0]) > L / 2 || Math.abs(p[1]) > W / 2) Object.assign(p, rnd());
    }
    tc.globalAlpha = 1;
    ctx.clearRect(0, 0, w, h); if (bg.complete) ctx.drawImage(bg, 0, 0, w, h); ctx.drawImage(trail, 0, 0, w, h);
    if (visible) raf = requestAnimationFrame(tick);
  };
  const drawArrows = () => {                                          // reduced motion: static arrows per zone
    ctx.drawImage(bg, 0, 0, w, h);
    cells.forEach((c, k) => {
      const i = k % nx, j = Math.floor(k / nx), x = -L / 2 + (i + 0.5) * (L / nx), y = -W / 2 + (j + 0.5) * (W / ny);
      const u = c[0] / vmax, v = c[1] / vmax; if (Math.hypot(u, v) < 0.05) return;
      ctx.strokeStyle = u >= 0 ? col.home : col.away; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X(x - 3 * u), Y(y - 3 * v)); ctx.lineTo(X(x + 3 * u), Y(y + 3 * v)); ctx.stroke();
    });
  };
  bg.onload = () => (RM ? drawArrows() : (raf = requestAnimationFrame(tick)));
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !RM && bg.complete) { cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); } });
  io.observe(cv);
  flowStop = () => { cancelAnimationFrame(raf); io.disconnect(); };
}

// ---------- box entries race (cumulative, gganimate-style)
function race(d, nm, col) {
  const X = (m) => 50 + (m / 97) * 900, maxN = Math.max(d.box_entries.home.length, d.box_entries.away.length, 1);
  const Y = (n) => 190 - (n / maxN) * 170;
  const path = (t) => { let n = 0, p = `M ${X(0)} ${Y(0)}`; for (const m of [...d.box_entries[t]].sort((a, b) => a - b)) { p += ` H ${X(m)} V ${Y(++n)}`; } return p + ` H ${X(95)}`; };
  let s = `<svg class="chart" viewBox="0 0 1000 220"><defs><clipPath id="rcp"><rect id="rcr" x="0" y="0" width="${X(95)}" height="220"/></clipPath></defs>`;
  s += `<line x1="50" x2="950" y1="190" y2="190" stroke="${GRID}"/><g clip-path="url(#rcp)">`;
  for (const t of ["home", "away"]) s += `<path d="${path(t)}" fill="none" stroke="${col[t]}" stroke-width="5" stroke-linejoin="round"/>`;
  s += `</g>`;
  for (const t of ["home", "away"]) s += `<text id="rl-${t}" x="${X(95) + 6}" y="${Y(d.box_entries[t].length) + 5}" fill="${INK[t]}" font-size="15" font-weight="800">${esc(d.teams[t].short)} ${d.box_entries[t].length}</text>`;
  s += [0, 15, 30, 45, 60, 75, 90].map((m) => `<text x="${X(m)}" y="210" fill="${MUTED}" font-size="12" text-anchor="middle">${m}′</text>`).join("");
  $("#race").innerHTML = s + `<text id="rmin" x="60" y="30" fill="${TEXT}" font-size="22" font-weight="800" font-family="Fredoka, sans-serif"></text></svg>`;
  const run = () => {
    if (RM) return;
    const t0 = performance.now(), dur = 4500;
    const f = () => {
      const u = Math.min(1, (performance.now() - t0) / dur), m = u * 95;
      $("#rcr").setAttribute("width", X(m));
      for (const t of ["home", "away"]) {
        const n = d.box_entries[t].filter((x) => x <= m).length;
        const el = $(`#rl-${t}`); el.setAttribute("x", X(m) + 6); el.setAttribute("y", Y(n) + 5); el.textContent = `${d.teams[t].short} ${n}`;
      }
      $("#rmin").textContent = u < 1 ? `${Math.round(m)}′` : "";
      if (u < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  };
  $("#raceb").onclick = run;
  const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.5 });
  io.observe($("#race"));
}

// ---------- team blocks breathing through the match (15-minute periods, tweened)
let shapeAnim = null;
function shapeThroughMatch(d, nm, col) {
  if (shapeAnim) { cancelAnimationFrame(shapeAnim); shapeAnim = null; }
  const [L, W] = d.pitch, P = d.blocks_15.filter((r) => r.home && r.away);
  const seg = 1600, t0 = performance.now();
  const lerp = (a, b, u) => a + (b - a) * u, ease = (u) => u * u * (3 - 2 * u);
  const frame = () => {
    const now = performance.now(), e = Math.max(0, (now - t0) / seg), k = Math.min(Math.floor(e), P.length - 1), u = ease(Math.min(1, Math.max(0, (e - k) * 1.6)));
    const A = P[Math.max(0, k - 1)], B = P[k];
    let s = `<svg class="chart" ${pitchBox(L, W)}>${pitchSVG(L, W)}`;
    for (const t of ["away", "home"]) {
      const a = A[t], b = B[t], g = (q) => lerp(a[q], b[q], k === 0 ? 1 : u);
      const cx = g("cx"), cy = g("cy"), ln = g("length"), wd = g("width");
      s += `<rect x="${cx - ln / 2}" y="${-(cy + wd / 2)}" width="${ln}" height="${wd}" rx="2" fill="${col[t]}" fill-opacity=".3" stroke="${col[t]}" stroke-width=".6"/>
        <circle cx="${cx}" cy="${-cy}" r="1.6" fill="${col[t]}" stroke="#fff" stroke-width=".4"/>
        <text x="${cx}" y="${t === "home" ? -(cy + wd / 2) - 1.2 : -(cy - wd / 2) + 3.2}" font-size="2.3" font-weight="800" fill="#fff" text-anchor="middle">${esc(d.teams[t].short)} ${Math.round(ln)}×${Math.round(wd)} m</text>`;
    }
    s += `<text x="0" y="${-W / 2 - 1}" font-size="3.2" font-weight="800" fill="#fff" text-anchor="middle">⏱ ${B.label}</text>`;
    $("#pos").innerHTML = s + attackArrow(L, W, nm.home, col.home) + "</svg>";
    $("#shape").innerHTML = `<div class="note">Team blocks every 15 minutes (median, corrected for players off camera). The dot is each team's centre.</div>`;
    if (e < P.length + 0.6) shapeAnim = requestAnimationFrame(frame); else shapeAnim = null;
  };
  shapeAnim = requestAnimationFrame(frame);
}

function lines(d, nm, col) {
  const X = (m) => 50 + (m / 100) * 900, Y = (v) => 250 - (v / 60) * 230;
  let s = `<svg class="chart" viewBox="0 0 1000 285">`;
  for (const v of [0, 20, 40, 60]) s += `<line x1="50" x2="950" y1="${Y(v)}" y2="${Y(v)}" stroke="${GRID}"/><text x="42" y="${Y(v) + 4}" fill="${MUTED}" font-size="12" text-anchor="end">${v} m</text>`;
  s += `<line x1="${X(45)}" x2="${X(45)}" y1="10" y2="250" stroke="${MUTED}" stroke-dasharray="3 4"/>`;
  for (const g of d.goals) s += `<line x1="${X(g.minute - 0.5)}" x2="${X(g.minute - 0.5)}" y1="10" y2="250" stroke="${col[g.team]}" stroke-dasharray="5 4"/><text x="${X(g.minute) + 3}" y="22" fill="${TEXT}" font-size="12" font-weight="700">GOAL ${esc(d.teams[g.team].short)}</text>`;
  for (const t of ["home", "away"]) for (const h of [1, 2]) {
    const p = d.line.filter((r) => r.team === t && r.half === h);
    if (p.length) s += `<polyline fill="none" stroke="${col[t]}" stroke-width="3.5" points="${p.map((r) => `${X(r.min)},${Y(r.m)}`).join(" ")}"/>`;
  }
  for (const t of ["home", "away"]) {
    const p = d.line.filter((r) => r.team === t), last = p[p.length - 1];
    if (last) s += `<text x="${X(last.min) + 6}" y="${Y(last.m) + 4}" fill="${INK[t]}" font-size="13" font-weight="700">${esc(d.teams[t].short)}</text>`;
  }
  s += `<line id="lcur" x1="0" x2="0" y1="10" y2="250" stroke="${TEXT}" stroke-opacity=".35" visibility="hidden"/><rect id="lhit" x="50" y="10" width="900" height="240" fill="transparent"/>`;
  $("#line").innerHTML = s + [0, 15, 30, 45, 60, 75, 90].map((m) => `<text x="${X(m)}" y="275" fill="${MUTED}" font-size="13" text-anchor="middle">${m}′</text>`).join("") + "</svg>";
  const svg = $("#line svg"), hit = $("#lhit"), cur = $("#lcur");
  hit.addEventListener("mousemove", (e) => {
    const r = svg.getBoundingClientRect(), m = (((e.clientX - r.left) / r.width) * 1000 - 50) / 9;
    const near = (t) => d.line.filter((x) => x.team === t).reduce((b, x) => (Math.abs(x.min - m) < Math.abs(b.min - m) ? x : b), { min: 1e9 });
    const h = near("home"), a = near("away");
    cur.setAttribute("x1", X(m)); cur.setAttribute("x2", X(m)); cur.setAttribute("visibility", "visible");
    const fmt = (t, x) => Math.abs(x.min - m) < 2 ? `<b style="color:${col[t]}">${esc(nm[t])}</b>: ${x.m} m` : `<b style="color:${col[t]}">${esc(nm[t])}</b>: no data`;
    showTip(e, `Minute ${Math.round(m)}<br>${fmt("home", h)}<br>${fmt("away", a)}`);
  });
  hit.addEventListener("mouseleave", () => { hideTip(); cur.setAttribute("visibility", "hidden"); });
}

function positions(d, nm, col, key) {
  const [L, W] = d.pitch;
  const pick = (t) => key === "h_att" ? (t === "home" ? "att" : "def") : key === "a_att" ? (t === "home" ? "def" : "att") : key;
  const role = (t) => ({ att: "attacking", def: "defending" }[pick(t)] || "");
  let s = `<svg class="chart" ${pitchBox(L, W)}>${pitchSVG(L, W)}`;
  const order = key === "a_att" ? ["home", "away"] : ["away", "home"];          // attacking team drawn on top
  for (const t of order) {
    const b = d.blocks[t][pick(t)];
    if (b) s += `<rect x="${b.cx - b.length / 2}" y="${-(b.cy + b.width / 2)}" width="${b.length}" height="${b.width}" rx="2"
      fill="${col[t]}" fill-opacity=".2" stroke="${col[t]}" stroke-width=".5" stroke-dasharray="1.6 1"
      data-tip="${esc(nm[t])} ${role(t)} block: ${b.length} m long, ${b.width} m wide"/>`;
  }
  for (const t of order) {
    const p = d.positions[t][pick(t)];
    if (!p) continue;
    p.pos.forEach(([x, y], i) => {
      const [a, bb, ang] = p.ellipse[i];
      s += `<ellipse cx="${x}" cy="${-y}" rx="${a}" ry="${bb}" transform="rotate(${-ang} ${x} ${-y})" fill="${col[t]}" opacity=".25"/>`;
    });
    const sgn = t === "home" ? 1 : -1;
    p.pos.forEach(([x, y], i) => {
      const fromGoal = (sgn * x + L / 2).toFixed(0), unc = Math.max(...p.ellipse[i].slice(0, 2)).toFixed(0);
      s += `<circle cx="${x}" cy="${-y}" r="1.8" fill="${col[t]}" stroke="#ffffff" stroke-width=".45" data-tip="${esc(nm[t])}${role(t) ? " (" + role(t) + ")" : ""}: ${fromGoal} m from own goal (±${unc} m)"/>`;
    });
  }
  $("#pos").innerHTML = s + attackArrow(L, W, nm.home, col.home) + "</svg>";
  let h = '<div class="tiles" style="grid-template-columns:1fr 1fr">';
  for (const t of ["home", "away"]) {
    const b = d.blocks[t][pick(t)], sgn = t === "home" ? 1 : -1;
    if (!b) continue;
    const back = sgn * b.cx - b.length / 2 + L / 2;
    h += `<div class="tile"><div class="k" style="color:${INK[t]}">${esc(nm[t])}${role(t) ? " · " + role(t) : ""}</div>
      <div class="v">${b.length} <small>m long</small> &nbsp;${b.width} <small>m wide</small></div>
      <div class="note">back of the block ${back.toFixed(0)} m from own goal · ${b.frames.toLocaleString()} frames</div></div>`;
  }
  $("#shape").innerHTML = h + "</div>";
  bindTips($("#pos"));
}

function timeline(d, nm, col) {
  let s = `<svg class="chart" viewBox="0 0 1000 160"><line x1="40" x2="985" y1="75" y2="75" stroke="${MUTED}"/><line x1="${minX(45.5)}" x2="${minX(45.5)}" y1="10" y2="140" stroke="${MUTED}" stroke-dasharray="3 4"/>`;
  const jit = (i) => ((i * 7) % 5) - 2;
  for (const [t, y] of [["home", 40], ["away", 110]]) d.box_entries[t].forEach((m, i) => {
    s += `<circle cx="${minX(m) + jit(i)}" cy="${y + jit(i * 3) * 3}" r="5" fill="${col[t]}" opacity=".85" data-tip="${m}′: play went into ${esc(nm[t === "home" ? "away" : "home"])}'s box"/>`;
  });
  for (const m of d.replays) s += `<line x1="${minX(m)}" x2="${minX(m)}" y1="64" y2="86" stroke="${TEXT}" stroke-width="2.5" data-tip="${m}′: broadcast replay or graphic"/>`;
  for (const g of d.goals) s += `<circle cx="${minX(g.minute)}" cy="${g.team === "home" ? 40 : 110}" r="11" fill="#fff" stroke="${col[g.team]}" stroke-width="4" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.35))" data-tip="Goal ${esc(nm[g.team])} ${g.minute}′"/>`;
  for (const r of d.reds) s += `<rect x="${minX(r.minute) - 5}" y="${(r.team === "home" ? 40 : 110) - 8}" width="10" height="16" fill="#d62728" data-tip="Red card ${esc(nm[r.team])} ${r.minute}′"/>`;
  s += `<text x="2" y="44" fill="${INK.home}" font-size="13" font-weight="700">${esc(d.teams.home.short)}</text><text x="2" y="114" fill="${INK.away}" font-size="13" font-weight="700">${esc(d.teams.away.short)}</text>`;
  $("#tl").innerHTML = s + minuteAxis(156) + `</svg><div class="legend"><span><i style="background:${col.home}"></i>${esc(nm.home)} in the box</span><span><i style="background:${col.away}"></i>${esc(nm.away)} in the box</span><span>│ replay or broadcast graphic</span></div>`;
}

// ------------------------------------------------------------------ tracking replay (canvas)
async function replay(d, nm, col) {
  const rep = await getJSON(`data/${d.id}_replay.json`), F = rep.frames, N = F.length;
  const cv = $("#rc"), ctx = cv.getContext("2d"), [L, W] = d.pitch, PAD = 4;
  const colour = [col.home, col.away, REF];
  let k = 0, playing = false, speed = 4, last = null, raf = null, bg = null, sc = 1;
  const slider = $("#rslider");
  slider.max = N - 1;
  $("#rnote").textContent = `${N.toLocaleString()} live frames. The replay jumps straight over close-ups, replays and stoppages, so the clock can skip ahead.`;

  function resize() {
    const w = cv.clientWidth || 800, dpr = window.devicePixelRatio || 1;
    sc = w / (L + 2 * PAD);
    cv.width = w * dpr; cv.height = (W + 2 * PAD) * sc * dpr; cv.style.height = (W + 2 * PAD) * sc + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const img = new Image();
    img.onload = () => { bg = img; draw(); };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${(W + 2 * PAD) * sc}" ${pitchBox(L, W)}>${pitchSVG(L, W, true, true)}</svg>`);
  }
  const X = (x) => (x / 10 + L / 2 + PAD) * sc, Y = (y) => (W / 2 + PAD - y / 10) * sc;
  const players = (f) => { const o = new Map(), p = f.p; for (let i = 0; i < p.length; i += 4) o.set(p[i + 1], [p[i], p[i + 2], p[i + 3]]); return o; };

  const goalAt = d.goals.map((g) => { const [mm, ss] = (g.clock || `${g.minute - 1}:00`).split(":").map(Number); return { c: mm * 60 + ss, g }; });
  let build = null;                                                   // {start, end, team, minute} while watching a build-up
  function token(x, y, r, c) {
    ctx.beginPath(); ctx.ellipse(x + r * 0.25, y + r * 0.55, r * 0.95, r * 0.5, 0, 0, 2 * Math.PI);
    ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.fill();                                     // shadow on the grass
    const gr = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, "rgba(255,255,255,0.85)"); gr.addColorStop(0.28, c); gr.addColorStop(1, c);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fillStyle = gr; ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.22); ctx.strokeStyle = "#ffffff"; ctx.stroke();
  }
  function draw(now) {
    if (!bg) return;
    const i = Math.min(Math.floor(k), N - 1), f = F[i], g = F[Math.min(i + 1, N - 1)], u = k - i;
    const smooth = g.c - f.c <= 1.5 && g.c >= f.c, w = cv.clientWidth, h = (W + 2 * PAD) * sc;
    ctx.drawImage(bg, 0, 0, w, h);
    if ($("#rview").checked && f.v.length >= 6) {               // spotlight: dim everything the camera did not show
      ctx.beginPath(); ctx.rect(0, 0, w, h);
      for (let j = 0; j < f.v.length; j += 2) (j ? ctx.lineTo : ctx.moveTo).call(ctx, X(f.v[j]), Y(f.v[j + 1]));
      ctx.closePath(); ctx.fillStyle = "rgba(4,12,20,0.55)"; ctx.fill("evenodd");
      ctx.beginPath();
      for (let j = 0; j < f.v.length; j += 2) (j ? ctx.lineTo : ctx.moveTo).call(ctx, X(f.v[j]), Y(f.v[j + 1]));
      ctx.closePath(); ctx.setLineDash([6, 6]); ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 1.5; ctx.stroke(); ctx.setLineDash([]);
    }
    const A = players(f), B = smooth ? players(g) : new Map();
    if ($("#rtrail").checked) {
      ctx.lineCap = "round";
      for (const [id, [t]] of A) {
        const pts = [];
        for (let j = i; j >= Math.max(0, i - 6); j--) {
          if (j < i && F[j + 1].c - F[j].c > 1.5) break;
          const q = players(F[j]).get(id); if (!q) break; pts.push(q);
        }
        for (let n = 1; n < pts.length; n++) {                   // comet tails that fade out
          ctx.strokeStyle = colour[t]; ctx.globalAlpha = 0.5 * (1 - n / pts.length); ctx.lineWidth = Math.max(2, 0.7 * sc) * (1 - n / (pts.length + 1));
          ctx.beginPath(); ctx.moveTo(X(pts[n - 1][1]), Y(pts[n - 1][2])); ctx.lineTo(X(pts[n][1]), Y(pts[n][2])); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    if (build && i >= build.start && i <= build.end + 1) {             // route of the move (camera aim ~ ball)
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath();
      for (let j = build.start; j <= Math.min(i, build.end); j++) (j === build.start ? ctx.moveTo : ctx.lineTo).call(ctx, X(F[j].a[0]), Y(F[j].a[1]));
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = Math.max(6, sc * 1.4); ctx.stroke();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = Math.max(2.5, sc * 0.45); ctx.setLineDash([sc * 1.2, sc * 0.9]); ctx.stroke(); ctx.setLineDash([]);
      for (let j = build.start; j <= Math.min(i, build.end); j += 10) {   // a dot every 5 seconds
        ctx.beginPath(); ctx.arc(X(F[j].a[0]), Y(F[j].a[1]), Math.max(3, sc * 0.5), 0, 2 * Math.PI); ctx.fillStyle = "#fff"; ctx.fill();
      }
      const s0 = F[build.start];
      ctx.font = `800 ${Math.max(12, w / 70)}px Nunito, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "bottom";
      ctx.fillStyle = "#ffffff"; ctx.fillText("▶ move starts", X(s0.a[0]), Y(s0.a[1]) - sc * 1.5);
      const left = Math.max(0, F[build.end].c - f.c);
      ctx.textAlign = "right"; ctx.textBaseline = "top"; ctx.font = `800 ${Math.max(14, w / 45)}px Fredoka, sans-serif`;
      ctx.fillStyle = "#fff"; ctx.fillText(i >= build.end ? "⚽ GOAL" : `−0:${String(Math.round(left)).padStart(2, "0")} to the goal`, w - 16, 14);
      if (i >= build.end) {
        const e = F[build.end];
        ctx.beginPath(); ctx.arc(X(e.a[0]), Y(e.a[1]), sc * 3, 0, 2 * Math.PI); ctx.strokeStyle = "#fff"; ctx.lineWidth = 3; ctx.stroke();
        ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.font = `800 ${Math.max(12, w / 70)}px Nunito, sans-serif`;
        ctx.fillText("camera cuts away: goal", X(e.a[0]) - (e.a[0] > 0 ? sc * 8 : -sc * 8), Y(e.a[1]) + sc * 3.4);
      }
    }
    const r = Math.max(5, 1.05 * sc), list = [];
    for (const [id, [t, x, y]] of A) {
      const q = B.get(id);
      list.push([t, q ? x + u * (q[1] - x) : x, q ? y + u * (q[2] - y) : y]);
    }
    const att = build ? (build.team === "home" ? 0 : 1) : -1;
    list.sort((a, b) => b[2] - a[2]).forEach(([t, x, y]) => token(X(x), Y(y), t === 2 ? r * 0.8 : att < 0 || t === att ? r * (att < 0 ? 1 : 1.15) : r * 0.85, colour[t]));
    const ax = smooth ? f.a[0] + u * (g.a[0] - f.a[0]) : f.a[0], ay = smooth ? f.a[1] + u * (g.a[1] - f.a[1]) : f.a[1];
    const pulse = RM ? 1 : 1 + 0.25 * Math.sin((now || performance.now()) / 180);
    const gl = ctx.createRadialGradient(X(ax), Y(ay), 0, X(ax), Y(ay), r * 2.6 * pulse);
    gl.addColorStop(0, "rgba(255,245,190,0.9)"); gl.addColorStop(1, "rgba(255,245,190,0)");
    ctx.beginPath(); ctx.arc(X(ax), Y(ay), r * 2.6 * pulse, 0, 2 * Math.PI); ctx.fillStyle = gl; ctx.fill();
    ctx.beginPath(); ctx.arc(X(ax), Y(ay), r * 0.55, 0, 2 * Math.PI); ctx.fillStyle = "#ffffff"; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = "#222"; ctx.stroke();
    const goal = goalAt.find((x) => f.c >= x.c - 5 && f.c <= x.c + 25);       // goal pop-up
    if (goal) {
      const tt = (now || performance.now()) / 1000, bounce = RM ? 1 : 1 + 0.06 * Math.sin(tt * 8), fs = Math.max(22, w / 16) * bounce;
      ctx.save(); ctx.translate(w / 2, h * 0.2); ctx.rotate(-0.05);
      ctx.font = `800 ${fs}px Fredoka, "Trebuchet MS", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const txt = `GOAL! ${d.teams[goal.g.team].name} ${goal.g.minute}′`, tw = ctx.measureText(txt).width;
      ctx.fillStyle = colour[goal.g.team === "home" ? 0 : 1];
      ctx.beginPath(); ctx.roundRect(-tw / 2 - 22, -fs * 0.75, tw + 44, fs * 1.5, fs * 0.5); ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = "#fff"; ctx.stroke();
      ctx.fillStyle = textOn(colour[goal.g.team === "home" ? 0 : 1]); ctx.fillText(txt, 0, 2); ctx.restore();
    }
    const sc0 = { home: 0, away: 0 };                                       // live score overlay
    goalAt.forEach((x) => { if (f.c >= x.c) sc0[x.g.team]++; });
    const lab = `${d.teams.home.short} ${sc0.home}–${sc0.away} ${d.teams.away.short}  ·  ${f.h === 1 ? "1st" : "2nd"} half  ·  ${mmss(f.c)}`;
    ctx.font = `700 ${Math.max(12, w / 60)}px Nunito, sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const lw = ctx.measureText(lab).width, bh = Math.max(22, w / 34);
    ctx.fillStyle = "rgba(31,42,55,0.82)"; ctx.beginPath(); ctx.roundRect(12, 10, lw + 22, bh, bh / 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(lab, 23, 10 + bh / 2);
    const nIn = A.size, nt = `${nIn} in view`;
    const nw = ctx.measureText(nt).width;
    ctx.fillStyle = "rgba(31,42,55,0.65)"; ctx.beginPath(); ctx.roundRect(w - nw - 34, h - bh - 10, nw + 22, bh, bh / 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(nt, w - nw - 23, h - 10 - bh / 2);
    $("#rclock").textContent = mmss(f.c);
    slider.value = i;
  }
  function tick(ts) {
    if (!playing) return;
    if (last != null) {
      k += ((ts - last) / 1000) * rep.fps * speed;
      if (build && k >= build.end) { k = build.end; setPlay(false); }
      if (k >= N - 1) { k = N - 1; setPlay(false); }
    }
    last = ts; draw(ts); raf = requestAnimationFrame(tick);
  }
  function setPlay(p) {
    playing = p; $("#rplay").textContent = p ? "❚❚ Pause" : "▶ Play"; last = null;
    if (p) raf = requestAnimationFrame(tick); else cancelAnimationFrame(raf);
  }
  $("#rplay").onclick = () => setPlay(!playing);
  slider.oninput = () => { k = +slider.value; if (build && (k < build.start || k > build.end)) build = null; draw(); };
  $("#rspeed").querySelectorAll("button").forEach((b) => (b.onclick = () => {
    speed = +b.dataset.s; $("#rspeed").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b));
  }));
  $("#rtrail").onchange = draw; $("#rview").onchange = draw;
  const go = (c, h) => { build = null; const j = F.findIndex((f) => f.c >= c && (!h || f.h === h)); if (j >= 0) { k = j; draw(); } };
  document.querySelectorAll("#rbuild .bu").forEach((b) => (b.onclick = () => {
    const g = d.goal_moves[+b.dataset.n];
    build = g; k = g.start; speed = 1;
    $("#rspeed").querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.dataset.s === "1"));
    $("#rnote").textContent = g.seconds < 10
      ? `Only ${g.seconds} s of live wide play before this goal: the broadcast showed little of the move.`
      : `The ${g.seconds} s of live play before the goal, at real speed. The white route is where the camera pointed (it follows the ball), with a dot every 5 s.`;
    cv.scrollIntoView({ behavior: RM ? "auto" : "smooth", block: "center" });
    draw(); setPlay(true);
  }));
  const jumps = [["Kick-off", 0, 1], ["2nd half", 45 * 60, 2],
    ...d.goals.map((g) => [`Goal ${d.teams[g.team].short} ${g.minute}′`, (g.minute - 1) * 60 - 40, null])];
  $("#rjump").innerHTML = jumps.map((j, n) => `<button data-n="${n}">${esc(j[0])}</button>`).join("");
  $("#rjump").querySelectorAll("button").forEach((b) => (b.onclick = () => { const j = jumps[+b.dataset.n]; go(j[1], j[2]); }));
  $("#rmarks").innerHTML = goalAt.map((x) => {
    const j = F.findIndex((f) => f.c >= x.c - 30);
    return j < 0 ? "" : `<span class="gm" data-j="${j}" style="left:${(100 * j) / (N - 1)}%" title="Goal ${esc(d.teams[x.g.team].short)} ${x.g.minute}′">⚽</span>`;
  }).join("");
  $("#rmarks").querySelectorAll(".gm").forEach((g) => (g.onclick = () => { k = +g.dataset.j; draw(); }));
  cv.onclick = () => setPlay(!playing);
  cv.onkeydown = (e) => {
    if (e.key === " ") { e.preventDefault(); setPlay(!playing); }
    else if (e.key === "ArrowRight") { k = Math.min(N - 1, Math.floor(k) + 10); draw(); }
    else if (e.key === "ArrowLeft") { k = Math.max(0, Math.floor(k) - 10); draw(); }
  };
  addEventListener("resize", resize);
  replayStop = () => { setPlay(false); removeEventListener("resize", resize); };
  resize();
}

init();

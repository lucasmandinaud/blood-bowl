// ---------- Terrain de formations (onglet Timer & Terrain) ----------
// Terrain vertical de 15 × 26 cases. Camp 0 (bleu) en bas, camp 1 (rouge) en haut.
// Les pions sont liés aux équipes de l'app (poste, caractéristiques, compétences).
(() => {
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const TE = window.BB_TEAMS || [], EMO = window.BB_TEAM_EMOJI || {};
const C = 40, W = 15, H = 26;               // taille logique d'une case, largeur, longueur
const COL = ["var(--cA)", "var(--cF)"], DOT = ["🔵", "🔴"];
const KEY = "bb-pitch", SKEY = "bb-pitch-saves", SUBKEY = "bb-msub";

// ---------- État ----------
const blank = () => ({teams:["",""], pcs:[], ball:null, tz:true, nid:1});
let P = blank();
// Le terrain repart de zéro à chaque ouverture de l'app (choix de l'utilisateur) : il n'est gardé que
// le temps de la session (sessionStorage), pour survivre au rechargement automatique d'une mise à jour.
// Seul l'affichage des zones de tacle est mémorisé d'une fois sur l'autre.
try { localStorage.removeItem(KEY); } catch(e){}               // ancien terrain sauvegardé (versions 45-47)
try { P.tz = localStorage.getItem("bb-pitch-tz") !== "0"; } catch(e){}
try { const s = JSON.parse(sessionStorage.getItem(KEY)); if (s && s.pcs) P = {...blank(), ...s}; } catch(e){}
let saves = [];
try { saves = JSON.parse(localStorage.getItem(SKEY)) || []; } catch(e){}
let sub = localStorage.getItem(SUBKEY) === "pitch" ? "pitch" : "chrono";
let sel = null;                 // pion sélectionné (id) ou "ball"
let place = null;               // {side, pos} : mode placement
let ballMode = false;           // prochain toucher = poser le ballon
let view = null;                // {s, tx, ty, vw, vh}
let lastSide = 0;               // dernier camp utilisé pour placer
const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(P)); localStorage.setItem("bb-pitch-tz", P.tz ? "1" : "0"); } catch(e){} };
const saveList = () => { try { localStorage.setItem(SKEY, JSON.stringify(saves)); } catch(e){} };

const team = side => TE.find(t => t.n === P.teams[side]) || null;
const pcAt = (x, y) => P.pcs.find(p => p.x === x && p.y === y);
const byId = id => P.pcs.find(p => p.id === id);
const maxQ = q => +(String(q).match(/(\d+)\s*$/) || [0, 16])[1];

// Abréviations des postes, uniques dans l'équipe (TQ, La, Bli, Blo…)
const abCache = {};
function abbrs(t){
  if (!t) return [];
  if (abCache[t.n]) return abCache[t.n];
  // Dans l'ordre du roster : le premier poste garde l'abréviation la plus simple
  // (Trois-quarts Orque → TQ, Trois-quarts Gobelin → Go, Blitzeur → Bl, Bloqueur Kosto → BK…)
  const used = new Set();
  return abCache[t.n] = t.pl.map((p, i) => {
    const w = p[1].split(" ").map(x => x.replace(/[^\p{L}-]/gu, "")).filter(Boolean), f = w[0] || "?";
    const hy = f.includes("-");
    const base = hy ? f.split("-").filter(Boolean).map(s => s[0].toUpperCase()).join("") : f.slice(0, 2);
    const c = [base];
    if (w[1]) c.push(hy ? w[1].slice(0, 2) : f[0].toUpperCase() + w[1][0].toUpperCase());
    if (!hy && f.length > 2) c.push(f.slice(0, 3));
    c.push(base + (i + 1));
    const a = c.find(x => !used.has(x)); used.add(a); return a;
  });
}
const label = p => { const t = team(p.s); return t && p.pos != null && t.pl[p.pos] ? abbrs(t)[p.pos] : String(p.n || ""); };

// ---------- Règles de mise en place ----------
// Ligne d'Engagement = rangée contre la ligne médiane, dans le Champ Centre (colonnes 5 à 11).
// Couloirs Latéraux = 4 colonnes de chaque bord.
const inHalf = (s, y) => s === 0 ? y >= 13 : y <= 12;
function check(s){
  const all = P.pcs.filter(p => p.s === s);
  const mine = all.filter(p => inHalf(s, p.y));
  const los = mine.filter(p => p.y === (s === 0 ? 13 : 12) && p.x >= 4 && p.x <= 10).length;
  const wl = mine.filter(p => p.x <= 3).length, wr = mine.filter(p => p.x >= 11).length;
  return {n: all.length, out: all.length - mine.length, los, wl, wr,
    ok: all.length <= 11 && all.length === mine.length && los >= 3 && wl <= 2 && wr <= 2};
}

// ---------- Fond du terrain (SVG) ----------
function pitchSvg(){
  let s = `<svg class="pt-bg" width="${W*C}" height="${H*C}" viewBox="0 0 ${W*C} ${H*C}" xmlns="http://www.w3.org/2000/svg">`;
  for (let y = 0; y < H; y++) s += `<rect x="0" y="${y*C}" width="${W*C}" height="${C}" fill="${y === 0 || y === H-1 ? "#1f4a2a" : (Math.floor((y-1)/2) % 2 ? "#2c6637" : "#306d3b")}"/>`;
  s += `<rect x="${4*C}" y="${12*C}" width="${7*C}" height="${2*C}" fill="rgba(255,255,255,.07)"/>`;
  for (let x = 1; x < W; x++) s += `<line x1="${x*C}" y1="0" x2="${x*C}" y2="${H*C}" stroke="rgba(255,255,255,.13)" stroke-width="1"/>`;
  for (let y = 1; y < H; y++) s += `<line x1="0" y1="${y*C}" x2="${W*C}" y2="${y*C}" stroke="rgba(255,255,255,.13)" stroke-width="1"/>`;
  [4, 11].forEach(x => s += `<line x1="${x*C}" y1="${C}" x2="${x*C}" y2="${(H-1)*C}" stroke="rgba(255,255,255,.55)" stroke-width="2" stroke-dasharray="8 6"/>`);
  [1, H-1].forEach(y => s += `<line x1="0" y1="${y*C}" x2="${W*C}" y2="${y*C}" stroke="rgba(255,255,255,.8)" stroke-width="3"/>`);
  s += `<line x1="0" y1="${13*C}" x2="${W*C}" y2="${13*C}" stroke="#fff" stroke-width="5"/>`;
  return s + `</svg>`;
}

// ---------- Rendu ----------
function teamSelect(s){
  const t = P.teams[s];
  return `<label class="pt-team" style="--tc:${COL[s]}"><i></i><select data-pteam="${s}">
    <option value=""${t ? "" : " selected"}>Pions génériques</option>
    ${TE.map(x => `<option value="${esc(x.n)}"${x.n === t ? " selected" : ""}>${EMO[x.n] || "🏈"} ${esc(x.n)}</option>`).join("")}
  </select></label>`;
}
function statusHtml(){
  const rows = [0, 1].map(s => {
    const c = check(s);
    if (!c.n) return "";
    const pill = (ok, txt) => `<span class="${ok ? "ok" : "ko"}">${txt}</span>`;
    const nm = P.teams[s] || (s ? "Camp rouge" : "Camp bleu");
    return `<div class="pt-chk${c.ok ? " allok" : ""}" style="--tc:${COL[s]}"><b><i></i>${esc(nm)}${c.ok ? ` <em>✓ placement valide</em>` : ""}</b>
      <div>${pill(c.n <= 11, `${c.n}/11 joueurs`)}${pill(c.los >= 3, `Ligne d'engagement ${c.los}/3`)}${pill(c.wl <= 2 && c.wr <= 2, `Couloirs ${c.wl} et ${c.wr} (max 2)`)}${c.out ? pill(false, `${c.out} hors de sa moitié`) : ""}</div></div>`;
  }).filter(Boolean);
  return rows.length ? rows.join("") : `<p class="pt-hint">Choisissez les équipes, puis touchez « Joueurs » pour les poser sur le terrain.</p>`;
}
// Bandeau du placement en cours (au-dessus du terrain)
function paletteHtml(){
  if (!place) return "";
  const s = place.side, t = team(s), d = t && place.pos >= 0 ? t.pl[place.pos] : null;
  const n = P.pcs.filter(p => p.s === s && (d ? p.pos === place.pos : p.pos == null)).length, m = d ? maxQ(d[0]) : 16;
  return `<div class="pt-placing" style="--tc:${COL[s]}"><span class="pt-ab">${esc(d ? abbrs(t)[place.pos] : "+")}</span>
    <div class="pt-pt"><b>${esc(d ? d[1] : "Joueur")}</b><small>${n >= m ? `<span class="ko">Maximum atteint (${n}/${m})</span>` : `${n}/${m} · touchez une case du terrain`}</small></div>
    <button data-pa="pick">Changer</button><button data-pa="done" class="ok">Terminé</button></div>`;
}
// Choix du camp et du poste à poser (fiche qui monte du bas)
function pickerHtml(){
  const s = lastSide, t = team(s);
  const camps = `<div class="seg pt-camps">${[0,1].map(i => `<button data-pa="side" data-v="${i}" class="${i === s ? "on" : ""}"><i style="background:${COL[i]}"></i>${esc(P.teams[i] ? (EMO[P.teams[i]] || "") + " " + P.teams[i] : (i ? "Camp rouge" : "Camp bleu"))}</button>`).join("")}</div>`;
  const rows = t ? t.pl.map((p, i) => {
    const n = P.pcs.filter(x => x.s === s && x.pos === i).length, m = maxQ(p[0]);
    return `<button class="item pt-pos${n >= m ? " full" : ""}" data-pa="pos" data-v="${i}"><span class="pt-ab" style="--tc:${COL[s]}">${esc(abbrs(t)[i])}</span>
      <span class="main"><span class="name">${esc(p[1])}</span><span class="sub">M${p[4]} F${p[5]} AG${p[6]} CP${p[7]} AR${p[8]}</span></span><span class="tag">${n}/${m}</span></button>`;
  }).join("") : `<button class="item pt-pos" data-pa="pos" data-v="-1"><span class="pt-ab" style="--tc:${COL[s]}">+</span><span class="main"><span class="name">Joueur</span><span class="sub">Pion numéroté, sans poste</span></span></button>
    <p class="note">Pour des pions avec postes et compétences, choisissez une équipe pour ce camp en haut de l'écran Terrain.</p>`;
  return camps + `<p class="lbl">Touchez un poste, puis les cases du terrain</p>` + rows;
}
function selHtml(){
  if (ballMode) return `<div class="pt-sel"><div class="pt-sl1">🏈 Touchez une case pour poser le ballon</div><div class="pt-act"><button data-pa="desel">Annuler</button></div></div>`;
  if (!sel) return "";
  if (sel === "ball") return `<div class="pt-sel"><div class="pt-sl1">🏈 <b>Ballon</b> · touchez une case ou un joueur pour le déplacer</div>
    <div class="pt-act"><button data-pa="delball">🗑 Retirer</button><button data-pa="desel">✕</button></div></div>`;
  const p = byId(sel); if (!p) return "";
  const t = team(p.s), d = t && p.pos != null ? t.pl[p.pos] : null;
  const stats = d ? `<span class="pt-st">M${d[4]} F${d[5]} AG${d[6]} CP${d[7]} AR${d[8]}</span>` : "";
  const sk = d && window.bbSkillChips ? `<div class="sks pt-sks">${window.bbSkillChips(d[9])}</div>` : "";
  const stt = [["0","Debout"],["1","À terre"],["2","Sonné"]].map(([v,l]) => `<button data-pa="state" data-v="${v}" class="${String(p.st||0) === v ? "on" : ""}">${l}</button>`).join("");
  return `<div class="pt-sel" style="--tc:${COL[p.s]}"><div class="pt-sl1"><i></i><b>${esc(d ? d[1] : "Joueur " + (p.n || ""))}</b>${stats}</div>${sk}
    <div class="pt-act"><div class="pt-seg">${stt}</div><button data-pa="del" aria-label="Retirer">🗑</button><button data-pa="desel" aria-label="Fermer">✕</button></div></div>`;
}
// En-buts colorés : chaque camp défend celui de son côté (bleu en bas, rouge en haut)
function ezHtml(){
  return [0, 1].map(s => {
    const nm = P.teams[s] ? (EMO[P.teams[s]] || "") + " " + P.teams[s] : (s ? "camp rouge" : "camp bleu");
    return `<div class="ez ez${s}" style="top:${s ? 0 : (H-1)*C}px"><span>En-but ${esc(nm)}</span></div>`;
  }).join("");
}
function tzHtml(){
  if (!P.tz) return "";
  const cnt = [{}, {}];
  P.pcs.forEach(p => {
    if (p.st) return;                              // À terre / Sonné : pas de Zone de Tacle
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const x = p.x + dx, y = p.y + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      cnt[p.s][x + "," + y] = (cnt[p.s][x + "," + y] || 0) + 1;
    }
  });
  const rgb = ["79,155,220", "224,82,74"];
  return [0,1].map(s => Object.entries(cnt[s]).map(([k, n]) => {
    const [x, y] = k.split(",").map(Number);
    return `<div class="tz" style="left:${x*C}px;top:${y*C}px;background:rgba(${rgb[s]},${[0,.22,.36,.5][Math.min(n,3)]})"></div>`;
  }).join("")).join("");
}
function piecesHtml(){
  const pcs = P.pcs.map(p => `<div class="pc${p.st == 1 ? " pr" : p.st == 2 ? " sn" : ""}${sel === p.id ? " sel" : ""}" data-pc="${p.id}" style="left:${p.x*C+2}px;top:${p.y*C+2}px;--tc:${COL[p.s]}"><span>${esc(label(p))}</span></div>`).join("");
  const b = P.ball ? `<div class="pc ball${sel === "ball" ? " sel" : ""}" data-pc="ball" style="left:${P.ball.x*C+(pcAt(P.ball.x,P.ball.y)?20:8)}px;top:${P.ball.y*C+(pcAt(P.ball.x,P.ball.y)?18:8)}px">🏈</div>` : "";
  return pcs + b;
}

function render(){
  const v = $("#pitchView"); if (!v) return;
  if (!v.dataset.built) {
    v.dataset.built = "1";
    v.innerHTML = `<div class="pt-teams">${teamSelect(0)}${teamSelect(1)}</div>
      <div class="pt-tools">
        <button data-pa="place" id="ptPlace"><b>➕</b>Joueurs</button>
        <button data-pa="ball" id="ptBall"><b>🏈</b>Ballon</button>
        <button data-pa="tz" id="ptTz"><b>🛡️</b>Zones de tacle</button>
        <button data-pa="menu"><b>📂</b>Formations</button>
        <button data-pa="reset"><b>🔄</b>Remise à zéro</button>
      </div>
      <div id="ptPal"></div>
      <div class="pt-status" id="ptStatus"></div>
      <div class="pt-wrap" id="ptWrap"><div class="pt-vp" id="ptVp"><div class="pt-pitch" id="ptPitch">${pitchSvg()}<div id="ptEz"></div><div id="ptTzL"></div><div id="ptPcs"></div></div></div>
        <button class="pt-zoom" data-pa="zoom" id="ptZoom"></button><div id="ptSel"></div></div>
      <p class="pt-help">☝️ 1 doigt : faire défiler la page ou glisser un pion · ✌️ 2 doigts : zoomer et déplacer le terrain</p>`;
    bindGestures();
  }
  v.querySelectorAll("[data-pteam]").forEach(s => { s.value = P.teams[+s.dataset.pteam]; });
  $("#ptPlace").classList.toggle("on", !!place);
  $("#ptBall").classList.toggle("on", ballMode || sel === "ball");
  $("#ptTz").classList.toggle("on", P.tz);
  $("#ptPal").innerHTML = paletteHtml();
  $("#ptStatus").innerHTML = statusHtml();
  $("#ptEz").innerHTML = ezHtml();
  $("#ptTzL").innerHTML = tzHtml();
  $("#ptPcs").innerHTML = piecesHtml();
  $("#ptSel").innerHTML = selHtml();
  $("#ptZoom").hidden = !!(sel != null || ballMode);
  layout();
  // Le panneau du pion sélectionné passe en haut si le pion est dans la moitié basse de l'écran
  const ps = $("#ptSel .pt-sel"), at = sel === "ball" ? P.ball : sel != null ? byId(sel) : null;
  if (ps && at && view) ps.classList.toggle("top", view.ty + (at.y + .5) * C * view.s > view.vh / 2);
}
const commit = () => { save(); render(); };

// ---------- Cadrage (zoom / déplacement) ----------
function fitS(){ return Math.min(view.vw / (W*C), view.vh / (H*C)); }
function wideS(){ return view.vw / (W*C); }
function clampView(){
  const w = W*C*view.s, h = H*C*view.s;
  view.tx = w <= view.vw ? (view.vw - w) / 2 : Math.min(0, Math.max(view.vw - w, view.tx));
  view.ty = h <= view.vh ? (view.vh - h) / 2 : Math.min(0, Math.max(view.vh - h, view.ty));
}
function applyView(){
  clampView();
  $("#ptPitch").style.transform = `translate(${view.tx}px,${view.ty}px) scale(${view.s})`;
  $("#ptZoom").textContent = view.s <= fitS() + 0.001 ? "🔍 Zoomer" : "⤢ Tout le terrain";
}
function actionView(){ view.s = wideS(); view.tx = 0; view.ty = view.vh / 2 - 13*C*view.s; applyView(); }
function fullView(){ view.s = fitS(); applyView(); }
function layout(){
  const vp = $("#ptVp"); if (!vp || !vp.offsetParent) return;
  const nav = $("nav").offsetHeight, pill = document.body.classList.contains("has-pill") ? $("#pill").offsetHeight + 8 : 0;
  const top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sat")) || 0;
  const vh = Math.max(300, Math.floor(window.innerHeight - top - nav - pill - 64));   // laisse une bande au-dessus pour faire défiler la page
  const vw = vp.clientWidth;
  if (vp.style.height !== vh + "px") vp.style.height = vh + "px";
  if (!view || view.vw !== vw) { view = {s:1, tx:0, ty:0, vw, vh}; actionView(); return; }
  if (view.vh !== vh) { const cy = (view.vh / 2 - view.ty) / view.s; view.vh = vh; view.s = Math.max(view.s, fitS()); view.ty = vh / 2 - cy * view.s; }
  applyView();
}

// ---------- Gestes : toucher, glisser, pincer ----------
function cellAt(cx, cy){
  const r = $("#ptVp").getBoundingClientRect();
  const x = Math.floor((cx - r.left - view.tx) / view.s / C), y = Math.floor((cy - r.top - view.ty) / view.s / C);
  return (x < 0 || y < 0 || x >= W || y >= H) ? null : {x, y};
}
function bindGestures(){
  const vp = $("#ptVp"), ptrs = new Map();
  let g = null;
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const mid = (a, b) => ({x:(a.x + b.x) / 2, y:(a.y + b.y) / 2});
  vp.addEventListener("gesturestart", e => e.preventDefault());
  // Un doigt sur le terrain (hors pion) fait défiler la PAGE, avec élan au lâcher ;
  // deux doigts zooment et déplacent le terrain ; un pion se déplace en le glissant.
  let coast = 0;
  const stopCoast = () => { if (coast) cancelAnimationFrame(coast); coast = 0; };
  function glide(v){
    let last = performance.now();
    const step = now => {
      const dt = now - last; last = now;
      window.scrollBy(0, -v * dt);
      v *= Math.pow(0.95, dt / 16);
      coast = Math.abs(v) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    coast = requestAnimationFrame(step);
  }
  vp.addEventListener("pointerdown", e => {
    stopCoast();
    try { vp.setPointerCapture(e.pointerId); } catch(_){}
    ptrs.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if (ptrs.size === 2) {
      if (g && g.type === "drag") render();
      const [a, b] = [...ptrs.values()];
      g = {type:"pinch", d0:dist(a, b), s0:view.s, m0:mid(a, b), tx0:view.tx, ty0:view.ty};
    } else if (ptrs.size === 1) {
      const el = e.target.closest("[data-pc]");
      g = {type:"tap", x0:e.clientX, y0:e.clientY, lx:e.clientX, ly:e.clientY, lt:performance.now(), vy:0, pc:el ? el.dataset.pc : null, el, tx0:view.tx, ty0:view.ty};
    }
  });
  vp.addEventListener("pointermove", e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, {x:e.clientX, y:e.clientY});
    if (!g) return;
    if (g.type === "pinch" && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()], r = vp.getBoundingClientRect(), m = mid(a, b);
      const lx = (g.m0.x - r.left - g.tx0) / g.s0, ly = (g.m0.y - r.top - g.ty0) / g.s0;
      view.s = Math.min(wideS() * 2.6, Math.max(fitS(), g.s0 * dist(a, b) / g.d0));
      view.tx = m.x - r.left - lx * view.s; view.ty = m.y - r.top - ly * view.s;
      applyView(); return;
    }
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
    if (g.type === "tap" && Math.hypot(dx, dy) > 7) g.type = g.pc ? "drag" : "pan";
    if (g.type === "pan") {
      const now = performance.now(), ddy = e.clientY - g.ly, dt = Math.max(1, now - g.lt);
      view.tx = g.tx0 + dx; applyView();                       // horizontal : le terrain (si zoomé)
      window.scrollBy(0, -ddy);                                 // vertical : la page
      g.vy = 0.8 * (ddy / dt) + 0.2 * g.vy; g.lx = e.clientX; g.ly = e.clientY; g.lt = now;
    }
    if (g.type === "drag") {
      const r = vp.getBoundingClientRect(), half = g.pc === "ball" ? 12 : 18;
      g.el.classList.add("drag");
      g.el.style.left = ((e.clientX - r.left - view.tx) / view.s - half) + "px";
      g.el.style.top = ((e.clientY - r.top - view.ty) / view.s - half - 24) + "px";   // un peu au-dessus du doigt
    }
  });
  const end = (e, cancel) => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (!g) return;
    if (g.type === "pinch") { if (!ptrs.size) g = null; else g = {type:"none"}; return; }
    if (ptrs.size) return;
    const t = g; g = null;
    if (cancel) { if (t.type === "drag") render(); return; }
    if (t.type === "pan" && performance.now() - t.lt < 80 && Math.abs(t.vy) > 0.1) glide(t.vy);
    if (t.type === "tap") tap(cellAt(e.clientX, e.clientY), t.pc);
    else if (t.type === "drag") drop(t.pc, cellAt(e.clientX, e.clientY - 24 * view.s));
  };
  vp.addEventListener("pointerup", e => end(e, false));
  vp.addEventListener("pointercancel", e => end(e, true));
}

function moveTo(p, c){
  if (P.ball && P.ball.x === p.x && P.ball.y === p.y) P.ball = {x:c.x, y:c.y};  // le porteur garde le ballon
  p.x = c.x; p.y = c.y;
}
function drop(id, c){
  if (!c) return render();
  if (id === "ball") { P.ball = c; sel = null; return commit(); }
  const p = byId(+id), o = pcAt(c.x, c.y);
  if (p && (!o || o === p)) moveTo(p, c);
  commit();
}
function tap(c, pc){
  if (ballMode) { if (c) { P.ball = c; ballMode = false; sel = null; commit(); } return; }
  if (pc) {
    if (sel === "ball" && pc !== "ball") { const p = byId(+pc); P.ball = {x:p.x, y:p.y}; sel = null; return commit(); }
    const id = pc === "ball" ? "ball" : +pc;
    sel = sel === id ? null : id; return render();
  }
  if (!c) return;
  if (place) {
    if (pcAt(c.x, c.y)) return;
    const s = place.side, t = team(s);
    if (t && place.pos >= 0 && P.pcs.filter(p => p.s === s && p.pos === place.pos).length >= maxQ(t.pl[place.pos][0])) return;
    const n = Math.max(0, ...P.pcs.filter(p => p.s === s).map(p => p.n || 0)) + 1;
    P.pcs.push({id:P.nid++, s, pos: t && place.pos >= 0 ? place.pos : null, n, x:c.x, y:c.y, st:0});
    sel = null; return commit();
  }
  if (sel === "ball") { P.ball = c; sel = null; return commit(); }
  if (sel != null) { const p = byId(sel); if (p && !pcAt(c.x, c.y)) moveTo(p, c); sel = null; return commit(); }
}

// ---------- Menu : formations enregistrées, vider, inverser ----------
function menuHtml(){
  const list = saves.length ? saves.map((f, i) => {
    const tm = f.d.teams.map((t, s) => t ? (EMO[t] || "🏈") : DOT[s]).join(" ");
    return `<div class="item pt-sv"><button data-pa="load" data-v="${i}" class="main"><span class="name">${esc(f.n)}</span><span class="sub">${tm} · ${f.d.pcs.length} pions · ${new Date(f.t).toLocaleDateString("fr-FR")}</span></button><button data-pa="delsave" data-v="${i}" class="fd-del" aria-label="Supprimer">🗑</button></div>`;
  }).join("") : `<p class="none">Aucune formation enregistrée.</p>`;
  return `<button class="tm-big" data-pa="savef" style="margin-top:0">💾 Enregistrer ce terrain</button>
    <p class="lbl">Formations enregistrées</p>${list}
    <p class="lbl">Terrain</p>
    <div class="pt-mbtn">
      <button data-pa="flip">⇅ Inverser les camps</button>
      <button data-pa="clear" data-v="0">${DOT[0]} Vider le camp bleu</button>
      <button data-pa="clear" data-v="1">${DOT[1]} Vider le camp rouge</button>
    </div>
    <p class="note" style="margin-top:14px">« Inverser les camps » retourne le terrain : la formation du bas passe en haut, avec son équipe. Pratique pour opposer une formation enregistrée à une autre.</p>
    <div class="src">Placement : 11 joueurs max, 3 minimum sur la Ligne d'Engagement (Champ Centre), 2 max par Couloir Latéral · livre de règles p. 47</div>`;
}
function openSheet(title, meta, emo, html){
  $("#pmTitle").textContent = title; $("#pmMeta").textContent = meta; $("#pmDot").textContent = emo;
  $("#pmBody").innerHTML = html; $("#pmBody").scrollTop = 0;
  $("#pmScrim").classList.add("on"); $("#pmSheet").classList.add("on");
}
let sheetMode = "";
function openPicker(){ sheetMode = "pick"; openSheet("Poser des joueurs", "Choisissez le camp et le poste", "➕", pickerHtml()); }
function openMenu(){
  sheetMode = "menu";
  $("#pmTitle").textContent = "Formations"; $("#pmMeta").textContent = "Enregistrées sur ce téléphone"; $("#pmDot").textContent = "📂";
  $("#pmBody").innerHTML = menuHtml();
  $("#pmScrim").classList.add("on"); $("#pmSheet").classList.add("on");
}
function closeMenu(){ $("#pmScrim").classList.remove("on"); $("#pmSheet").classList.remove("on"); }
function buildMenu(){
  const d = document.createElement("div");
  d.innerHTML = `<div class="scrim" id="pmScrim"></div><div class="sheet" id="pmSheet" role="dialog" aria-modal="true"><div class="grab"></div>
    <div class="head"><div class="dot emo" id="pmDot">📂</div><div class="ttl"><h2 id="pmTitle">Formations</h2><div class="meta" id="pmMeta"></div></div><button class="hb" data-pa="mclose" aria-label="Fermer">×</button></div>
    <div class="body" id="pmBody"></div></div>`;
  document.body.append(...d.children);
  $("#pmScrim").addEventListener("click", closeMenu);
}

// ---------- Sous-onglets Chrono | Terrain ----------
function showSub(){
  $("#tmView").hidden = sub !== "chrono";
  $("#pitchView").hidden = sub !== "pitch";
  document.querySelectorAll("[data-msub]").forEach(b => b.classList.toggle("on", b.dataset.msub === sub));
  const mt = $("#v-match").classList.contains("on"), pm = sub === "pitch" && mt;
  document.body.classList.toggle("mt", mt);
  document.body.classList.toggle("pm", pm);
  if (pm) { render(); }
  document.dispatchEvent(new CustomEvent("bb:sub"));
}

// ---------- Évènements ----------
document.addEventListener("click", e => {
  const m = e.target.closest("[data-msub]");
  if (m) { sub = m.dataset.msub; localStorage.setItem(SUBKEY, sub); window.scrollTo(0, 0); showSub(); return; }
  const a = e.target.closest("[data-pa]");
  if (!a) return;
  const v = a.dataset.v;
  switch (a.dataset.pa) {
    case "place": case "pick":
      ballMode = false; sel = null; if (place) lastSide = place.side;
      return openPicker();
    case "side": lastSide = +v; $("#pmBody").innerHTML = pickerHtml(); return;
    case "pos": {
      place = {side:lastSide, pos:+v}; closeMenu(); render();
      // fait défiler la page pour voir le bandeau et le terrain
      const r = $("#ptPal").getBoundingClientRect(), top = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sat")) || 0;
      window.scrollTo({top: window.scrollY + r.top - top - 8, behavior: "smooth"});
      return;
    }
    case "done": place = null; return render();
    case "ball":
      place = null;
      if (P.ball) { sel = sel === "ball" ? null : "ball"; ballMode = false; }
      else { ballMode = !ballMode; sel = null; }
      return render();
    case "tz": P.tz = !P.tz; return commit();
    case "zoom": if (view.s <= fitS() + 0.001) actionView(); else fullView(); return;
    case "menu": return openMenu();
    case "mclose": return closeMenu();
    case "desel": sel = null; ballMode = false; return render();
    case "delball": P.ball = null; sel = null; return commit();
    case "state": { const p = byId(sel); if (p) p.st = +v; return commit(); }
    case "del": {
      const p = byId(sel);
      if (p) { P.pcs = P.pcs.filter(x => x !== p); }
      sel = null; return commit();
    }
    case "savef": {
      if (!P.pcs.length && !P.ball) { alert("Le terrain est vide : placez d'abord des joueurs."); return; }
      const def = P.teams.map(t => t || "").filter(Boolean).join(" vs ") || "Formation " + (saves.length + 1);
      const n = prompt("Nom de la formation :", def);
      if (n === null) return;
      const name = n.trim() || def, i = saves.findIndex(f => f.n === name);
      if (i >= 0 && !confirm(`Remplacer la formation « ${name} » ?`)) return;
      const f = {n:name, t:Date.now(), d:{teams:[...P.teams], pcs:P.pcs.map(p => ({...p})), ball:P.ball ? {...P.ball} : null}};
      if (i >= 0) saves[i] = f; else saves.unshift(f);
      saveList(); $("#pmBody").innerHTML = menuHtml(); return;
    }
    case "load": {
      const f = saves[+v]; if (!f) return;
      if ((P.pcs.length || P.ball) && !confirm(`Charger « ${f.n} » ?\n\nLe terrain actuel est remplacé.`)) return;
      const pcs = f.d.pcs.map((p, i) => ({...p, id:i + 1}));
      P = {...P, teams:[...f.d.teams], pcs, ball:f.d.ball ? {...f.d.ball} : null, nid:pcs.length + 1};
      sel = null; place = null; ballMode = false; closeMenu(); return commit();
    }
    case "delsave": {
      const f = saves[+v]; if (!f || !confirm(`Supprimer la formation « ${f.n} » ?`)) return;
      saves.splice(+v, 1); saveList(); $("#pmBody").innerHTML = menuHtml(); return;
    }
    case "flip":
      P.pcs.forEach(p => { p.x = W - 1 - p.x; p.y = H - 1 - p.y; p.s = 1 - p.s; });
      if (P.ball) P.ball = {x:W - 1 - P.ball.x, y:H - 1 - P.ball.y};
      P.teams = [P.teams[1], P.teams[0]]; sel = null; place = null;
      closeMenu(); return commit();
    case "reset":
      if (!confirm("Remettre le terrain à zéro ?\n\nÉquipes, joueurs et ballon sont retirés. Les formations enregistrées sont conservées.")) return;
      P = {...blank(), tz:P.tz}; sel = null; place = null; ballMode = false; lastSide = 0;
      commit(); if (view) actionView(); return;
    case "clear": {
      const lab = v === "all" ? "Vider tout le terrain ?" : `Retirer tous les pions du camp ${v === "0" ? "bleu" : "rouge"} ?`;
      if (!confirm(lab)) return;
      if (v === "all") { P.pcs = []; P.ball = null; } else P.pcs = P.pcs.filter(p => p.s !== +v);
      sel = null; closeMenu(); return commit();
    }
  }
});
document.addEventListener("change", e => {
  const s = e.target.closest("[data-pteam]");
  if (!s) return;
  const side = +s.dataset.pteam, nv = s.value;
  const linked = P.pcs.filter(p => p.s === side && p.pos != null);
  if (linked.length && !confirm(`Changer d'équipe retire les ${linked.length} joueur${linked.length > 1 ? "s" : ""} de ce camp. Continuer ?`)) { s.value = P.teams[side]; return; }
  P.pcs = P.pcs.filter(p => !(p.s === side && p.pos != null));
  P.teams[side] = nv;
  if (place && place.side === side) place.pos = team(side) ? 0 : -1;
  sel = null; commit();
});
document.addEventListener("bb:view", showSub);
window.addEventListener("resize", () => { if (document.body.classList.contains("pm")) layout(); });
// La pastille du chrono peut apparaître ou disparaître : on recadre si besoin
setInterval(() => { if (document.body.classList.contains("pm")) layout(); }, 1000);

buildMenu();
showSub();
})();

'use strict';
// Logika permainan (wasit). Tidak bergantung pada jaringan agar bisa diuji.
const { PLANES, ALL, MAPS, planeIndex, pointOf, structHp, ARENA, REARM, MAX_BOTS, MODES, ERAS, CTF, DM, TIMES, RACE, raceRings, groundUnits, BOSS, loadAmmo, AA_ERA, BOT_LV, flagSites } = require('./public/shared.js');

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r1 = (a) => a.map((v) => Math.round(v * 10) / 10);
const r3 = (a) => a.map((v) => Math.round(v * 1000) / 1000);
const isVec = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => typeof v === 'number' && Number.isFinite(v));

function qmul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}
// Arah hidung: (0,0,-1) diputar oleh q
function qFwd(q) {
  const [x, y, z, w] = q;
  return [-2 * (x * z + w * y), -2 * (y * z - w * x), -(1 - 2 * (x * x + y * y))];
}
// yaw = arah kompas (0 = utara, searah jarum jam), pitch naik positif, roll kanan positif
function qYPR(yaw, pitch, roll) {
  const qy = [0, Math.sin(-yaw / 2), 0, Math.cos(-yaw / 2)];
  const qx = [Math.sin(pitch / 2), 0, 0, Math.cos(pitch / 2)];
  const qz = [0, 0, Math.sin(-roll / 2), Math.cos(-roll / 2)];
  return qmul(qmul(qy, qx), qz);
}
function turnToward(d, want, maxAng) {
  const ang = Math.acos(clamp(dot(d, want), -1, 1));
  if (ang <= maxAng || ang < 1e-5) return want;
  const t = maxAng / ang;
  let v = add(scale(d, 1 - t), scale(want, t));
  if (len(v) < 1e-3) v = add(d, [0.01, 0.02, 0.01]);
  return norm(v);
}
function segDist2(a, b, c) {
  const ab = sub(b, a), ac = sub(c, a);
  const t = clamp(dot(ac, ab) / (dot(ab, ab) || 1), 0, 1);
  const p = add(a, scale(ab, t));
  const d = sub(c, p);
  return dot(d, d);
}
const cleanName = (s) => (String(s || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').trim().slice(0, 16)) || 'Pilot';

const PROTECT_MS = 4000;
const BOT_RESPAWN_MS = 5000;

function createGame({ broadcast, sendTo, now = Date.now, rand = Math.random }) {
  const ents = new Map();
  let bullets = [], missiles = [], decoys = []; // decoys = flare/chaff yang masih menyala
  let nextBot = 100000, nextMsl = 1;
  const cfg = { map: 0, mode: 'pvp', bots: [0, 0], era: 'all', time: 0, lvl: 'med', wx: 'cerah', tod: 'siang' };
  let waiting = false, ending = null, tm = null; // waiting: jam berhenti sampai ada yang terbang lagi; tm: jam mode dogfight
  const limitMs = (defSec) => (cfg.time ? cfg.time * 60 : defSec) * 1000;
  const finish = (win, text, solo) => { if (!ending) ending = { win, text, solo: solo ? 1 : 0 }; }; // dijalankan di akhir tick
  function doFinish() {
    const e = ending; ending = null;
    const stats = [...ents.values()].filter((x) => (x.human ? x.role !== 'menu' || x.kills || x.deaths : x.bot === 1))
      .map((x) => ({ n: x.name, tm: x.team, k: x.kills, d: x.deaths, b: x.bot ? 1 : 0, c: x.cp | 0 })).sort((a, b) => (race ? b.c - a.c : 0) || b.k - a.k || a.d - b.d);
    broadcast({ t: 'end', win: e.win, text: e.text, solo: e.solo, mode: cfg.mode, kl: kills.slice(), stats });
    resetMatch(); waiting = true;
  }
  let score = [0, 0], kills = [0, 0]; // kills = jumlah pesawat lawan yang dijatuhkan tiap tim
  let ctf = null; // mode rebut bendera
  let mission = null;
  let structs = new Map(); // bangunan yang bisa dihancurkan: 'L<i>' landmark, 'B<i>' bangunan OSM

  const mkEnt = (id) => ({ id, name: 'Pilot', human: true, role: 'menu', team: 0, plane: 0, alive: false, hp: 0,
    p: [0, 2000, 0], q: [0, 0, 0, 1], s: 0, th: 80, vel: [0, 0, 0], t: now(), ammo: [], flares: 0, kills: 0, deaths: 0,
    crew: 0, ride: 0, ctl: id, req: 0, mark: 0, gear: 0, bot: 0, spawnAt: 0, diedAt: 0, flareAt: 0, lastFire: {} });

  const hostId = () => { for (const e of ents.values()) if (e.human) return e.id; return 0; };
  const isProtected = (e) => now() - e.spawnAt < PROTECT_MS;
  const posOf = (e) => add(e.p, scale(e.vel, clamp((now() - e.t) / 1000, 0, 0.25)));
  const aircraftOf = (c) => (c.role === 'pilot' ? c : c.role === 'copilot' ? ents.get(c.ride) : null);
  // Bila ada kopilot, misil/flare hanya kopilot; tanpa kopilot, pilot menjalankan semuanya.
  const isWeaponsOfficer = (c, a) => (a.crew ? c.id === a.crew : c.id === a.id);

  function arm(e, plane) {
    const sp = ALL[plane];
    e.plane = plane; e.hp = sp.hp; e.ammo = sp.weapons.map((w) => w.ammo); e.flares = sp.flares;
    e.alive = true; e.spawnAt = now(); e.ctl = e.id; e.req = 0; e.mark = 0; e.gear = 0; e.lastFire = {};
  }
  function setPose(e, p, q, s) { e.p = p; e.q = q; e.s = s; e.vel = scale(qFwd(q), s); e.t = now(); }

  function leaveSeat(c) {
    const a = ents.get(c.ride);
    if (a && a.crew === c.id) { a.crew = 0; a.req = 0; a.mark = 0; if (a.ctl === c.id) a.ctl = a.id; }
    c.ride = 0; c.role = 'menu';
  }
  function ejectCrew(a, why) {
    const c = ents.get(a.crew);
    a.crew = 0; a.ctl = a.id; a.req = 0; a.mark = 0;
    if (c) { c.ride = 0; c.role = 'menu'; sendTo(c.id, { t: 'eject', why }); }
  }
  function toMenu(c) {
    if (c.role === 'copilot') leaveSeat(c);
    else if (c.role === 'pilot') { if (c.crew) ejectCrew(c, 'Pilot meninggalkan pesawat'); c.role = 'menu'; c.alive = false; }
  }

  // Deathmatch: tiap pesawat adalah pihaknya sendiri, jadi semua saling bermusuhan
  let dm = null;
  const side = (e) => (cfg.mode === 'boss' ? (e.bot === 3 ? 2 : 0) : cfg.mode === 'dm' || cfg.mode === 'race' ? 1000 + e.id : e.team);
  let boss = null; // mode bos: semua pilot satu tim melawan satu dinosaurus raksasa
  // Balapan: lewati cincin berurutan; cincin terakhir yang dilewati menjadi titik muncul kembali
  let race = null;
  function startRace() { race = { endAt: now() + limitMs(RACE.time), rings: raceRings(MAPS[cfg.map]) }; for (const e of ents.values()) e.cp = 0; }
  const raceLeader = () => { let top = null; for (const e of ents.values()) if (e.role === 'pilot' && e.bot < 2 && (!top || (e.cp | 0) > (top.cp | 0))) top = e; return top; };
  function raceTick(t) {
    for (const e of ents.values()) {
      if (e.role !== 'pilot' || !e.alive) continue;
      const r = race.rings[e.cp | 0];
      if (r && len(sub(e.p, r)) < RACE.radius) { e.cp = (e.cp | 0) + 1; if (e.cp >= race.rings.length) return finish(e.team, `${e.name} memenangkan balapan`, 1); }
    }
    if (t >= race.endAt) { const w = raceLeader(); finish(w ? w.team : -1, w && w.cp ? `Waktu habis — ${w.name} terdepan (${w.cp} cincin)` : 'Waktu habis', 1); }
  }
  function startDm() { dm = { endAt: now() + limitMs(DM.time), over: 0 }; for (const e of ents.values()) { e.kills = 0; e.deaths = 0; } }
  function endDm(w) { finish(w ? w.team : -1, w ? `${w.name} memenangkan deathmatch dengan ${w.kills} kemenangan` : 'Deathmatch berakhir tanpa pemenang', 1); }
  const dmTop = () => [...ents.values()].filter((e) => e.role === 'pilot' && e.bot < 2).sort((a, b) => b.kills - a.kills).slice(0, 2).map((e) => [e.name, e.kills]);
  const dmLeader = () => { let top = null; for (const e of ents.values()) if (e.role === 'pilot' && e.bot < 2 && (!top || e.kills > top.kills)) top = e; return top && top.kills > 0 ? top : null; };

  function kill(v, a, wname) {
    if (!v.alive) return;
    v.alive = false; v.deaths++; v.diedAt = now();
    if (a && a !== v && !ending) { a.kills++; score[a.team]++; kills[a.team]++; if (dm && a.kills >= DM.goal) endDm(a); }
    broadcast({ t: 'kill', v: v.id, vn: v.name, vt: v.team, a: a ? a.id : 0, an: a ? a.name : '', at: a ? a.team : 0, w: wname, p: r1(v.p) });
  }
  function damage(v, dmg, attackerId, wname, pos) {
    if (!v.alive || isProtected(v)) return;
    v.hp -= dmg;
    broadcast({ t: 'hit', v: v.id, a: attackerId, p: r1(pos) });
    if (v.hp <= 0) kill(v, ents.get(attackerId), wname);
  }

  function fireBullet(a, wi, p, d, exceptId) {
    const w = ALL[a.plane].weapons[wi];
    if (w.type !== 'gun') a.ammo[wi]--; // amunisi kanon tidak terbatas
    bullets.push({ p: p.slice(), v: scale(d, w.speed + a.s), o: a.id, team: side(a), dmg: w.dmg, life: w.life, w: w.name });
    broadcast({ t: 'f', o: a.id, w: wi, p: r1(p), d: r3(d) }, exceptId);
  }
  function launchMissile(a, wi, tgId) {
    const w = ALL[a.plane].weapons[wi];
    a.ammo[wi]--;
    const d = qFwd(a.q);
    missiles.push({ id: nextMsl++, p: add(posOf(a), [0, -2, 0]), d, speed: a.s + 80, max: w.speed, turn: w.turn, life: w.life, age: 0,
      dmg: w.dmg, seeker: w.seeker, tg: tgId, o: a.id, team: side(a), w: w.name });
  }
  function flare(a) {
    if (a.flares <= 0 || now() - a.flareAt < 800) return false;
    a.flares--; a.flareAt = now();
    broadcast({ t: 'fl', o: a.id });
    // Flare menjadi umpan nyata: misil yang terkecoh berbelok mengejar flare, bukan pesawat
    const dc = { p: a.p.slice(), v: add(scale(a.vel, 0.3), [0, -30, 0]), life: 4.5 };
    decoys.push(dc);
    let fooled = 0;
    for (const m of missiles) {
      if (m.tg === a.id && len(sub(m.p, a.p)) < 4500 && rand() < (m.seeker === 'ir' ? 0.8 : 0.5)) { m.tg = 0; m.decoy = dc; fooled++; }
    }
    if (fooled) for (const id of [a.id, a.crew]) if (id) sendTo(id, { t: 'dec', n: fooled });
    return true;
  }

  // ---------- bangunan
  function initStructs() {
    structs = new Map();
    const map = MAPS[cfg.map];
    map.landmarks.forEach((l, i) => { const max = structHp(l); structs.set('L' + i, { hp: max, max, dead: false, tgt: !!l.tgt, n: l.n, pos: pointOf(map, l) }); });
  }
  function hitStruct(s, k, dmg, a) {
    if (s.dead) return;
    if (s.tgt && mission && (mission.over || (a && a.team !== mission.atk))) return; // sasaran misi hanya bisa dirusak tim penyerang
    s.hp -= dmg;
    if (s.hp > 0) return;
    s.dead = true;
    if (a && s.tgt && mission) { a.kills++; score[a.team] += 3; }
    broadcast({ t: 'bd', k, n: s.n || '', by: a ? a.name : '', tm: a ? a.team : 0 });
  }
  const liveTargets = () => [...structs.entries()].filter(([, s]) => s.tgt && !s.dead);

  // ---------- bot
  function spawnPoint(team) {
    const side = team ? 1 : -1;
    return [side * (2200 + rand() * 1000), (MAPS[cfg.map].base || 0) + 1600 + rand() * 500, (rand() - 0.5) * 5000];
  }
  function placeBot(b) {
    let p = spawnPoint(b.team);
    b.fwd = norm([-p[0], 0, -p[2]]);
    if (race) { const n = race.rings.length, to = race.rings[(b.cp | 0) % n], from = race.rings[((b.cp | 0) - 1 + n) % n]; b.fwd = norm(sub(to, from)); p = add(b.cp ? from : sub(to, scale(b.fwd, 1500)), [(rand() - 0.5) * 200, (rand() - 0.5) * 100, (rand() - 0.5) * 200]); }
    b.roll = 0; b.cd = 0; b.mcd = 4 + rand() * 6;
    arm(b, b.plane);
    b.s = ALL[b.plane].max * 0.7;
    setPose(b, p, qYPR(Math.atan2(b.fwd[0], -b.fwd[2]), 0, 0), b.s);
  }
  // ---------- penjaga darat: dinosaurus raksasa (netral) dan meriam pertahanan udara pangkalan
  function addGround() {
    for (const [id, e] of ents) if (e.bot === 3) ents.delete(id);
    const map = MAPS[cfg.map];
    boss = null;
    if (cfg.mode === 'boss') boss = { ids: [], endAt: now() + limitMs(BOSS.time), city: 100 };
    for (const [pid, team, x, z] of groundUnits(map, cfg.mode)) {
      const e = mkEnt(nextBot++), pi = planeIndex(pid), sp = ALL[pi];
      e.human = false; e.bot = 3; e.role = 'pilot'; e.team = team; e.name = sp.name; e.cd = 0; e.gy = map.base || 0;
      arm(e, pi); setPose(e, [x, e.gy + sp.cy, z], [0, 0, 0, 1], 0); ents.set(e.id, e);
      if (boss) boss.ids.push(e.id);
    }
  }
  // Dinosaurus berjalan ke landmark terdekat yang masih berdiri lalu menghancurkannya; gedung yang dilewati
  // diinjak (dilaporkan oleh tuan rumah, karena hanya klien yang tahu letak gedung).
  function dinoTick(e, dt) {
    const sp = ALL[e.plane]; e.cd -= dt; e.t = now();
    let tk = null, best = Infinity;
    for (const [k, s] of structs) if (k[0] === 'L' && !s.dead) { const d = Math.hypot(s.pos[0] - e.p[0], s.pos[1] - e.p[2]); if (d < best) { best = d; tk = k; } }
    if (!tk) { if (!e.wander || Math.hypot(e.wander[0] - e.p[0], e.wander[1] - e.p[2]) < 60) e.wander = [(rand() - 0.5) * 6000, (rand() - 0.5) * 6000]; }
    const goal = tk ? structs.get(tk).pos : e.wander, dx = goal[0] - e.p[0], dz = goal[1] - e.p[2], d = Math.hypot(dx, dz) || 1;
    e.q = qYPR(Math.atan2(dx, -dz), 0, 0);
    if (tk && d < sp.hit * 1.3) { // sampai: semburan api ke landmark
      if (e.cd > 0) return; e.cd = sp.rate;
      const st = structs.get(tk); broadcast({ t: 'gfx', f: e.id, tp: [st.pos[0], e.p[1] - sp.cy + 40, st.pos[1]], k: 1 });
      hitStruct(st, tk, st.max * 0.34, e); if (st.dead) cityHit(BOSS.lm);
      return;
    }
    const step = Math.min(d, sp.walk * dt); e.p[0] += dx / d * step; e.p[2] += dz / d * step; e.s = sp.walk;
  }
  function cityHit(n) { if (boss) boss.city = Math.max(0, boss.city - n); }
  function groundTick(e, dt) {
    const sp = ALL[e.plane]; if (sp.walk) return dinoTick(e, dt);
    e.cd -= dt; e.t = now();
    const aa = sp.dino ? null : AA_ERA[cfg.era] || AA_ERA.all; // meriam lebih lemah dan pendek jangkauannya di era lama
    let tgt = null, best = aa ? aa.range : sp.range;
    for (const t of ents.values()) {
      if (t.role !== 'pilot' || !t.alive || t.bot === 3 || isProtected(t) || (!sp.dino && side(t) === side(e))) continue;
      const d = len(sub(t.p, e.p)); if (d < best) { best = d; tgt = t; }
    }
    if (!tgt) return;
    if (sp.dino) { const dv = sub(tgt.p, e.p); e.q = qYPR(Math.atan2(dv[0], -dv[2]), 0, 0); } // menghadap mangsa
    if (e.cd > 0) return; e.cd = aa ? aa.rate : sp.rate;
    broadcast({ t: 'gfx', f: e.id, v: tgt.id, k: sp.dino ? 1 : 0 });
    if (sp.dino) return damage(tgt, sp.dmg, 0, sp.wname, tgt.p);
    if (rand() < 0.03 + aa.acc * (1 - best / aa.range)) damage(tgt, aa.dmg, e.id, sp.wname, tgt.p); // makin jauh makin sering meleset
  }
  function addFighterBot(team, n) {
    const eraList = PLANES.filter((p) => p.eraKey === cfg.era).map((p) => p.id);
    const list = cfg.era === 'all' ? MAPS[cfg.map].bots[team] : eraList.slice(team).concat(eraList.slice(0, team));
    const b = mkEnt(nextBot++);
    b.human = false; b.bot = 1; b.role = 'pilot'; b.team = cfg.mode === 'boss' ? 0 : team;
    b.plane = planeIndex(list[n % list.length]);
    b.name = `Bot ${team ? 'Merah' : 'Biru'} ${n + 1}`; b.n = n;
    ents.set(b.id, b); placeBot(b);
  }
  function startMission() {
    const map = MAPS[cfg.map], ms = map.mission;
    for (const [id, e] of ents) if (e.bot === 2) ents.delete(id);
    initStructs();
    const tg = liveTargets();
    const th = ms.from * Math.PI / 180;
    const from = [Math.sin(th), -Math.cos(th)]; // arah dari sasaran ke titik awal
    const side = [-from[1], from[0]];
    const plane = planeIndex(ms.bomber);
    mission = { over: 0, endAt: now() + limitMs(ms.time), atk: ms.atk, title: ms.title };
    for (let i = 0; i < ms.count; i++) {
      const row = Math.ceil(i / 2), sgn = i % 2 ? 1 : -1;
      const b = mkEnt(nextBot++);
      b.human = false; b.bot = 2; b.role = 'pilot'; b.team = ms.atk; b.plane = plane;
      b.name = `${ALL[plane].name} #${i + 1}`;
      b.tk = tg[i % tg.length][0];
      const dist = ARENA * 0.8 + row * 260;
      const p = [from[0] * dist + side[0] * sgn * row * 220, (map.base || 0) + 1900 + (i % 3) * 60, from[1] * dist + side[1] * sgn * row * 220];
      b.fwd = [-from[0], 0, -from[1]]; b.roll = 0;
      arm(b, plane);
      b.s = Math.min(130, ALL[plane].max * 0.8);
      setPose(b, p, qYPR(Math.atan2(b.fwd[0], -b.fwd[2]), 0, 0), b.s);
      ents.set(b.id, b);
    }
  }
  function resetMatch() {
    for (const [id, e] of ents) { if (!e.human) ents.delete(id); else { toMenu(e); e.kills = 0; e.deaths = 0; } }
    bullets = []; missiles = []; decoys = []; score = [0, 0]; kills = [0, 0]; mission = null; ctf = null; waiting = false; ending = null;
    boss = null; tm = cfg.mode === 'pvp' || cfg.mode === 'bots' ? { endAt: now() + limitMs(600) } : null;
    initStructs();
    if (cfg.mode !== 'pvp') for (let t = 0; t < 2; t++) for (let i = 0; i < cfg.bots[t]; i++) addFighterBot(t, i);
    addGround();
    if (cfg.mode === 'mission') startMission();
    if (cfg.mode === 'ctf') startCtf();
    dm = null; if (cfg.mode === 'dm') startDm();
    race = null; if (cfg.mode === 'race') { startRace(); for (const e of ents.values()) if (e.bot === 1) placeBot(e); }
  }

  // ---------- rebut bendera: sentuh tiang cahaya untuk mengambil, bawa ke pangkalan sendiri.
  // Tiap tim punya 100 poin; selama bendera dipegang, poin lawan terus berkurang.
  const sitePos = () => pointOf(MAPS[cfg.map], MAPS[cfg.map].landmarks[ctf.site]);
  function pickSite(not) { const sites = flagSites(MAPS[cfg.map]).filter((i) => i !== not); return sites[Math.floor(rand() * sites.length) % sites.length]; }
  function startCtf() { ctf = { site: pickSite(-1), holder: 0, pts: [100, 100], endAt: now() + limitMs(CTF.time), over: 0, freeAt: 0 }; }
  function moveFlag(t, text) { ctf.holder = 0; ctf.site = pickSite(ctf.site); ctf.freeAt = t + 4000; broadcast({ t: 'note', text: `${text} Bendera muncul di ${MAPS[cfg.map].landmarks[ctf.site].n}` }); }
  function ctfTick(dt, t) {
    const map = MAPS[cfg.map], h = ctf.holder && ents.get(ctf.holder);
    if (ctf.holder && (!h || !h.alive || h.role !== 'pilot')) moveFlag(t, 'Bendera lepas!');
    else if (h) {
      const foe = 1 - h.team, bp = pointOf(map, map.bases[h.team]);
      ctf.pts[foe] = Math.max(0, ctf.pts[foe] - CTF.drain * dt);
      if (Math.hypot(h.p[0] - bp[0], h.p[2] - bp[1]) < REARM.radius) { // bendera sampai di pangkalan
        ctf.pts[foe] = Math.max(0, ctf.pts[foe] - CTF.deliver); score[h.team] += 5;
        moveFlag(t, `${h.name} membawa bendera ke pangkalan ${h.team ? 'MERAH' : 'BIRU'} (−${CTF.deliver} poin lawan).`);
      }
    } else if (t >= ctf.freeAt) {
      const sp = sitePos(), top = (map.base || 0) + CTF.alt;
      for (const e of ents.values()) {
        if (e.role !== 'pilot' || !e.alive || e.bot >= 2 || e.p[1] > top || Math.hypot(e.p[0] - sp[0], e.p[2] - sp[1]) > CTF.radius) continue;
        ctf.holder = e.id; broadcast({ t: 'note', text: `${e.name} mengambil bendera di ${map.landmarks[ctf.site].n} — bawa ke pangkalan!` }); break;
      }
    }
    const out = ctf.pts[0] <= 0 ? 0 : ctf.pts[1] <= 0 ? 1 : -1;
    if (out >= 0) return finish(1 - out, `Poin tim ${out ? 'MERAH' : 'BIRU'} habis`);
    if (t < ctf.endAt) return;
    const hh = ctf.holder && ents.get(ctf.holder);
    const win = hh ? hh.team : ctf.pts[0] === ctf.pts[1] ? -1 : ctf.pts[0] > ctf.pts[1] ? 0 : 1;
    finish(win, hh ? `${hh.name} memegang bendera sampai waktu habis` : win < 0 ? 'Waktu habis — poin sama' : 'Waktu habis — poin tersisa lebih banyak');
  }

  function bomberTick(b, dt) {
    let st = structs.get(b.tk);
    if (!st || st.dead) { const live = liveTargets(); if (live.length) { b.tk = live[0][0]; st = live[0][1]; } else st = null; }
    if (st) {
      const to = [st.pos[0] - b.p[0], 0, st.pos[1] - b.p[2]];
      if (len(to) < 300) {
        broadcast({ t: 'ex', p: [st.pos[0], -1, st.pos[1]], big: 1 });
        broadcast({ t: 'note', text: `${b.name} menjatuhkan bom di ${st.n}` });
        hitStruct(st, b.tk, 110, b);
        ents.delete(b.id);
        return;
      }
      b.fwd = turnToward(b.fwd, norm(to), 0.3 * dt);
    }
    setPose(b, add(b.p, scale(b.fwd, b.s * dt)), qYPR(Math.atan2(b.fwd[0], -b.fwd[2]), 0, 0), b.s);
    if (Math.hypot(b.p[0], b.p[2]) > ARENA * 1.6) ents.delete(b.id);
  }
  function fighterTick(b, dt) {
    const sp = ALL[b.plane];
    if (!b.alive) { if (now() - b.diedAt > BOT_RESPAWN_MS) placeBot(b); return; }
    let tgt = null, best = { pagi: 5000, sore: 4500, malam: 2200 }[cfg.tod] || Infinity; // waktu: bot juga hanya melihat musuh sejauh ini
    for (const e of ents.values()) {
      if (e.role !== 'pilot' || !e.alive || e === b || (e.bot === 3 && !boss) || side(e) === side(b)) continue;
      const d = len(sub(e.p, b.p));
      if (d < best) { best = d; tgt = e; }
    }
    if (ctf && !ctf.over) { const fh = ctf.holder && ents.get(ctf.holder); if (fh && fh.alive && fh.team !== b.team) { tgt = fh; best = len(sub(fh.p, b.p)); } }
    let want;
    if (tgt) want = norm(sub(add(posOf(tgt), scale(tgt.vel, best / 900)), b.p));
    else want = norm([-b.p[2], 0, b.p[0]]);
    if (ctf && !ctf.over && !ctf.holder && b.n === 0 && best > 1200) { const sp = sitePos(); want = norm([sp[0] - b.p[0], ((MAPS[cfg.map].base || 0) + 700 - b.p[1]) * 0.5, sp[1] - b.p[2]]); } // bot pertama tiap tim mengejar bendera
    if (ctf && ctf.holder === b.id) { const bp = pointOf(MAPS[cfg.map], MAPS[cfg.map].bases[b.team]); want = norm([bp[0] - b.p[0], 0, bp[1] - b.p[2]]); } // bot pembawa bendera pulang
    if (race && race.rings[b.cp | 0]) want = norm(sub(race.rings[b.cp | 0], b.p)); // bot balapan mengejar cincin berikutnya
    else if (Math.hypot(b.p[0], b.p[2]) > ARENA * 0.85) want = norm([-b.p[0], 0, -b.p[2]]);
    const base = MAPS[cfg.map].base || 0;
    if (b.p[1] < base + 1000) want = norm([want[0], Math.max(want[1], 0.35), want[2]]);
    if (b.p[1] > base + 5000) want = norm([want[0], Math.min(want[1], -0.1), want[2]]);
    const prevYaw = Math.atan2(b.fwd[0], -b.fwd[2]);
    const lv = BOT_LV[cfg.lvl] || BOT_LV.med;
    b.fwd = turnToward(b.fwd, want, sp.pitch * lv.turn * dt);
    const yaw = Math.atan2(b.fwd[0], -b.fwd[2]);
    let dy = yaw - prevYaw; if (dy > Math.PI) dy -= 2 * Math.PI; if (dy < -Math.PI) dy += 2 * Math.PI;
    b.roll += (clamp(dy / dt * 1.5, -1.3, 1.3) - b.roll) * Math.min(1, dt * 3);
    b.s += clamp(sp.max * lv.speed - b.s, -sp.acc, sp.acc) * dt;
    setPose(b, add(b.p, scale(b.fwd, b.s * dt)), qYPR(yaw, Math.asin(clamp(b.fwd[1], -1, 1)), b.roll), b.s);
    b.cd -= dt; b.mcd -= dt;
    if (!tgt || isProtected(tgt)) return;
    const ang = Math.acos(clamp(dot(b.fwd, want), -1, 1));
    if (best < lv.range && ang < lv.aim && b.cd <= 0) {
      const wi = sp.weapons.findIndex((w, i) => w.type === 'gun' && b.ammo[i] > 0);
      if (wi >= 0) {
        const d = norm(add(b.fwd, [(rand() - 0.5) * lv.spread, (rand() - 0.5) * lv.spread, (rand() - 0.5) * lv.spread]));
        fireBullet(b, wi, add(b.p, scale(b.fwd, 8)), d, 0);
        b.cd = sp.weapons[wi].interval * lv.rate;
      }
    }
    if (lv.msl && b.mcd <= 0 && ang < 0.3 && best > 700) {
      const wi = sp.weapons.findIndex((w, i) => w.type === 'missile' && b.ammo[i] > 0 && best < w.lockRange * 0.7);
      if (wi >= 0) { launchMissile(b, wi, tgt.id); b.mcd = (cfg.lvl === 'hard' ? 9 : 16) + rand() * 8; }
    }
  }

  // ---------- pesan dari klien
  const handlers = {
    // Obrolan: teks pendek ke semua pemain di sesi ini
    // Klien melaporkan tinggi tanah di kaki penjaga darat (server tidak memuat medan)
    gh(c, m) { const e = ents.get(m.id | 0); if (e && e.bot === 3 && (!e.gs || ALL[e.plane].walk) && Number.isFinite(+m.y)) { e.gs = 1; e.gy = clamp(+m.y, -50, 5000); e.p[1] = e.gy + ALL[e.plane].cy; } },
    // Tuan rumah melaporkan gedung yang terinjak dinosaurus
    stomp(c, m) {
      const e = ents.get(m.id | 0);
      if (!boss || c.id !== hostId() || !e || e.bot !== 3 || !e.alive || !Array.isArray(m.ks)) return;
      for (const [k, hm] of m.ks.slice(0, 12)) {
        if (typeof k !== 'string' || !/^B\d{1,5}$/.test(k)) continue;
        let st = structs.get(k);
        if (!st) { const max = clamp(+hm || 100, 20, 2000); st = { hp: max, max, dead: false }; structs.set(k, st); }
        if (st.dead) continue; hitStruct(st, k, st.max * 2, e); cityHit(BOSS.bld);
      }
    },
    chat(c, m) {
      if (typeof m.x !== 'string') return;
      const text = m.x.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 140);
      if (!text || now() - (c.chatAt || 0) < 700) return;
      c.chatAt = now();
      if (c.role === 'menu' && m.n) c.name = cleanName(m.n);
      broadcast({ t: 'chat', n: c.name, tm: c.role === 'menu' ? -1 : c.team, x: text });
    },
    spawn(c, m) {
      const pi = m.plane | 0;
      if (!PLANES[pi] || !isVec(m.p, 3) || !isVec(m.q, 4) || (c.role === 'pilot' && c.alive)) return;
      if (cfg.era !== 'all' && PLANES[pi].eraKey !== cfg.era) return sendTo(c.id, { t: 'deny', why: `Sesi ini dibatasi untuk era ${ERAS[cfg.era]}.` });
      if (c.role === 'copilot') leaveSeat(c);
      c.name = cleanName(m.name); c.team = m.team && cfg.mode !== 'boss' ? 1 : 0; c.role = 'pilot';
      arm(c, pi); waiting = false; c.lo = m.lo; c.ammo = loadAmmo(PLANES[pi], m.lo); // muatan pilihan pemain
      setPose(c, m.p, m.q, clamp(+m.s || 0, 0, 800));
      if (c.crew && PLANES[pi].crew < 2) ejectCrew(c, 'Pilot berganti ke pesawat kursi tunggal');
    },
    ride(c, m) {
      const a = ents.get(m.pilot);
      if (!a || a === c || !a.human || a.role !== 'pilot' || ALL[a.plane].crew < 2 || a.crew || (c.role === 'pilot' && c.alive)) {
        return sendTo(c.id, { t: 'ride', ok: 0 });
      }
      toMenu(c);
      c.name = cleanName(m.name); c.role = 'copilot'; c.ride = a.id; c.team = a.team; a.crew = c.id;
      sendTo(c.id, { t: 'ride', ok: 1, pilot: a.id });
    },
    st(c, m) {
      const a = aircraftOf(c);
      if (!a || !a.alive || a.ctl !== c.id || !isVec(m.p, 3) || !isVec(m.q, 4) || !Number.isFinite(m.s)) return;
      setPose(a, m.p, m.q, clamp(m.s, 0, 800));
      a.th = clamp(Math.round(+m.th || 0), 0, 100); a.gear = m.gr ? 1 : 0;
    },
    fire(c, m) {
      const a = aircraftOf(c);
      if (!a || !a.alive) return;
      const w = ALL[a.plane].weapons[m.w];
      if (!w || w.type === 'missile' || !(a.ammo[m.w] > 0) || !isVec(m.p, 3) || !isVec(m.d, 3)) return;
      // kanon & roket: hanya pilot utama. Bom: kopilot bila ada, kalau tidak pilot.
      if (w.type === 'bomb' ? !isWeaponsOfficer(c, a) : c.role !== 'pilot') return;
      const t = now();
      if (t - (a.lastFire[m.w] || 0) < w.interval * 600) return;
      a.lastFire[m.w] = t;
      if (w.type === 'bomb') { a.ammo[m.w]--; broadcast({ t: 'f', o: a.id, w: m.w, p: r1(m.p), d: r3(norm(m.d)) }, c.id); }
      else fireBullet(a, m.w, m.p, norm(m.d), c.id);
    },
    msl(c, m) {
      const a = aircraftOf(c);
      if (!a || !a.alive || !isWeaponsOfficer(c, a)) return;
      const w = ALL[a.plane].weapons[m.w], tg = ents.get(m.tg);
      if (!w || w.type !== 'missile' || !(a.ammo[m.w] > 0) || !tg || !tg.alive || tg.role !== 'pilot' || tg === a || side(tg) === side(a)) return;
      const t = now();
      if (t - (a.lastFire[m.w] || 0) < 700) return;
      a.lastFire[m.w] = t;
      launchMissile(a, m.w, tg.id);
    },
    // Klien melaporkan proyektilnya sendiri mengenai bangunan
    bhit(c, m) {
      const a = aircraftOf(c);
      if (!a || !a.alive || typeof m.k !== 'string' || !Number.isFinite(m.dmg)) return;
      let st = structs.get(m.k);
      if (!st) {
        if (!/^B\d{1,5}$/.test(m.k)) return;
        const max = clamp(+m.hm || 100, 20, 2000);
        st = { hp: max, max, dead: false }; structs.set(m.k, st);
      }
      hitStruct(st, m.k, clamp(m.dmg, 0, 600), a);
    },
    // Kamikaze: pesawat ditabrakkan ke bangunan. Kerusakan menurut pesawat dan sisa senjatanya;
    // bila masih membawa bom atau misil, bangunan langsung hancur.
    kami(c, m) {
      const a = aircraftOf(c);
      if (!a || !a.alive || (a.ctl !== c.id && a !== c) || typeof m.k !== 'string') return;
      let st = structs.get(m.k);
      if (!st) {
        if (!/^B\d{1,5}$/.test(m.k)) return;
        const max = clamp(+m.hm || 100, 20, 2000);
        st = { hp: max, max, dead: false }; structs.set(m.k, st);
      }
      const sp = ALL[a.plane]; let dmg = sp.hp * 1.2 + a.s * 0.3, heavy = false;
      sp.weapons.forEach((w, i) => { const n = a.ammo[i] || 0; if (!n || w.type === 'gun') return; if (w.type !== 'rocket') heavy = true; dmg += w.dmg * n * 0.5; });
      broadcast({ t: 'ex', p: r1(a.p), big: 1 });
      hitStruct(st, m.k, heavy ? st.max * 2 : dmg, a);
      kill(a, null, 'kamikaze');
    },
    // Isi ulang amunisi, flare, dan perbaikan di pangkalan tim sendiri (klien memeriksa ketinggian/kecepatan)
    rearm(c) {
      const a = aircraftOf(c);
      if (!a || !a.alive || now() - (a.rearmAt || 0) < REARM.cooldown * 1000) return;
      const map = MAPS[cfg.map], base = map.bases[a.team], bp = pointOf(map, base);
      if (Math.hypot(a.p[0] - bp[0], a.p[2] - bp[1]) > REARM.radius * 1.6) return;
      const sp = ALL[a.plane];
      a.ammo = loadAmmo(sp, a.lo); a.flares = sp.flares; a.hp = sp.hp; a.rearmAt = now();
      for (const id of [a.id, a.crew]) if (id) sendTo(id, { t: 'rearm' });
      broadcast({ t: 'note', text: `${a.name} mengisi ulang di ${base.n}` });
    },
    flare(c) { const a = aircraftOf(c); if (a && a.alive && isWeaponsOfficer(c, a)) flare(a); },
    mark(c, m) { const a = aircraftOf(c); if (a && c.role === 'copilot') a.mark = ents.has(m.tg) ? m.tg : 0; },
    req(c) { const a = aircraftOf(c); if (a && c.role === 'copilot' && a.ctl !== c.id) a.req = 1; },
    ctl(c) {
      const a = aircraftOf(c);
      if (!a || !a.crew) return;
      if (c.role === 'pilot') a.ctl = a.ctl === a.id ? a.crew : a.id; // pilot menyerahkan / merebut
      else if (a.ctl === c.id) a.ctl = a.id; // kopilot mengembalikan
      a.req = 0;
    },
    crash(c) { const a = aircraftOf(c); if (a && a.alive && (a.ctl === c.id || a === c)) kill(a, null, 'jatuh'); },
    leave(c) { const a = aircraftOf(c); if (a === c && c.alive) kill(c, null, 'keluar'); toMenu(c); },
    cfg(c, m) {
      if (c.id !== hostId()) return;
      const map = m.map | 0;
      if (!MAPS[map] || !Object.prototype.hasOwnProperty.call(MODES, m.mode)) return;
      const b = Array.isArray(m.bots) ? m.bots : [0, 0];
      cfg.map = map; cfg.mode = m.mode; cfg.era = Object.prototype.hasOwnProperty.call(ERAS, m.era) ? m.era : 'all';
      cfg.time = TIMES.includes(m.time | 0) ? m.time | 0 : 0;
      cfg.lvl = BOT_LV[m.lvl] ? m.lvl : 'med';
      cfg.wx = /^[a-z]{3,10}$/.test(m.wx) ? m.wx : 'cerah'; cfg.tod = ['pagi', 'siang', 'sore', 'malam'].includes(m.tod) ? m.tod : 'siang'; // cuaca & arah matahari ditentukan pembuat sesi
      cfg.bots = m.mode === 'pvp' ? [0, 0] : [0, 1].map((i) => clamp(b[i] | 0, 0, MAX_BOTS));
      resetMatch();
      broadcast({ t: 'cfg', cfg });
    },
  };

  initStructs(); addGround();
  return {
    cfg, ents,
    deadList: () => [...structs.entries()].filter(([, x]) => x.dead).map(([k]) => k),
    get structs() { return structs; },
    get mission() { return mission; },
    get ctf() { return ctf; },
    join(id) { const c = mkEnt(id); ents.set(id, c); return c; },
    leave(id) {
      const c = ents.get(id); if (!c) return;
      toMenu(c); ents.delete(id);
    },
    msg(id, m) {
      const c = ents.get(id);
      if (!c || !m || typeof m !== 'object' || !Object.prototype.hasOwnProperty.call(handlers, m.t)) return;
      handlers[m.t](c, m);
    },
    tick(dt) {
      const t = now();
      const clocks = [mission, ctf, dm, tm, race, boss].filter(Boolean);
      if (waiting) for (const c of clocks) c.endAt += dt * 1000; // tidak ada yang terbang: jam berhenti
      for (const e of waiting ? [] : [...ents.values()]) {
        if (e.bot === 1) fighterTick(e, dt);
        else if (e.bot === 2 && e.alive && mission && !mission.over) bomberTick(e, dt);
        else if (e.bot === 3 && e.alive) groundTick(e, dt);
      }
      const targets = [...ents.values()].filter((e) => e.role === 'pilot' && e.alive).map((e) => ({ e, p: posOf(e), r: ALL[e.plane].hit }));
      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        const nb = add(b.p, scale(b.v, dt));
        let hit = null;
        for (const tg of targets) {
          if (side(tg.e) === b.team || tg.e.id === b.o || !tg.e.alive) continue;
          if (segDist2(b.p, nb, tg.p) < tg.r * tg.r) { hit = tg.e; break; }
        }
        b.p = nb; b.life -= dt;
        if (hit) damage(hit, b.dmg, b.o, b.w, nb);
        if (hit || b.life <= 0 || nb[1] < 0) bullets.splice(i, 1);
      }
      for (let i = decoys.length - 1; i >= 0; i--) {
        const d = decoys[i]; d.life -= dt; d.v = scale(add(d.v, [0, -9.8 * dt, 0]), 1 - 0.8 * dt); d.p = add(d.p, scale(d.v, dt));
        if (d.life <= 0) decoys.splice(i, 1);
      }
      for (let i = missiles.length - 1; i >= 0; i--) {
        const m = missiles[i];
        m.age += dt; m.speed = Math.min(m.max, m.speed + 450 * dt);
        const tg = m.tg && ents.get(m.tg);
        if (tg && tg.alive && tg.role === 'pilot') {
          const tp = posOf(tg), to = sub(tp, m.p), d = len(to) || 1;
          if (m.age > 0.8 && Math.acos(clamp(dot(m.d, to) / d, -1, 1)) > 1.1) m.tg = 0;
          else if (m.age > 0.3) m.d = turnToward(m.d, norm(sub(add(tp, scale(tg.vel, Math.min(d / m.speed, 3) * 0.9)), m.p)), m.turn * dt);
          if (tg.bot && d < 1800 && rand() < 0.02) flare(tg);
        } else {
          m.tg = 0;
          if (m.decoy && m.decoy.life > 0) { // mengejar flare
            const to = sub(m.decoy.p, m.p), d = len(to) || 1;
            m.d = turnToward(m.d, scale(to, 1 / d), m.turn * 1.5 * dt);
            if (d < 30) m.age = m.life + 1; // meledak di flare
          } else m.decoy = null;
        }
        const nb = add(m.p, scale(m.d, m.speed * dt));
        let hit = null;
        for (const tgt of targets) {
          if (side(tgt.e) === m.team || tgt.e.id === m.o || !tgt.e.alive) continue;
          if (segDist2(m.p, nb, tgt.p) < 22 * 22) { hit = tgt.e; break; }
        }
        m.p = nb;
        if (hit || m.age > m.life || nb[1] < 0) {
          broadcast({ t: 'ex', p: r1(nb) });
          if (hit) damage(hit, m.dmg, m.o, m.w, nb);
          missiles.splice(i, 1);
        }
      }
      if (ctf && !waiting) ctfTick(dt, t);
      if (dm && t >= dm.endAt) endDm(dmLeader());
      if (race && !waiting) raceTick(t);
      if (boss) { const left = boss.ids.filter((id) => (ents.get(id) || {}).alive).length;
        if (!left) finish(0, `Semua dinosaurus tumbang — kota selamat (${Math.ceil(boss.city)}% utuh)!`, 1);
        else if (boss.city <= 0) finish(-1, 'Kota hancur — dinosaurus menang', 1);
        else if (t >= boss.endAt) finish(-1, `Waktu habis — ${left} dinosaurus masih mengamuk`, 1); }
      if (tm && t >= tm.endAt) finish(kills[0] === kills[1] ? -1 : kills[0] > kills[1] ? 0 : 1, 'Waktu habis');
      if (mission) {
        if (!liveTargets().length) finish(mission.atk, 'Semua sasaran hancur — tim penyerang menang');
        else if (t >= mission.endAt) finish(1 - mission.atk, 'Waktu habis, sasaran bertahan — tim bertahan menang');
      }
      if (ending) doFinish();
    },
    snapshot() {
      const pl = [];
      for (const c of ents.values()) {
        if (c.role !== 'pilot') continue;
        const crew = c.crew && ents.get(c.crew);
        pl.push({ i: c.id, n: c.name, tm: c.team, pl: c.plane, al: c.alive ? 1 : 0, hp: Math.max(0, Math.round(c.hp)), p: r1(c.p), q: r3(c.q),
          s: Math.round(c.s), th: c.th, k: c.kills, d: c.deaths, ci: c.crew, cn: crew ? crew.name : '', ct: c.ctl, rq: c.req, mk: c.mark,
          am: c.ammo, fl: c.flares, bt: c.bot, gr: c.gear, cp: c.cp | 0, pr: isProtected(c) ? 1 : 0 });
      }
      const ms = missiles.map((m) => [m.id, ...r1(m.p), ...r3(m.d), Math.round(m.speed), m.tg, m.team]);
      let humans = 0; for (const e of ents.values()) if (e.human) humans++;
      const clk = mission || ctf || dm || tm || race || boss;
      return { t: 's', pl, ms, bo: boss ? { city: Math.ceil(boss.city), left: boss.ids.filter((id) => (ents.get(id) || {}).alive).length } : null, h: hostId(), sc: score, kl: kills, cfg, n: humans, left: clk ? Math.max(0, Math.round((clk.endAt - now()) / 1000)) : 0,
        dm: dm ? { left: Math.max(0, Math.round((dm.endAt - now()) / 1000)), goal: DM.goal, over: 0, top: dmTop() } : null,
        fg: ctf ? { k: ctf.site, h: ctf.holder, pts: ctf.pts.map(Math.ceil), left: Math.max(0, Math.round((ctf.endAt - now()) / 1000)), wait: Math.max(0, Math.ceil((ctf.freeAt - now()) / 1000)), over: ctf.over } : null,
        mi: mission ? { tg: [...structs.values()].filter((x) => x.tgt).map((x) => [x.n, x.dead ? 0 : Math.max(1, Math.round(x.hp / x.max * 100))]),
          left: Math.max(0, Math.round((mission.endAt - now()) / 1000)), over: mission.over } : null };
    },
  };
}

module.exports = { createGame, qFwd, qYPR };

'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createGame } = require('../sim.js');
const { PLANES, planeIndex } = require('../public/shared.js');

function setup() {
  const out = [], direct = [];
  let clock = 1_000_000;
  const g = createGame({ broadcast: (m) => out.push(m), sendTo: (id, m) => direct.push({ id, m }), now: () => clock, rand: () => 0.5 });
  const adv = (ms) => { clock += ms; };
  const run = (sec) => { for (let i = 0; i < sec * 40; i++) { adv(25); g.tick(0.025); } };
  const spawn = (id, team, plane, p = [0, 2000, 0]) => { if (!g.ents.has(id)) g.join(id); g.msg(id, { t: 'spawn', name: 'P' + id, team, plane: planeIndex(plane), p, q: [0, 0, 0, 1], s: 0 }); return g.ents.get(id); };
  return { g, out, direct, adv, run, spawn };
}
// Pesawat menghadap -Z (utara). Tembak dari a ke arah -Z.
const shoot = (g, id, w = 0, p = [0, 2000, 0]) => g.msg(id, { t: 'fire', w, p, d: [0, 0, -1] });

test('kena tembak mengurangi HP, HP habis berarti jatuh, pembunuh dapat skor', () => {
  const { g, out, adv, run, spawn } = setup();
  const a = spawn(1, 0, 'p51'), v = spawn(2, 1, 'zero', [0, 2000, -300]);
  adv(5000);
  shoot(g, 1); run(1);
  assert.strictEqual(v.hp, PLANES[planeIndex('zero')].hp - 5);
  for (let i = 0; i < 20 && v.alive; i++) { adv(100); shoot(g, 1); run(0.5); }
  assert.strictEqual(v.alive, false);
  assert.strictEqual(a.kills, 1);
  assert.strictEqual(g.snapshot().sc[0], 1);
  assert.ok(out.some((m) => m.t === 'kill' && m.v === 2 && m.a === 1));
});

test('tembakan kawan dan perlindungan spawn tidak melukai', () => {
  const { g, adv, run, spawn } = setup();
  spawn(1, 0, 'p51');
  const friend = spawn(2, 0, 'zero', [0, 2000, -300]);
  adv(5000); shoot(g, 1); run(1);
  assert.strictEqual(friend.hp, 70);
  const foe = spawn(3, 1, 'zero', [0, 2000, -300]); // baru muncul → terlindungi
  adv(100); shoot(g, 1); run(0.5);
  assert.strictEqual(foe.hp, 70);
});

test('pilot solo di pesawat dua kursi boleh menembakkan misil dan flare', () => {
  const { g, adv, spawn } = setup();
  const a = spawn(1, 0, 'su30'); spawn(2, 1, 'f16', [0, 2000, -3000]);
  adv(5000);
  g.msg(1, { t: 'msl', w: 1, tg: 2 });
  assert.strictEqual(a.ammo[1], 3);
  g.msg(1, { t: 'flare' });
  assert.strictEqual(a.flares, 19);
});

test('dengan kopilot: kanon hanya pilot, misil dan flare hanya kopilot', () => {
  const { g, direct, adv, spawn } = setup();
  const a = spawn(1, 0, 'su30'); spawn(2, 1, 'f16', [0, 2000, -3000]);
  g.join(3); g.msg(3, { t: 'ride', name: 'Ko', pilot: 1 });
  assert.ok(direct.some((d) => d.id === 3 && d.m.t === 'ride' && d.m.ok === 1));
  assert.strictEqual(a.crew, 3);
  adv(5000);
  g.msg(1, { t: 'msl', w: 1, tg: 2 }); g.msg(1, { t: 'flare' });
  assert.strictEqual(a.ammo[1], 4, 'pilot tidak boleh menembakkan misil');
  assert.strictEqual(a.flares, 20, 'pilot tidak boleh melepas flare');
  g.msg(3, { t: 'fire', w: 0, p: [0, 2000, 0], d: [0, 0, -1] });
  assert.strictEqual(a.ammo[0], 150, 'kopilot tidak boleh menembakkan kanon');
  g.msg(3, { t: 'msl', w: 1, tg: 2 }); g.msg(3, { t: 'flare' }); g.msg(3, { t: 'mark', tg: 2 });
  assert.strictEqual(a.ammo[1], 3);
  assert.strictEqual(a.flares, 19);
  assert.strictEqual(a.mark, 2);
  shoot(g, 1);
  assert.strictEqual(a.ammo[0], 150, 'amunisi kanon tidak terbatas');
});

test('kemudi: hanya pemegang kemudi yang menggerakkan pesawat; pilot bisa menyerahkan dan merebut', () => {
  const { g, spawn } = setup();
  const a = spawn(1, 0, 'f4');
  g.join(3); g.msg(3, { t: 'ride', pilot: 1 });
  const st = (id, x) => g.msg(id, { t: 'st', p: [x, 2000, 0], q: [0, 0, 0, 1], s: 200, th: 50 });
  st(3, 111); assert.strictEqual(a.p[0], 0, 'kopilot belum memegang kemudi');
  g.msg(3, { t: 'req' }); assert.strictEqual(a.req, 1);
  g.msg(3, { t: 'ctl' }); assert.strictEqual(a.ctl, 1, 'kopilot tidak bisa merebut sendiri');
  g.msg(1, { t: 'ctl' }); assert.strictEqual(a.ctl, 3); assert.strictEqual(a.req, 0);
  st(1, 222); assert.strictEqual(a.p[0], 0);
  st(3, 333); assert.strictEqual(a.p[0], 333);
  g.msg(1, { t: 'ctl' }); assert.strictEqual(a.ctl, 1, 'pilot merebut kembali');
});

test('kopilot keluar saat memegang kemudi → kemudi kembali ke pilot', () => {
  const { g, spawn } = setup();
  const a = spawn(1, 0, 'f4');
  g.join(3); g.msg(3, { t: 'ride', pilot: 1 }); g.msg(1, { t: 'ctl' });
  g.leave(3);
  assert.strictEqual(a.ctl, 1); assert.strictEqual(a.crew, 0);
});

test('pilot keluar → kopilot dikembalikan ke menu, pesawat hilang', () => {
  const { g, direct, spawn } = setup();
  spawn(1, 0, 'f4');
  g.join(3); g.msg(3, { t: 'ride', pilot: 1 }); g.msg(1, { t: 'ctl' });
  g.leave(1);
  assert.strictEqual(g.ents.get(3).role, 'menu');
  assert.ok(direct.some((d) => d.id === 3 && d.m.t === 'eject'));
  assert.strictEqual(g.snapshot().pl.filter((p) => p.bt !== 3).length, 0);
});

test('tidak bisa menjadi kopilot di pesawat kursi tunggal', () => {
  const { g, spawn } = setup();
  const a = spawn(1, 0, 'f16');
  g.join(3); g.msg(3, { t: 'ride', pilot: 1 });
  assert.strictEqual(a.crew, 0);
});

test('pesan rusak diabaikan tanpa membuat server mati', () => {
  const { g, run, spawn } = setup();
  spawn(1, 0, 'p51');
  for (const m of [null, 5, {}, { t: 'toString' }, { t: 'st', p: [NaN, 0, 0], q: [0, 0, 0, 1], s: 1 }, { t: 'st', p: 'x' },
    { t: 'fire', w: 99, p: [0, 0, 0], d: [0, 0, 1] }, { t: 'fire', w: 0, p: null }, { t: 'msl', w: -1, tg: 'a' }, { t: 'spawn', plane: 999 },
    { t: 'ride', pilot: {} }, { t: 'cfg', map: 99, mode: 'x' }, { t: 'mark' }]) g.msg(1, m);
  run(0.5);
  assert.deepStrictEqual(g.ents.get(1).p, [0, 2000, 0]);
});

test('cfg: hanya tuan rumah; bot dibatasi 5 per tim; pemain kembali ke menu', () => {
  const { g, out, spawn } = setup();
  spawn(1, 0, 'p51'); spawn(2, 1, 'zero');
  g.msg(2, { t: 'cfg', map: 1, mode: 'bots', bots: [3, 3] });
  assert.strictEqual(g.cfg.map, 0, 'bukan tuan rumah');
  g.msg(1, { t: 'cfg', map: 1, mode: 'bots', bots: [9, 2] });
  assert.deepStrictEqual(g.cfg.bots, [5, 2]);
  const s = g.snapshot();
  assert.strictEqual(s.pl.filter((p) => p.bt === 1 && p.tm === 0).length, 5);
  assert.strictEqual(s.pl.filter((p) => p.bt === 1 && p.tm === 1).length, 2);
  assert.strictEqual(g.ents.get(1).role, 'menu');
  assert.ok(out.some((m) => m.t === 'cfg'));
  g.msg(1, { t: 'cfg', map: 1, mode: 'pvp', bots: [5, 5] });
  assert.strictEqual(g.snapshot().pl.filter((p) => p.bt !== 3).length, 0, 'mode pvp tanpa bot');
});

test('bot bertempur: dua tim bot saling menjatuhkan', () => {
  const { g, run } = setup();
  g.join(1); g.msg(1, { t: 'cfg', map: 2, mode: 'bots', bots: [5, 5] });
  run(240);
  const sc = g.snapshot().sc;
  assert.ok(sc[0] + sc[1] > 0, 'ada yang jatuh: ' + sc);
});

test('misi: pengebom merusak sasaran, pemain penyerang menuntaskannya dan menang', () => {
  const { g, out, adv, run, spawn } = setup();
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'mission', bots: [0, 0] });
  assert.strictEqual(g.snapshot().pl.filter((p) => p.bt === 2).length, 6);
  assert.strictEqual(g.snapshot().mi.tg.length, 2);
  run(150);
  assert.ok(!out.some((m) => m.t === 'end'), 'pengebom saja tidak cukup');
  const pct = g.snapshot().mi.tg.map((t) => t[1]);
  assert.ok(pct.every((v) => v > 0 && v < 100), 'sasaran rusak sebagian: ' + pct);
  spawn(1, 1, 'f4'); adv(5000);
  g.msg(1, { t: 'bhit', k: 'L5', dmg: 400 }); g.msg(1, { t: 'bhit', k: 'L6', dmg: 400 });
  run(0.1);
  const end = out.find((m) => m.t === 'end');
  assert.ok(end, 'misi selesai'); assert.strictEqual(end.win, 1);
  assert.strictEqual(out.filter((m) => m.t === 'bd').length, 2);
  assert.ok(Array.isArray(end.stats) && end.stats.some((x) => x.n === 'P1'), 'tabel statistik ikut dikirim');
  assert.strictEqual(g.ents.get(1).role, 'menu', 'semua pemain kembali ke menu');
  const left = g.snapshot().left; run(30);
  assert.strictEqual(g.snapshot().left, left, 'jam berhenti sampai ada yang terbang lagi');
  assert.deepStrictEqual(g.deadList(), []);
});

test('misi: pihak bertahan menang bila waktu habis', () => {
  const { g, out, adv, run, spawn } = setup();
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'mission', bots: [0, 0] });
  spawn(1, 0, 'f16'); adv(5000);
  for (const b of [...g.ents.values()].filter((e) => e.bot === 2)) {
    for (let i = 0; i < 80 && b.alive; i++) { adv(60); g.msg(1, { t: 'fire', w: 0, p: [b.p[0], b.p[1], b.p[2] + 100], d: [0, 0, -1] }); g.tick(0.025); }
  }
  assert.ok(!out.some((m) => m.t === 'end'));
  run(490);
  const end = out.find((m) => m.t === 'end');
  assert.ok(end); assert.strictEqual(end.win, 0);
});

test('bom: pilot solo boleh; dengan kopilot hanya kopilot', () => {
  const { g, out, adv, spawn } = setup();
  const a = spawn(1, 0, 'su30'); adv(5000);
  const drop = (id) => { adv(500); g.msg(id, { t: 'fire', w: 3, p: [0, 2000, 0], d: [0, 0, -1] }); };
  drop(1); assert.strictEqual(a.ammo[3], 5);
  g.join(3); g.msg(3, { t: 'ride', pilot: 1 });
  drop(1); assert.strictEqual(a.ammo[3], 5, 'pilot tidak boleh saat ada kopilot');
  drop(3); assert.strictEqual(a.ammo[3], 4);
  assert.ok(out.some((m) => m.t === 'f' && m.w === 3));
});

test('bangunan bisa dihancurkan; sasaran misi hanya oleh tim penyerang', () => {
  const { g, out, adv, spawn } = setup();
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'mission', bots: [0, 0] });
  spawn(1, 0, 'f16'); g.join(2); spawn(2, 1, 'f4'); adv(5000);
  g.msg(1, { t: 'bhit', k: 'B12', dmg: 60, hm: 100 }); g.msg(1, { t: 'bhit', k: 'B12', dmg: 60, hm: 100 });
  assert.deepStrictEqual(g.deadList(), ['B12']);
  g.msg(1, { t: 'bhit', k: 'L5', dmg: 600 });
  assert.strictEqual(g.structs.get('L5').dead, false, 'tim bertahan tidak bisa merusak sasaran sendiri');
  g.msg(2, { t: 'bhit', k: 'L5', dmg: 600 });
  assert.strictEqual(g.structs.get('L5').dead, true);
  assert.ok(out.some((m) => m.t === 'bd' && m.k === 'L5'));
  for (const bad of [{ k: 'X1', dmg: 5 }, { k: 'B1', dmg: NaN }, { k: 5, dmg: 5 }, { k: 'L99', dmg: 50 }]) g.msg(2, { t: 'bhit', ...bad });
  assert.strictEqual(g.deadList().length, 2);
});

test('flare mengecoh misil: misil mengejar flare, pesawat selamat', () => {
  const fly = (useFlare) => {
    const { g, direct, adv, spawn } = setup();
    spawn(1, 0, 'su30'); const b = spawn(2, 1, 'f16', [0, 2000, -3000]); adv(5000);
    g.msg(1, { t: 'msl', w: 1, tg: 2 });
    let x = 0;
    for (let i = 0; i < 400 && g.snapshot().ms.length; i++) { // sasaran terbang menyamping 220 m/s
      adv(25); x += 220 * 0.025; g.msg(2, { t: 'st', p: [x, 2000, -3000], q: [0, -0.7071, 0, 0.7071], s: 220, th: 100 });
      if (useFlare && i === 30) g.msg(2, { t: 'flare' });
      g.tick(0.025);
    }
    return { hp: b.hp, flares: b.flares, told: direct.some((d) => d.id === 2 && d.m.t === 'dec') };
  };
  const hit = fly(false), saved = fly(true);
  assert.ok(hit.hp < 120, 'tanpa flare misil mengenai sasaran');
  assert.strictEqual(saved.hp, 120, 'dengan flare pesawat selamat');
  assert.strictEqual(saved.flares, 15); assert.ok(saved.told);
});

test('isi ulang hanya di pangkalan tim sendiri, dengan jeda', () => {
  const { g, direct, adv, spawn } = setup();
  const { MAPS, pointOf } = require('../public/shared.js');
  const home = pointOf(MAPS[0], MAPS[0].bases[0]), foe = pointOf(MAPS[0], MAPS[0].bases[1]);
  const a = spawn(1, 0, 'f16'); adv(5000);
  const st = (p) => g.msg(1, { t: 'st', p: [p[0], 300, p[1]], q: [0, 0, 0, 1], s: 100, th: 50 });
  a.ammo = [0, 0, 0, 0]; a.flares = 0; a.hp = 10;
  st(foe); g.msg(1, { t: 'rearm' }); assert.strictEqual(a.hp, 10, 'pangkalan lawan tidak bisa dipakai');
  st(home); g.msg(1, { t: 'rearm' });
  assert.deepStrictEqual(a.ammo, [510, 2, 4, 4]); assert.strictEqual(a.flares, 16); assert.strictEqual(a.hp, 120);
  assert.ok(direct.some((d) => d.id === 1 && d.m.t === 'rearm'));
  a.hp = 5; g.msg(1, { t: 'rearm' }); assert.strictEqual(a.hp, 5, 'masih jeda');
  adv(16000); g.msg(1, { t: 'rearm' }); assert.strictEqual(a.hp, 120);
});

test('pembatasan era: pesawat di luar era ditolak, bot memakai pesawat era itu', () => {
  const { g, direct } = setup();
  const { PLANES } = require('../public/shared.js');
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'bots', bots: [2, 2], era: 'ww2' });
  assert.strictEqual(g.cfg.era, 'ww2');
  assert.ok(g.snapshot().pl.filter((p) => p.bt === 1).every((p) => PLANES[p.pl].eraKey === 'ww2'));
  g.msg(1, { t: 'spawn', name: 'A', team: 0, plane: planeIndex('f16'), p: [0, 2000, 0], q: [0, 0, 0, 1], s: 100 });
  assert.strictEqual(g.ents.get(1).role, 'menu'); assert.ok(direct.some((d) => d.m.t === 'deny'));
  g.msg(1, { t: 'spawn', name: 'A', team: 0, plane: planeIndex('fw190'), p: [0, 2000, 0], q: [0, 0, 0, 1], s: 100 });
  assert.strictEqual(g.ents.get(1).role, 'pilot');
  g.msg(1, { t: 'cfg', map: 0, mode: 'pvp', bots: [0, 0], era: 'ngawur' }); assert.strictEqual(g.cfg.era, 'all');
});

test('penghitung jatuhkan per tim', () => {
  const { g, adv, run, spawn } = setup();
  spawn(1, 0, 'p51'); const v = spawn(2, 1, 'zero', [0, 2000, -300]); adv(5000);
  for (let i = 0; i < 30 && v.alive; i++) { adv(100); shoot(g, 1); run(0.5); }
  assert.deepStrictEqual(g.snapshot().kl, [1, 0]);
});

test('rebut bendera: ambil di bangunan, pindah bila pembawa jatuh, pemegang saat waktu habis menang', () => {
  const { g, out, adv, run, spawn } = setup();
  const { MAPS, pointOf } = require('../public/shared.js');
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'ctf', bots: [0, 0] });
  const site = () => pointOf(MAPS[0], MAPS[0].landmarks[g.ctf.site]);
  const first = g.ctf.site;
  let sp = site(); const a = spawn(1, 0, 'f16', [sp[0] + 3000, 500, sp[1]]); g.join(2); spawn(2, 1, 'f16', [sp[0] + 5000, 500, sp[1]]); adv(5000);
  run(0.2); assert.strictEqual(g.ctf.holder, 0, 'terlalu jauh');
  g.msg(1, { t: 'st', p: [sp[0] + 100, 500, sp[1]], q: [0, 0, 0, 1], s: 100, th: 50 }); run(2);
  assert.strictEqual(g.ctf.holder, 1); assert.ok(g.snapshot().fg.pts[1] < 100, 'poin lawan berkurang selama bendera dipegang');
  g.msg(1, { t: 'crash' }); run(0.2);
  assert.strictEqual(g.ctf.holder, 0); assert.notStrictEqual(g.ctf.site, first, 'bendera pindah bangunan');
  sp = site(); g.msg(2, { t: 'st', p: [sp[0], 400, sp[1]], q: [0, 0, 0, 1], s: 100, th: 50 }); run(1);
  assert.strictEqual(g.ctf.holder, 0, 'belum boleh diambil selama 4 detik'); run(4);
  assert.strictEqual(g.ctf.holder, 2);
  for (let i = 0; i < 400 && !out.some((m) => m.t === 'end'); i++) { g.msg(2, { t: 'st', p: [sp[0], 400, sp[1]], q: [0, 0, 0, 1], s: 100, th: 50 }); run(1); }
  const end = out.find((m) => m.t === 'end'); assert.ok(end); assert.strictEqual(end.win, 1);
});

test('obrolan: teks dibersihkan, dipotong, dan dibatasi lajunya', () => {
  const { g, out, adv, spawn } = setup();
  spawn(1, 1, 'p51'); adv(1000);
  g.msg(1, { t: 'chat', x: '  halo\n semua ' + 'x'.repeat(300) });
  const c = out.find((m) => m.t === 'chat');
  assert.ok(c); assert.strictEqual(c.n, 'P1'); assert.strictEqual(c.tm, 1);
  assert.strictEqual(c.x.length, 140); assert.ok(c.x.startsWith('halo  semua'));
  g.msg(1, { t: 'chat', x: 'terlalu cepat' }); g.msg(1, { t: 'chat', x: '   ' }); g.msg(1, { t: 'chat', x: { a: 1 } });
  assert.strictEqual(out.filter((m) => m.t === 'chat').length, 1);
  adv(800); g.msg(1, { t: 'chat', x: 'oke' });
  assert.strictEqual(out.filter((m) => m.t === 'chat').length, 2);
});

test('deathmatch: semua saling bermusuhan, menang pada 10 kemenangan, lalu mulai ulang', () => {
  const { g, out, adv, run, spawn } = setup();
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'dm', era: 'all', bots: [0, 0] });
  const a = spawn(1, 0, 'p51'); g.join(2); const b = spawn(2, 0, 'zero', [0, 2000, -300]); adv(5000); // tim sama
  shoot(g, 1); run(1);
  assert.strictEqual(b.hp, 65, 'rekan satu tim tetap bisa ditembak');
  assert.strictEqual(a.hp, 100, 'peluru sendiri tidak melukai penembaknya');
  a.kills = 9; b.hp = 1; adv(200); shoot(g, 1); run(1);
  const end = out.find((m) => m.t === 'end');
  assert.ok(end && end.solo && /P1/.test(end.text));
  assert.strictEqual(end.stats[0].k, 10); assert.strictEqual(a.role, 'menu'); assert.strictEqual(a.kills, 0);
});

test('rebut bendera: membawa bendera ke pangkalan sendiri memotong 25 poin lawan; pilihan waktu dipakai', () => {
  const { g, adv, run, spawn } = setup();
  const { MAPS, pointOf } = require('../public/shared.js');
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'ctf', bots: [0, 0], time: 3 });
  assert.strictEqual(g.snapshot().left, 180);
  const sp = pointOf(MAPS[0], MAPS[0].landmarks[g.ctf.site]), bp = pointOf(MAPS[0], MAPS[0].bases[0]);
  spawn(1, 0, 'f16', [sp[0], 500, sp[1]]); adv(5000); run(0.5);
  assert.strictEqual(g.ctf.holder, 1);
  g.msg(1, { t: 'st', p: [bp[0], 500, bp[1]], q: [0, 0, 0, 1], s: 100, th: 50 }); run(0.2);
  assert.strictEqual(g.ctf.holder, 0);
  const pts = g.snapshot().fg.pts; assert.ok(pts[1] <= 75 && pts[1] > 70 && pts[0] === 100, 'poin: ' + pts);
});

test('kamikaze: tanpa bom merusak sebagian, dengan bom/misil bangunan langsung hancur', () => {
  const { g, out, adv, spawn } = setup();
  g.join(1); const a = spawn(1, 0, 'p51'); adv(5000);
  a.ammo = a.ammo.map((n, i) => (i === 0 ? n : 0)); // hanya kanon
  g.msg(1, { t: 'kami', k: 'L0' });
  assert.ok(!a.alive); assert.ok(!g.structs.get('L0').dead && g.structs.get('L0').hp < g.structs.get('L0').max);
  g.join(2); const b = spawn(2, 0, 'f16'); adv(5000);
  g.msg(2, { t: 'kami', k: 'L1' });
  assert.ok(!b.alive); assert.ok(g.structs.get('L1').dead); assert.ok(out.some((m) => m.t === 'bd' && m.k === 'L1'));
});

test('balapan: cincin berurutan, semua saling bermusuhan, yang pertama menyelesaikan semua cincin menang', () => {
  const { g, out, adv, run, spawn } = setup();
  const { MAPS, raceRings } = require('../public/shared.js');
  g.join(1); g.msg(1, { t: 'cfg', map: 0, mode: 'race', bots: [0, 0] });
  const rings = raceRings(MAPS[0]); const a = spawn(1, 0, 'f16'); adv(5000);
  g.msg(1, { t: 'st', p: rings[1], q: [0, 0, 0, 1], s: 200, th: 80 }); run(0.2);
  assert.strictEqual(a.cp, 0, 'cincin harus berurutan');
  for (let i = 0; i < rings.length; i++) { g.msg(1, { t: 'st', p: rings[i], q: [0, 0, 0, 1], s: 200, th: 80 }); run(0.2); if (i === 2) assert.strictEqual(g.snapshot().pl[0].cp, 3); }
  const end = out.find((m) => m.t === 'end'); assert.ok(end && end.solo && /P1/.test(end.text)); assert.strictEqual(end.stats[0].c, 10);
});

test('penjaga darat: dinosaurus menyembur api ke pesawat di dekatnya, meriam hanya menembak lawan, keduanya bisa dihancurkan', () => {
  const { g, out, adv, run, spawn } = setup();
  g.join(1); const a = spawn(1, 0, 'f16'); adv(5000);
  const gs = [...g.ents.values()].filter((e) => e.bot === 3), dino = gs.find((e) => e.team === 2), mine = gs.find((e) => e.team === 0), foe = gs.find((e) => e.team === 1);
  assert.strictEqual(gs.length, 11);
  g.msg(1, { t: 'gh', id: dino.id, y: 30 }); assert.strictEqual(dino.gy, 30);
  const at = (e, up) => g.msg(1, { t: 'st', p: [e.p[0] + 200, e.p[1] + up, e.p[2]], q: [0, 0, 0, 1], s: 150, th: 80 });
  at(mine, 500); run(3); assert.ok(!out.some((m) => m.t === 'gfx' && m.f === mine.id), 'meriam tim sendiri tidak menembak'); a.hp = 130;
  at(dino, 100); run(2); assert.ok(a.hp < 130, 'api dinosaurus melukai'); assert.ok(out.some((m) => m.t === 'gfx' && m.k === 1 && m.f === dino.id));
  a.hp = 130; let n = 0; while (a.alive && !out.some((m) => m.t === 'gfx' && m.f === foe.id) && n++ < 100) { at(foe, 300); run(0.1); }
  assert.ok(out.some((m) => m.t === 'gfx' && m.f === foe.id), 'meriam lawan menembak');
});

test('mode bos: semua pilot satu tim, hanya satu dinosaurus bos; bos tumbang → pilot menang', () => {
  const { g, out, adv, run, spawn } = setup();
  g.join(1); g.join(2); g.msg(1, { t: 'cfg', map: 0, mode: 'boss', bots: [0, 0] });
  const gs = [...g.ents.values()].filter((e) => e.bot === 3); assert.strictEqual(gs.length, 1); assert.strictEqual(gs[0].hp, 6000);
  const a = spawn(1, 0, 'f16'), b = spawn(2, 1, 'f16'); adv(5000); assert.strictEqual(b.team, 0, 'semua pilot tim yang sama');
  gs[0].hp = 1; g.msg(1, { t: 'st', p: [gs[0].p[0], gs[0].p[1], gs[0].p[2] + 400], q: [0, 0, 0, 1], s: 100, th: 80 });
  const from = [gs[0].p[0], gs[0].p[1], gs[0].p[2] + 400];
  for (let i = 0; i < 40 && gs[0].alive; i++) { g.msg(1, { t: 'fire', w: 0, p: from, d: [0, 0, -1] }); run(0.1); }
  run(0.2); const end = out.find((m) => m.t === 'end'); assert.ok(end && /tumbang/.test(end.text), 'bos kalah → menang');
});

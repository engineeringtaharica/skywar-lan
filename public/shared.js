// Data bersama server + klien: pesawat, senjata, peta, misi.
// Satuan: meter, detik, radian. Kecepatan m/s. Semua angka keseimbangan ada di file ini.
(function (root) {
  const gun = (name, o) => Object.assign({ name, type: 'gun', speed: 880, life: 1.6, interval: 0.08, spread: 0.004 }, o);
  const rocket = (name, o) => Object.assign({ name, type: 'rocket', speed: 420, life: 4, interval: 0.45, spread: 0.006, dmg: 55 }, o);
  const ir = (name, o) => Object.assign({ name, type: 'missile', seeker: 'ir', speed: 850, lockRange: 7000, lockTime: 1.2, turn: 1.3, life: 14, dmg: 75 }, o);
  const radar = (name, o) => Object.assign({ name, type: 'missile', seeker: 'radar', speed: 1000, lockRange: 16000, lockTime: 2.2, turn: 0.8, life: 26, dmg: 90 }, o);
  const bomb = (name, o) => Object.assign({ name, type: 'bomb', interval: 0.4, dmg: 260, radius: 75 }, o);
  const vulcan = (name, ammo) => gun(name, { ammo, dmg: 9, interval: 0.05, speed: 1030 });

  // Pesawat yang bisa dimainkan (maks 10). vis = parameter model 3D.
  const PLANES = [
    { id: 'p51', name: 'P-51D Mustang', era: 'Perang Dunia II', year: 1944, country: 'AS', kind: 'prop', crew: 1,
      max: 195, stall: 45, pitch: 1.15, roll: 2.3, yaw: 0.35, acc: 6.5, hp: 100, flares: 0,
      weapons: [gun('6× M2 Browning 12,7 mm', { ammo: 400, dmg: 5, interval: 0.07 }), rocket('Roket HVAR 5 inci', { ammo: 6 })],
      vis: { color: 0xb9bfc4, len: 9.8, span: 11.3, rad: 0.75, sweep: 0.4, root: 2.6, tip: 1.4 } },
    { id: 'spit', name: 'Spitfire Mk IX', era: 'Perang Dunia II', year: 1942, country: 'Inggris', kind: 'prop', crew: 1,
      max: 182, stall: 40, pitch: 1.35, roll: 2.4, yaw: 0.35, acc: 6.5, hp: 90, flares: 0,
      weapons: [gun('2× Hispano 20 mm', { ammo: 240, dmg: 10, interval: 0.1, speed: 860 }), gun('4× Browning 7,7 mm', { ammo: 700, dmg: 3, interval: 0.05, speed: 740 })],
      vis: { color: 0x5d6b4f, len: 9.5, span: 11.2, rad: 0.7, sweep: 0.9, root: 2.8, tip: 1.0 } },
    { id: 'bf109', name: 'Bf 109 G-6', era: 'Perang Dunia II', year: 1943, country: 'Jerman', kind: 'prop', crew: 1,
      max: 178, stall: 43, pitch: 1.2, roll: 2.3, yaw: 0.35, acc: 6.8, hp: 90, flares: 0,
      weapons: [gun('MK 108 30 mm', { ammo: 65, dmg: 22, interval: 0.1, speed: 520 }), gun('2× MG 131 13 mm', { ammo: 600, dmg: 4, interval: 0.07 })],
      vis: { color: 0x767d83, len: 9.0, span: 9.9, rad: 0.65, sweep: 0.5, root: 2.2, tip: 1.1 } },
    { id: 'zero', name: 'A6M5 Zero', era: 'Perang Dunia II', year: 1943, country: 'Jepang', kind: 'prop', crew: 1,
      max: 157, stall: 33, pitch: 1.55, roll: 2.0, yaw: 0.4, acc: 6.0, hp: 70, flares: 0,
      weapons: [gun('2× Type 99 20 mm', { ammo: 200, dmg: 10, interval: 0.12, speed: 700 }), gun('2× Type 97 7,7 mm', { ammo: 1000, dmg: 2.5, interval: 0.06, speed: 745 })],
      vis: { color: 0xd8dccf, len: 9.1, span: 11.0, rad: 0.7, sweep: 0.5, root: 2.5, tip: 1.2 } },
    { id: 'f86', name: 'F-86F Sabre', era: 'Perang Dingin', year: 1951, country: 'AS', kind: 'jet', crew: 1,
      max: 305, stall: 58, pitch: 1.05, roll: 2.9, yaw: 0.3, acc: 9, hp: 110, flares: 0,
      weapons: [gun('6× M3 12,7 mm', { ammo: 600, dmg: 5, interval: 0.05 }), rocket('Roket HVAR 5 inci', { ammo: 16 })],
      vis: { color: 0xc9ced3, len: 11.4, span: 11.3, rad: 0.8, sweep: 3.2, root: 3.0, tip: 1.5 } },
    { id: 'mig21', name: 'MiG-21 Fishbed', era: 'Perang Dingin', year: 1959, country: 'Uni Soviet', kind: 'jet', crew: 1,
      max: 400, stall: 78, pitch: 1.0, roll: 3.0, yaw: 0.28, acc: 15, hp: 105, flares: 6,
      weapons: [gun('GSh-23 23 mm', { ammo: 200, dmg: 11, interval: 0.06, speed: 715 }), ir('K-13 (AA-2 Atoll)', { ammo: 2, turn: 1.0, lockRange: 5500 })],
      vis: { color: 0xb4bcc2, len: 14.5, span: 7.2, rad: 0.8, sweep: 4.6, root: 5.2, tip: 0.3 } },
    { id: 'f4', name: 'F-4E Phantom II', era: 'Perang Dingin', year: 1967, country: 'AS', kind: 'jet', crew: 2,
      max: 420, stall: 75, pitch: 1.0, roll: 2.6, yaw: 0.28, acc: 16, hp: 140, flares: 12,
      weapons: [vulcan('M61 Vulcan 20 mm', 640), ir('AIM-9 Sidewinder', { ammo: 4, turn: 1.1 }), radar('AIM-7 Sparrow', { ammo: 4, turn: 0.6, lockRange: 12000 })],
      vis: { color: 0x6b7560, len: 19.2, span: 11.7, rad: 1.1, sweep: 5.5, root: 6.0, tip: 1.4 } },
    { id: 'f22', name: 'F-22A Raptor', era: 'Modern', year: 2005, country: 'AS', kind: 'jet', crew: 1,
      max: 470, stall: 68, pitch: 1.55, roll: 3.4, yaw: 0.3, acc: 20, hp: 130, flares: 16,
      weapons: [vulcan('M61A2 Vulcan 20 mm', 480), ir('AIM-9X Sidewinder', { ammo: 2, turn: 1.6 }), radar('AIM-120D AMRAAM', { ammo: 6, lockRange: 18000 })],
      vis: { color: 0x878e96, len: 18.9, span: 13.6, rad: 1.2, sweep: 6.0, root: 8.0, tip: 1.6, twin: true } },
    { id: 'f16', name: 'F-16C Fighting Falcon', era: 'Modern · TNI AU', year: 1984, country: 'TNI AU', kind: 'jet', crew: 1,
      max: 440, stall: 70, pitch: 1.5, roll: 3.6, yaw: 0.3, acc: 18, hp: 120, flares: 16,
      weapons: [vulcan('M61A1 Vulcan 20 mm', 510), ir('AIM-9M Sidewinder', { ammo: 2 }), radar('AIM-120 AMRAAM', { ammo: 4 })],
      vis: { color: 0x8d99a6, len: 15.0, span: 9.9, rad: 0.9, sweep: 4.5, root: 5.0, tip: 1.2, tni: true } },
    { id: 'su30', name: 'Su-30MK2 Flanker', era: 'Modern · TNI AU', year: 2003, country: 'TNI AU', kind: 'jet', crew: 2,
      max: 440, stall: 68, pitch: 1.45, roll: 2.8, yaw: 0.3, acc: 18, hp: 150, flares: 20,
      weapons: [gun('GSh-30-1 30 mm', { ammo: 150, dmg: 18, interval: 0.06, speed: 860 }), ir('R-73', { ammo: 4, turn: 1.5 }), radar('R-77', { ammo: 6 })],
      vis: { color: 0x6f8aa8, len: 21.9, span: 14.7, rad: 1.2, sweep: 6.5, root: 7.0, tip: 1.8, twin: true, tni: true } },
    // --- tambahan
    { id: 'fw190', name: 'Fw 190 A-8', era: 'Perang Dunia II', year: 1944, country: 'Jerman', kind: 'prop', crew: 1,
      max: 181, stall: 46, pitch: 1.1, roll: 2.9, yaw: 0.35, acc: 6.8, hp: 105, flares: 0,
      weapons: [gun('4× MG 151/20 20 mm', { ammo: 250, dmg: 10, interval: 0.07, speed: 720 }), gun('2× MG 131 13 mm', { ammo: 400, dmg: 4, interval: 0.07 })],
      vis: { color: 0x6f7a72, len: 9.0, span: 10.5, rad: 0.8, sweep: 0.5, root: 2.4, tip: 1.3 } },
    { id: 'f4u', name: 'F4U-4 Corsair', era: 'Perang Dunia II', year: 1944, country: 'AS', kind: 'prop', crew: 1,
      max: 199, stall: 44, pitch: 1.1, roll: 2.5, yaw: 0.35, acc: 6.6, hp: 110, flares: 0,
      weapons: [gun('6× M2 Browning 12,7 mm', { ammo: 400, dmg: 5, interval: 0.07 }), rocket('Roket HVAR 5 inci', { ammo: 8 })],
      vis: { color: 0x23324d, len: 10.3, span: 12.5, rad: 0.8, sweep: 0.4, root: 2.8, tip: 1.5 } },
    { id: 'yak3', name: 'Yak-3', era: 'Perang Dunia II', year: 1944, country: 'Uni Soviet', kind: 'prop', crew: 1,
      max: 180, stall: 41, pitch: 1.5, roll: 2.7, yaw: 0.38, acc: 7.0, hp: 80, flares: 0,
      weapons: [gun('ShVAK 20 mm', { ammo: 120, dmg: 10, interval: 0.09, speed: 800 }), gun('2× UBS 12,7 mm', { ammo: 300, dmg: 5, interval: 0.07 })],
      vis: { color: 0x5f6f5a, len: 8.5, span: 9.2, rad: 0.65, sweep: 0.5, root: 2.3, tip: 1.1 } },
    { id: 'mig15', name: 'MiG-15bis', era: 'Perang Dingin', year: 1950, country: 'Uni Soviet', kind: 'jet', crew: 1,
      max: 298, stall: 58, pitch: 1.1, roll: 2.5, yaw: 0.3, acc: 9.5, hp: 110, flares: 0,
      weapons: [gun('2× NR-23 23 mm', { ammo: 160, dmg: 11, interval: 0.08, speed: 690 }), gun('N-37 37 mm', { ammo: 40, dmg: 30, interval: 0.16, speed: 690 })],
      vis: { color: 0xaab0a8, len: 10.1, span: 10.1, rad: 0.85, sweep: 3.0, root: 2.9, tip: 1.6 } },
    { id: 'f5', name: 'F-5E Tiger II', era: 'Perang Dingin · TNI AU', year: 1972, country: 'TNI AU', kind: 'jet', crew: 1,
      max: 380, stall: 68, pitch: 1.3, roll: 3.8, yaw: 0.3, acc: 14, hp: 95, flares: 8,
      weapons: [gun('2× M39 20 mm', { ammo: 560, dmg: 9, interval: 0.05, speed: 1000 }), ir('AIM-9 Sidewinder', { ammo: 2, turn: 1.2 })],
      vis: { color: 0x8a949c, len: 14.4, span: 8.1, rad: 0.7, sweep: 3.0, root: 3.6, tip: 1.2 } },
    { id: 'f14', name: 'F-14A Tomcat', era: 'Perang Dingin', year: 1974, country: 'AS', kind: 'jet', crew: 2,
      max: 450, stall: 66, pitch: 1.25, roll: 2.6, yaw: 0.28, acc: 17, hp: 150, flares: 16,
      weapons: [vulcan('M61A1 Vulcan 20 mm', 675), ir('AIM-9 Sidewinder', { ammo: 2, turn: 1.2 }), radar('AIM-54 Phoenix', { ammo: 4, lockRange: 20000, turn: 0.55, dmg: 110 })],
      vis: { color: 0x9aa3ab, len: 19.1, span: 14.0, rad: 1.2, sweep: 5.0, root: 6.5, tip: 2.0, twin: true } },
    { id: 'f35', name: 'F-35A Lightning II', era: 'Modern', year: 2015, country: 'AS', kind: 'jet', crew: 1,
      max: 430, stall: 68, pitch: 1.4, roll: 3.2, yaw: 0.3, acc: 18, hp: 130, flares: 16,
      weapons: [gun('GAU-22/A 25 mm', { ammo: 180, dmg: 12, interval: 0.06, speed: 1040 }), ir('AIM-9X Sidewinder', { ammo: 2, turn: 1.6 }), radar('AIM-120D AMRAAM', { ammo: 4, lockRange: 18000 })],
      vis: { color: 0x7c838a, len: 15.7, span: 10.7, rad: 1.15, sweep: 4.5, root: 6.0, tip: 1.6, twin: true } },
    { id: 'su35', name: 'Su-35S Flanker-E', era: 'Modern', year: 2014, country: 'Rusia', kind: 'jet', crew: 1,
      max: 460, stall: 66, pitch: 1.6, roll: 3.0, yaw: 0.3, acc: 20, hp: 150, flares: 20,
      weapons: [gun('GSh-30-1 30 mm', { ammo: 150, dmg: 18, interval: 0.06, speed: 860 }), ir('R-73', { ammo: 4, turn: 1.5 }), radar('R-77', { ammo: 6 })],
      vis: { color: 0x6c7f93, len: 21.9, span: 15.3, rad: 1.2, sweep: 6.5, root: 7.0, tip: 1.8, twin: true } },
    { id: 'rafale', name: 'Dassault Rafale', era: 'Modern · TNI AU', year: 2001, country: 'TNI AU', kind: 'jet', crew: 1,
      max: 440, stall: 64, pitch: 1.55, roll: 3.6, yaw: 0.3, acc: 18, hp: 125, flares: 16,
      weapons: [gun('GIAT 30M 791 30 mm', { ammo: 125, dmg: 18, interval: 0.05, speed: 1025 }), ir('MICA IR', { ammo: 2, turn: 1.5 }), radar('Meteor', { ammo: 4, lockRange: 19000 })],
      vis: { color: 0x8b949b, len: 15.3, span: 10.9, rad: 0.95, sweep: 5.5, root: 7.0, tip: 0.5 } },
      // Tambahan dari cabang v2
    { id: 'p38', name: 'P-38J Lightning', era: 'Perang Dunia II', year: 1943, country: 'AS', kind: 'prop', crew: 1,
      max: 194, stall: 44, pitch: 1.2, roll: 2.15, yaw: 0.38, acc: 6.8, hp: 115, flares: 0,
      weapons: [gun('Hispano 20 mm + 4× 12,7 mm', { ammo: 420, dmg: 8, interval: 0.06, speed: 860 }), rocket('Roket HVAR 5 inci', { ammo: 6 })],
      vis: { color: 0xc2c7cc, len: 11.5, span: 15.8, rad: 0.65, sweep: 0.3, root: 2.7, tip: 1.3 } },
    { id: 'me262', name: 'Me 262 A-1a Schwalbe', era: 'Perang Dunia II', year: 1944, country: 'Jerman', kind: 'jet', crew: 1,
      max: 242, stall: 52, pitch: 1.05, roll: 2.2, yaw: 0.3, acc: 8.2, hp: 105, flares: 0,
      weapons: [gun('4× MK 108 30 mm', { ammo: 360, dmg: 22, interval: 0.08, speed: 520 }), rocket('24× R4M 55 mm', { ammo: 24, dmg: 35, interval: 0.12 })],
      vis: { color: 0x6f7872, len: 10.6, span: 12.6, rad: 0.85, sweep: 2.4, root: 3.1, tip: 1.1 } },
    { id: 'mig29', name: 'MiG-29A Fulcrum', era: 'Perang Dingin', year: 1983, country: 'Uni Soviet', kind: 'jet', crew: 1,
      max: 455, stall: 66, pitch: 1.55, roll: 3.3, yaw: 0.3, acc: 19, hp: 125, flares: 14,
      weapons: [gun('GSh-30-1 30 mm', { ammo: 150, dmg: 18, interval: 0.06, speed: 860 }), ir('R-73', { ammo: 4, turn: 1.5 }), radar('R-27R Alamo', { ammo: 2, lockRange: 14000 })],
      vis: { color: 0x8a949a, len: 17.3, span: 11.4, rad: 1.05, sweep: 5.2, root: 6.2, tip: 1.3, twin: true } },
    { id: 'mirage3', name: 'Mirage IIIE', era: 'Perang Dingin', year: 1961, country: 'Prancis', kind: 'jet', crew: 1,
      max: 415, stall: 74, pitch: 1.25, roll: 3.2, yaw: 0.28, acc: 16, hp: 110, flares: 8,
      weapons: [gun('2× DEFA 30 mm', { ammo: 250, dmg: 17, interval: 0.07, speed: 820 }), ir('AIM-9B Sidewinder', { ammo: 2, turn: 1.0 }), radar('Matra R.530', { ammo: 1, lockRange: 11000 })],
      vis: { color: 0xb7bec4, len: 15.0, span: 8.2, rad: 0.85, sweep: 5.8, root: 6.8, tip: 0.4 } },
    { id: 'typhoon', name: 'Eurofighter Typhoon', era: 'Modern', year: 2003, country: 'Eropa', kind: 'jet', crew: 1,
      max: 465, stall: 64, pitch: 1.62, roll: 3.5, yaw: 0.32, acc: 20, hp: 130, flares: 18,
      weapons: [gun('Mauser BK-27 27 mm', { ammo: 150, dmg: 15, interval: 0.05, speed: 1025 }), ir('IRIS-T', { ammo: 2, turn: 1.65 }), radar('MBDA Meteor', { ammo: 4, lockRange: 18000 })],
      vis: { color: 0x949ea8, len: 16.0, span: 11.0, rad: 0.95, sweep: 5.4, root: 6.4, tip: 0.9 } },
    // --- tambahan dari berbagai negara (model buatan program) ---
    { id: 'ki84', name: 'Nakajima Ki-84 Hayate', era: 'Perang Dunia II', year: 1944, country: 'Jepang', kind: 'prop', crew: 1,
      max: 190, stall: 43, pitch: 1.3, roll: 2.2, yaw: 0.35, acc: 6.5, hp: 95, flares: 0,
      weapons: [gun('2× Ho-5 20 mm + 2× Ho-103', { ammo: 300, dmg: 8, interval: 0.09 }), bomb('Bom 250 kg', { ammo: 2 })],
      vis: { color: 0x5d6b4a, len: 9.9, span: 11.2, rad: 0.78, sweep: 0.4, root: 2.6, tip: 1.3 } },
    { id: 'la7', name: 'Lavochkin La-7', era: 'Perang Dunia II', year: 1944, country: 'Uni Soviet', kind: 'prop', crew: 1,
      max: 185, stall: 44, pitch: 1.3, roll: 2.4, yaw: 0.35, acc: 6.8, hp: 90, flares: 0,
      weapons: [gun('2× ShVAK 20 mm', { ammo: 340, dmg: 9, interval: 0.1 }), bomb('Bom FAB-100', { ammo: 2, dmg: 180 })],
      vis: { color: 0x7d8790, len: 8.6, span: 9.8, rad: 0.8, sweep: 0.4, root: 2.5, tip: 1.2 } },
    { id: 'hurricane', name: 'Hawker Hurricane Mk II', era: 'Perang Dunia II', year: 1940, country: 'Inggris', kind: 'prop', crew: 1,
      max: 152, stall: 38, pitch: 1.3, roll: 1.9, yaw: 0.35, acc: 5.6, hp: 95, flares: 0,
      weapons: [gun('4× Hispano 20 mm', { ammo: 360, dmg: 9, interval: 0.08 }), bomb('Bom 250 lb', { ammo: 2, dmg: 200 })],
      vis: { color: 0x6a6f52, len: 9.8, span: 12.2, rad: 0.8, sweep: 0.3, root: 2.9, tip: 1.5 } },
    { id: 'c205', name: 'Macchi C.205 Veltro', era: 'Perang Dunia II', year: 1943, country: 'Italia', kind: 'prop', crew: 1,
      max: 178, stall: 42, pitch: 1.3, roll: 2.2, yaw: 0.35, acc: 6.2, hp: 88, flares: 0,
      weapons: [gun('2× MG 151 20 mm + 2× Breda 12,7 mm', { ammo: 400, dmg: 8, interval: 0.09 }), bomb('Bom 160 kg', { ammo: 2, dmg: 220 })],
      vis: { color: 0xb09a62, len: 8.9, span: 10.6, rad: 0.72, sweep: 0.4, root: 2.5, tip: 1.2 } },
    { id: 'draken', name: 'Saab 35 Draken', era: 'Perang Dingin', year: 1960, country: 'Swedia', kind: 'jet', crew: 1,
      max: 430, stall: 70, pitch: 1.3, roll: 3.2, yaw: 0.3, acc: 15, hp: 105, flares: 10,
      weapons: [gun('ADEN 30 mm', { ammo: 120, dmg: 16, interval: 0.06 }), ir('Rb 24 Sidewinder', { ammo: 4 }), bomb('Bom 250 kg', { ammo: 2 })],
      vis: { color: 0x5f6b5a, len: 15.4, span: 9.4, rad: 0.9, sweep: 7.5, root: 9.0, tip: 0.8 } },
    { id: 'j10', name: 'Chengdu J-10C', era: 'Modern', year: 2005, country: 'Tiongkok', kind: 'jet', crew: 1,
      max: 445, stall: 64, pitch: 1.55, roll: 3.6, yaw: 0.32, acc: 19, hp: 120, flares: 16,
      weapons: [gun('GSh-23 23 mm', { ammo: 180, dmg: 13, interval: 0.05 }), ir('PL-10', { ammo: 2, turn: 1.6 }), radar('PL-15', { ammo: 4, lockRange: 18000 }), bomb('Bom berpandu 250 kg', { ammo: 2 })],
      vis: { color: 0x8a939c, len: 16.9, span: 9.8, rad: 0.95, sweep: 5.6, root: 6.6, tip: 0.9 } },
    { id: 'gripen', name: 'Saab JAS 39 Gripen', era: 'Modern', year: 1996, country: 'Swedia', kind: 'jet', crew: 1,
      max: 440, stall: 60, pitch: 1.55, roll: 3.6, yaw: 0.32, acc: 18, hp: 115, flares: 16,
      weapons: [gun('Mauser BK-27 27 mm', { ammo: 120, dmg: 15, interval: 0.05, speed: 1025 }), ir('IRIS-T', { ammo: 2, turn: 1.65 }), radar('MBDA Meteor', { ammo: 4, lockRange: 18000 }), bomb('Bom GBU-12', { ammo: 2 })],
      vis: { color: 0x8d949a, len: 14.1, span: 8.4, rad: 0.85, sweep: 5.0, root: 5.8, tip: 0.8 } },
    { id: 'tejas', name: 'HAL Tejas Mk 1', era: 'Modern', year: 2015, country: 'India', kind: 'jet', crew: 1,
      max: 400, stall: 62, pitch: 1.4, roll: 3.3, yaw: 0.32, acc: 16, hp: 105, flares: 14,
      weapons: [gun('GSh-23 23 mm', { ammo: 220, dmg: 13, interval: 0.05 }), ir('R-73', { ammo: 2, turn: 1.5 }), radar('Derby', { ammo: 2 }), bomb('Bom 250 kg', { ammo: 2 })],
      vis: { color: 0x9aa3ab, len: 13.2, span: 8.2, rad: 0.85, sweep: 5.4, root: 6.4, tip: 0.7 } },
    { id: 'fa18', name: 'F/A-18E Super Hornet', era: 'Modern', year: 1999, country: 'AS', kind: 'jet', crew: 1,
      max: 420, stall: 62, pitch: 1.5, roll: 3.2, yaw: 0.32, acc: 18, hp: 130, flares: 18,
      weapons: [gun('M61A2 Vulcan 20 mm', { ammo: 412, dmg: 10, interval: 0.03, speed: 1050 }), ir('AIM-9X', { ammo: 2, turn: 1.6 }), radar('AIM-120 AMRAAM', { ammo: 4 }), bomb('Bom Mk 83', { ammo: 4 })],
      vis: { color: 0x8e979f, len: 18.3, span: 13.6, rad: 1.0, sweep: 3.4, root: 5.4, tip: 1.6 } },
    { id: 'p47', name: 'P-47D Thunderbolt', era: 'Perang Dunia II', year: 1943, country: 'AS', kind: 'prop', crew: 1,
      max: 192, stall: 48, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 6.3, hp: 125, flares: 0,
      weapons: [gun('8× M2 Browning 12,7 mm', { ammo: 425, dmg: 6, interval: 0.06 }), rocket('Roket HVAR 5 inci', { ammo: 10 }), bomb('Bom 500 lb', { ammo: 2 })],
      vis: { color: 0xb4b9bd, len: 11.0, span: 12.4, rad: 0.95, sweep: 0.4, root: 2.9, tip: 1.4 } },
    { id: 'tempest', name: 'Hawker Tempest Mk V', era: 'Perang Dunia II', year: 1944, country: 'Inggris', kind: 'prop', crew: 1,
      max: 195, stall: 46, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 6.8, hp: 105, flares: 0,
      weapons: [gun('4× Hispano Mk V 20 mm', { ammo: 400, dmg: 9, interval: 0.08 }), rocket('Roket RP-3', { ammo: 8 }), bomb('Bom 500 lb', { ammo: 2 })],
      vis: { color: 0x5f6a55, len: 10.3, span: 12.5, rad: 0.82, sweep: 0.4, root: 2.9, tip: 1.3 } },
    { id: 'ki61', name: 'Kawasaki Ki-61 Hien', era: 'Perang Dunia II', year: 1943, country: 'Jepang', kind: 'prop', crew: 1,
      max: 164, stall: 42, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 5.8, hp: 88, flares: 0,
      weapons: [gun('2× Ho-5 20 mm + 2× Ho-103', { ammo: 320, dmg: 8, interval: 0.09 }), bomb('Bom 250 kg', { ammo: 2 })],
      vis: { color: 0x8f968a, len: 8.9, span: 12.0, rad: 0.7, sweep: 0.4, root: 2.6, tip: 1.2 } },
    { id: 'il2', name: 'Ilyushin Il-2 Shturmovik', era: 'Perang Dunia II', year: 1941, country: 'Uni Soviet', kind: 'prop', crew: 1,
      max: 115, stall: 40, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 4.6, hp: 170, flares: 0,
      weapons: [gun('2× VYa-23 23 mm', { ammo: 300, dmg: 11, interval: 0.1 }), rocket('Roket RS-82', { ammo: 8 }), bomb('Bom FAB-100', { ammo: 4, dmg: 180 })],
      vis: { color: 0x566049, len: 11.6, span: 14.6, rad: 0.85, sweep: 0.6, root: 3.2, tip: 1.5 } },
    { id: 'mig17', name: 'MiG-17F Fresco', era: 'Perang Dingin', year: 1952, country: 'Uni Soviet', kind: 'jet', crew: 1,
      max: 318, stall: 60, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 11, hp: 95, flares: 0,
      weapons: [gun('N-37 37 mm + 2× NR-23', { ammo: 200, dmg: 16, interval: 0.11 }), rocket('Roket S-5', { ammo: 16, dmg: 35 }), bomb('Bom FAB-250', { ammo: 2 })],
      vis: { color: 0xb8bcc0, len: 11.3, span: 9.6, rad: 0.8, sweep: 4.6, root: 3.6, tip: 1.6 } },
    { id: 'f104', name: 'F-104G Starfighter', era: 'Perang Dingin', year: 1958, country: 'AS', kind: 'jet', crew: 1,
      max: 470, stall: 85, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 17, hp: 90, flares: 8,
      weapons: [gun('M61 Vulcan 20 mm', { ammo: 725, dmg: 10, interval: 0.03, speed: 1030 }), ir('AIM-9B Sidewinder', { ammo: 4, turn: 1.0 }), bomb('Bom Mk 82', { ammo: 2 })],
      vis: { color: 0xc2c6ca, len: 16.7, span: 6.7, rad: 0.8, sweep: 1.2, root: 3.0, tip: 1.4 } },
    { id: 'hunter', name: 'Hawker Hunter F.6', era: 'Perang Dingin', year: 1954, country: 'Inggris', kind: 'jet', crew: 1,
      max: 320, stall: 62, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 11.5, hp: 110, flares: 0,
      weapons: [gun('4× ADEN 30 mm', { ammo: 300, dmg: 16, interval: 0.07 }), rocket('Roket SNEB 68 mm', { ammo: 18, dmg: 35 }), bomb('Bom 1000 lb', { ammo: 2, dmg: 320 })],
      vis: { color: 0x5c6a5a, len: 14.0, span: 10.3, rad: 0.85, sweep: 4.2, root: 4.2, tip: 1.6 } },
    { id: 'mig23', name: 'MiG-23MLD Flogger', era: 'Perang Dingin', year: 1970, country: 'Uni Soviet', kind: 'jet', crew: 1,
      max: 455, stall: 72, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 17, hp: 115, flares: 12,
      weapons: [gun('GSh-23L 23 mm', { ammo: 200, dmg: 13, interval: 0.05 }), ir('R-60', { ammo: 4, turn: 1.4 }), radar('R-24R', { ammo: 2 }), bomb('Bom FAB-250', { ammo: 2 })],
      vis: { color: 0x8b958f, len: 16.7, span: 10.5, rad: 0.95, sweep: 4.8, root: 4.6, tip: 1.5 } },
    { id: 'f15', name: 'F-15C Eagle', era: 'Modern', year: 1979, country: 'AS', kind: 'jet', crew: 1,
      max: 480, stall: 64, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 21, hp: 140, flares: 18,
      weapons: [gun('M61A1 Vulcan 20 mm', { ammo: 940, dmg: 10, interval: 0.03, speed: 1050 }), ir('AIM-9M Sidewinder', { ammo: 4, turn: 1.45 }), radar('AIM-120 AMRAAM', { ammo: 4 }), bomb('Bom Mk 84', { ammo: 2, dmg: 400, radius: 95 })],
      vis: { color: 0x9aa2a9, len: 19.4, span: 13.1, rad: 1.05, sweep: 5.2, root: 6.8, tip: 1.6, tails: 2, eng: 2 } },
    { id: 'su57', name: 'Sukhoi Su-57 Felon', era: 'Modern', year: 2020, country: 'Rusia', kind: 'jet', crew: 1,
      max: 475, stall: 60, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 21, hp: 135, flares: 20,
      weapons: [gun('GSh-30-1 30 mm', { ammo: 150, dmg: 18, interval: 0.045 }), ir('R-74M2', { ammo: 2, turn: 1.7 }), radar('R-77M', { ammo: 4, lockRange: 18000 }), bomb('Bom KAB-250', { ammo: 2 })],
      vis: { color: 0x7d8792, len: 20.1, span: 14.1, rad: 1.05, sweep: 6.5, root: 8.0, tip: 1.6, tails: 2, eng: 2 } },
    { id: 'j20', name: 'Chengdu J-20', era: 'Modern', year: 2017, country: 'Tiongkok', kind: 'jet', crew: 1,
      max: 470, stall: 62, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 20, hp: 135, flares: 20,
      weapons: [gun('Kanon 23 mm', { ammo: 180, dmg: 13, interval: 0.05 }), ir('PL-10', { ammo: 2, turn: 1.65 }), radar('PL-15', { ammo: 4, lockRange: 19000 }), bomb('Bom berpandu 250 kg', { ammo: 2 })],
      vis: { color: 0x5f666e, len: 21.2, span: 13.0, rad: 1.05, sweep: 7.0, root: 8.6, tip: 1.2, tails: 2, eng: 2 } },
    { id: 'kf21', name: 'KAI KF-21 Boramae', era: 'Modern', year: 2026, country: 'Korea Selatan', kind: 'jet', crew: 1,
      max: 455, stall: 62, pitch: 1.3, roll: 2.5, yaw: 0.33, acc: 19, hp: 125, flares: 18,
      weapons: [gun('M61A2 Vulcan 20 mm', { ammo: 480, dmg: 10, interval: 0.03, speed: 1050 }), ir('IRIS-T', { ammo: 2, turn: 1.65 }), radar('MBDA Meteor', { ammo: 4, lockRange: 18000 }), bomb('Bom GBU-12', { ammo: 2 })],
      vis: { color: 0x8a929a, len: 16.9, span: 11.2, rad: 1.0, sweep: 5.0, root: 6.2, tip: 1.4, tails: 2, eng: 2 } },
  ];
  // Kunci era untuk pembatasan pesawat oleh pembuat sesi
  PLANES.forEach((p) => { p.eraKey = p.era.startsWith('Perang Dunia') ? 'ww2' : p.era.startsWith('Perang Dingin') ? 'cold' : 'modern'; });

  // Pesawat khusus bot (tidak bisa dipilih pemain).
  const bomber = (id, name, kind, max, hp, vis) => ({ id, name, kind, crew: 1, npc: true, bomber: true, max, stall: 40, pitch: 0.4, roll: 1, yaw: 0.2, acc: 5, hp, flares: 0, weapons: [], vis });
  const ground = (id, name, color, o) => Object.assign({ id, name, kind: 'prop', crew: 1, npc: true, ground: true, max: 1, stall: 0, pitch: 0, roll: 0, yaw: 0, acc: 0, flares: 0, weapons: [], vis: { color, len: 60, span: 30, rad: 8, sweep: 0, root: 1, tip: 1 } }, o);
  const NPCS = [
    bomber('kate', 'B5N2 "Kate"', 'prop', 105, 80, { color: 0x4d5b45, len: 10.3, span: 15.5, rad: 0.8, sweep: 0.5, root: 3.0, tip: 1.6 }),
    bomber('he111', 'Heinkel He 111', 'prop', 110, 170, { color: 0x4a5348, len: 16.4, span: 22.6, rad: 1.0, sweep: 1.0, root: 4.5, tip: 1.8, eng: 2 }),
    bomber('sbd', 'SBD Dauntless', 'prop', 105, 90, { color: 0x4f6f8f, len: 10.1, span: 12.7, rad: 0.8, sweep: 0.4, root: 2.8, tip: 1.5 }),
    bomber('b29', 'B-29 Superfortress', 'prop', 150, 320, { color: 0xc4c8cc, len: 30.2, span: 43.0, rad: 1.5, sweep: 1.5, root: 5.5, tip: 2.2, eng: 4 }),
    bomber('mosquito', 'DH.98 Mosquito', 'prop', 160, 120, { color: 0x58634f, len: 13.6, span: 16.5, rad: 0.8, sweep: 0.8, root: 3.6, tip: 1.4, eng: 2 }),
    // Penghuni darat: dinosaurus raksasa (netral, menyerang semua pesawat) dan meriam pertahanan udara
    ground('dino_trex', 'Tyrannosaurus raksasa', 0x5a6b3a, { dino: 'trex', hp: 900, hit: 38, cy: 45, range: 800, rate: 0.5, dmg: 9, wname: 'semburan api dinosaurus' }),
    ground('dino_brachio', 'Brachiosaurus raksasa', 0x6f7f8a, { dino: 'brachio', hp: 1200, hit: 40, cy: 55, range: 950, rate: 0.5, dmg: 8, wname: 'semburan api dinosaurus' }),
    ground('dino_tricera', 'Triceratops raksasa', 0x8a6a45, { dino: 'tricera', hp: 1000, hit: 38, cy: 36, range: 700, rate: 0.5, dmg: 10, wname: 'semburan api dinosaurus' }),
    ground('dino_boss', 'Tyrannosaurus raksasa', 0x7a2f2a, { dino: 'trex', scale: 2.6, hp: 4000, hit: 100, cy: 117, walk: 13, rate: 1.2 }),
    ground('dino_boss_brachio', 'Brachiosaurus raksasa', 0x52606b, { dino: 'brachio', scale: 1.8, hp: 3500, hit: 90, cy: 99, walk: 10, rate: 1.5 }),
    ground('dino_boss_tricera', 'Triceratops raksasa', 0x6e4f33, { dino: 'tricera', scale: 2.4, hp: 3000, hit: 90, cy: 86, walk: 15, rate: 1.0 }),
    ground('aa', 'Meriam pertahanan udara', 0x55604a, { hp: 160, hit: 16, cy: 5, range: 2600, rate: 0.3, dmg: 7, wname: 'meriam pertahanan udara' }),
    bomber('pengebom', 'Pengebom jet', 'jet', 260, 260, { color: 0x9aa0a6, len: 34.8, span: 33.0, rad: 1.4, sweep: 9.0, root: 7.0, tip: 2.5, eng: 2 }),
  ];
  // Penanganan mendekati pesawat aslinya (angka perkiraan): [laju guling °/dtk, laju belok sesaat °/dtk, batas G]
  const REAL = { p51: [95, 18, 8, 0.4], spit: [90, 21, 8, 0.6], bf109: [85, 18.5, 7.5, 0.6], zero: [70, 22, 6.5, 0.85], fw190: [160, 16.5, 7.5, 0.3], f4u: [95, 18, 7.5], yak3: [110, 21, 7.5], p38: [75, 16, 7, 0.5],
    me262: [70, 14, 7], f86: [180, 16, 7.5], mig15: [110, 16, 8], mig21: [180, 16, 7.5], f4: [170, 15, 7.5], f5: [240, 18, 7.5], mirage3: [200, 17, 7], f14: [150, 20, 7.5], mig29: [220, 25, 9],
    f16: [240, 26, 9], su30: [200, 28, 9], f22: [220, 30, 9], f35: [200, 24, 9], su35: [220, 30, 9], rafale: [270, 30, 9], typhoon: [240, 30, 9],
    ki84: [100, 20, 7.5], la7: [120, 20, 7.5], hurricane: [80, 19, 7], c205: [100, 20, 7.5], draken: [200, 18, 7], j10: [270, 28, 9], gripen: [250, 28, 9], tejas: [220, 24, 8], fa18: [200, 26, 7.5],
    p47: [85, 17, 8], tempest: [95, 20, 7.5], ki61: [90, 22, 7], il2: [50, 15, 6], mig17: [140, 19, 8], f104: [200, 11, 7], hunter: [200, 17, 7.5], mig23: [180, 16, 8], f15: [220, 26, 9], su57: [240, 32, 9], j20: [220, 27, 9], kf21: [230, 27, 9] };
  PLANES.forEach((p) => { const r = REAL[p.id]; if (r) { p.roll = +(r[0] * Math.PI / 180).toFixed(2); p.pitch = +(r[1] * Math.PI / 180 * 3).toFixed(2); p.g = r[2]; if (r[3] !== undefined) p.stiff = r[3]; } }); // r[3]: seberapa berat kemudi pada kecepatan tinggi (Zero paling berat)
  const ALL = PLANES.concat(NPCS);
  ALL.forEach((p) => { if (p.ground) return; p.hit = p.bomber ? 12 + p.vis.span * 0.3 : (p.kind === 'prop' ? 11 : 14); });
  const planeIndex = (id) => ALL.findIndex((p) => p.id === id);

  // Bom untuk tiap pesawat pemain, dan tampilan (lambang negara, warna dasar, kamuflase).
  const BOMBS = { p51: ['Bom 500 lb', 2], spit: ['Bom 500 lb', 1], bf109: ['Bom SC 250', 1], zero: ['Bom 250 kg', 1], f86: ['Bom 1000 lb', 2], mig21: ['Bom FAB-250', 2], f4: ['Bom Mk 82', 6], f22: ['Bom Mk 83', 2], f16: ['Bom Mk 82', 4], su30: ['Bom FAB-250', 6],
    fw190: ['Bom SC 250', 1], f4u: ['Bom 1000 lb', 2], yak3: ['Bom FAB-100', 1], mig15: ['Bom FAB-100', 2], f5: ['Bom Mk 82', 4], f14: ['Bom Mk 82', 4], f35: ['Bom GBU-31', 2], su35: ['Bom FAB-250', 6], rafale: ['Bom Mk 82', 4],
    p38: ['Bom 500 lb', 2], me262: ['Bom SC 250', 2], mig29: ['Bom FAB-250', 2], mirage3: ['Bom 400 kg', 2], typhoon: ['Bom Paveway', 4] };
  PLANES.forEach((p) => { const b = BOMBS[p.id]; if (b) p.weapons.push(bomb(b[0], { ammo: b[1] })); });
  const LOOK = {
    p38: { ins: 'us', metal: 1, base: '#c4c9ce', twinBoom: 1, blades: 3 }, me262: { ins: 'de', base: '#6f7872', camo: ['#4d5750', '#8b948e'], twinEng: 1, wide: 1.15 }, mig29: { ins: 'su', base: '#879298', camo: ['#69757c'], twinEng: 1, intake: 'belly2', wide: 1.4, lerx: 1 }, mirage3: { ins: 'fr', metal: 1, base: '#b8bfc5', intake: 'side' }, typhoon: { ins: 'eu', base: '#939da7', intake: 'belly', canard: 1 },
    p51: { ins: 'us', metal: 1, base: '#c6cbcf', scoop: 1, blades: 4 }, spit: { ins: 'raf', base: '#56684a', camo: ['#6a5b3e'], ellip: 1, blades: 4 }, bf109: { ins: 'de', base: '#7b848a', camo: ['#5c6469', '#8f989d'], blades: 3 },
    zero: { ins: 'jp', base: '#d9dccf', radial: 1, ellip: 1, blades: 3 }, f86: { ins: 'us', metal: 1, base: '#c9ced3', nose: 'intake' }, mig21: { ins: 'su', metal: 1, base: '#bcc3c8', nose: 'cone', ventral: 1, spine: 1 },
    f4: { ins: 'us', base: '#5f6b4d', camo: ['#8a7a55', '#3f4a38'], twinEng: 1, intake: 'side', wide: 1.25, tipDih: 1, anhedral: 1 }, f22: { ins: 'us', base: '#8a9199', camo: ['#737a83'], twinEng: 1, intake: 'side', wide: 1.5 },
    f16: { ins: 'tni', base: '#8f9aa6', camo: ['#6f7c8c'], intake: 'belly', lerx: 1, ventral: 2 }, su30: { ins: 'tni', base: '#7d95ad', camo: ['#5c7692', '#a9b9c8'], twinEng: 1, intake: 'belly2', wide: 1.5, lerx: 1, stinger: 1 },
    mig15: { ins: 'su', metal: 1, base: '#b5bbb6', nose: 'intake' },
    fw190: { ins: 'de', base: '#6f7a72', camo: ['#4f5a55', '#8d968f'], radial: 1, blades: 3 }, f4u: { ins: 'us', base: '#23324d', radial: 1, blades: 4 }, yak3: { ins: 'su', base: '#5f6f5a', camo: ['#3f4a3c'], blades: 3 },
    f5: { ins: 'tni', base: '#8a949c', camo: ['#6f7a84'], twinEng: 1, intake: 'side', lerx: 1 }, f14: { ins: 'us', base: '#9aa3ab', twinEng: 1, intake: 'belly2', wide: 1.6 },
    f35: { ins: 'us', base: '#7c838a', camo: ['#6d747b'], intake: 'side', wide: 1.3 }, su35: { ins: 'su', base: '#6c7f93', camo: ['#4d627a', '#9fb0c0'], twinEng: 1, intake: 'belly2', wide: 1.5, lerx: 1, stinger: 1 },
    rafale: { ins: 'tni', base: '#8b949b', camo: ['#79828a'], twinEng: 1, intake: 'side', lerx: 1 }, kate: { ins: 'jp', base: '#3f5a3f', radial: 1, blades: 3 }, he111: { ins: 'de', base: '#4a5348', camo: ['#394137'] }, sbd: { ins: 'us', base: '#4f6f8f', radial: 1, blades: 3 },
    b29: { ins: 'us', metal: 1, base: '#c4c8cc' }, mosquito: { ins: 'raf', base: '#58634f', camo: ['#6a5d44'] }, pengebom: { base: '#9aa0a6' },
  };

  // Peta. bots = pesawat bot [Biru, Merah]. Tim 0 = Biru, 1 = Merah.
  // Landmark dengan tgt = sasaran misi. mission.atk = tim penyerang; from = arah datang pengebom (derajat kompas).
  const MAPS = [
    { id: 'jakarta', name: 'Jakarta dan sekitarnya', lat: -6.2050, lon: 106.8350, bots: [['f16', 'su30'], ['f4', 'mig21']],
      bases: [{ n: 'Lanud Halim Perdanakusuma', lat: -6.2655, lon: 106.8900, rot: 60 }, { n: 'Eks Bandara Kemayoran', lat: -6.1500, lon: 106.8550, rot: 170 }],
      landmarks: [
        { t: 'monas', n: 'Monas', lat: -6.1754, lon: 106.8272 },
        { t: 'mosque', n: 'Masjid Istiqlal', lat: -6.1702, lon: 106.8310 },
        { t: 'stadium', n: 'Stadion GBK', lat: -6.2185, lon: 106.8019 },
        { t: 'fountain', n: 'Bundaran HI', lat: -6.1950, lon: 106.8231 },
        { t: 'dpr', n: 'Gedung DPR/MPR RI', lat: -6.2102, lon: 106.8001, rot: 20 },
        { t: 'depot', n: 'Depot latihan Utara', lat: -6.1250, lon: 106.8420, tgt: true },
        { t: 'depot', n: 'Depot latihan Timur', lat: -6.2150, lon: 106.8750, tgt: true },
      ],
      mission: { title: 'Latihan Serangan Udara (fiksi)', atk: 1, bomber: 'pengebom', count: 6, time: 480, from: 345,
        desc: 'Skenario latihan fiksi: MERAH mengebom dua depot latihan, BIRU mempertahankannya.' } },
    { id: 'bandung', name: 'Bandung — Bandung Lautan Api, 1946', lat: -6.9300, lon: 107.6100, base: 1100, bots: [['zero'], ['spit']],
      bases: [{ n: 'Lapangan darurat Ciparay (fiksi)', lat: -6.9900, lon: 107.6700, rot: 90 }, { n: 'Lapangan terbang Andir', lat: -6.9040, lon: 107.5700, rot: 110 }],
      landmarks: [
        { t: 'sate', n: 'Gedung Sate', lat: -6.9025, lon: 107.6187 },
        { t: 'depot', n: 'Gudang amunisi Dayeuhkolot', lat: -6.9850, lon: 107.6250, tgt: true },
        { t: 'depot', n: 'Lapangan terbang Andir', lat: -6.9006, lon: 107.5764, tgt: true },
      ],
      mission: { title: 'Bandung Lautan Api, Maret 1946', atk: 0, bomber: 'kate', count: 6, time: 480, from: 200,
        desc: 'BIRU menyerang gudang amunisi Dayeuhkolot dan lapangan terbang Andir yang dikuasai lawan; MERAH mempertahankannya. Disederhanakan: gudang Dayeuhkolot aslinya diledakkan dari darat oleh pejuang, bukan dari udara.' } },
    { id: 'surabaya', name: 'Surabaya — 10 November 1945', lat: -7.2300, lon: 112.7450, bots: [['zero'], ['spit']],
      bases: [{ n: 'Lapangan terbang Morokrembangan', lat: -7.2230, lon: 112.7150, rot: 100 }, { n: 'Lapangan darurat Kamal (fiksi)', lat: -7.1650, lon: 112.7250, rot: 90 }],
      landmarks: [
        { t: 'tugu', n: 'Tugu Pahlawan', lat: -7.2459, lon: 112.7378 },
        { t: 'bridge', n: 'Jembatan Merah', a: [-7.2357, 112.7377], b: [-7.2357, 112.7383], w: 12, h: 5, color: 0xb02a22 },
        { t: 'bridge', n: 'Jembatan Suramadu', a: [-7.2060, 112.7780], b: [-7.1580, 112.7810], w: 30, h: 35, pylon: 140, color: 0xc8ccd0 },
        { t: 'depot', n: 'Pos pertahanan kota', lat: -7.2420, lon: 112.7420, tgt: true },
        { t: 'depot', n: 'Gudang pelabuhan Tanjung Perak', lat: -7.2050, lon: 112.7330, tgt: true },
      ],
      mission: { title: 'Pertempuran Surabaya, November 1945', atk: 1, bomber: 'mosquito', count: 6, time: 480, from: 20,
        desc: 'Pesawat Inggris menyerang pos pertahanan dan pelabuhan dari arah laut. BIRU bertahan, MERAH menyerang. Disederhanakan: pada 1945 pihak Indonesia nyaris tidak memiliki pesawat tempur; di sini BIRU memakai pesawat bekas Jepang.' } },
    { id: 'pearl', name: 'Pearl Harbor, Hawaii — 1941', lat: 21.3617, lon: -157.9538, bots: [['p51'], ['zero']],
      bases: [{ n: 'NAS Ford Island', lat: 21.3640, lon: -157.9610, rot: 40 }, { n: 'Kapal induk Jepang', off: [1000, 9000], rot: 90, carrier: true }],
      landmarks: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ t: 'ship', n: `Kapal perang ${i + 1}`, lat: 21.3585 + i * 0.00108, lon: -157.9575 + i * 0.00122, rot: 48, len: 185, tgt: i % 2 === 0 })),
      mission: { title: 'Serangan Pearl Harbor, 7 Desember 1941', atk: 1, bomber: 'kate', count: 8, time: 480, from: 350,
        desc: 'Pengebom Jepang menuju deretan kapal perang (Battleship Row). BIRU melindungi armada, MERAH menyerang.' } },
    { id: 'london', name: 'London — The Blitz, 1940', lat: 51.5020, lon: -0.0900, bots: [['spit'], ['bf109']],
      bases: [{ n: 'Lapangan udara RAF (fiksi)', lat: 51.5080, lon: -0.1750, rot: 90 }, { n: 'Lapangan udara Luftwaffe (fiksi)', lat: 51.4700, lon: 0.0200, rot: 90 }],
      landmarks: [
        { t: 'bigben', n: 'Big Ben', lat: 51.5007, lon: -0.1246 },
        { t: 'towerbridge', n: 'Tower Bridge', lat: 51.5055, lon: -0.0754, rot: 80 },
        { t: 'stpaul', n: 'Katedral St Paul', lat: 51.5138, lon: -0.0984, rot: 15 },
        { t: 'depot', n: 'Dermaga Docklands', lat: 51.5050, lon: -0.0250, tgt: true },
        { t: 'depot', n: 'Pembangkit listrik Battersea', lat: 51.4816, lon: -0.1447, tgt: true },
      ],
      mission: { title: 'The Blitz, September 1940', atk: 1, bomber: 'he111', count: 6, time: 480, from: 120,
        desc: 'Pengebom Luftwaffe menyasar dermaga dan pembangkit listrik London. BIRU (RAF) bertahan, MERAH menyerang.' } },
    { id: 'midway', name: 'Atol Midway — 1942', lat: 28.21, lon: -177.37, bots: [['p51'], ['zero']],
      bases: [{ n: 'Lapangan terbang Eastern Island', lat: 28.2085, lon: -177.3310, rot: 60 }, { n: 'Kapal induk cadangan (fiksi)', off: [-7500, -2500], rot: 130, carrier: true }],
      landmarks: [0, 1, 2, 3].map((i) => ({ t: 'carrier', n: `Kapal induk ${['Akagi', 'Kaga', 'Soryu', 'Hiryu'][i]}`, off: [-5500 + (i % 2) * 1500, -5000 + Math.floor(i / 2) * 1800], rot: 130, tgt: true })),
      mission: { title: 'Pertempuran Midway, 4 Juni 1942', atk: 0, bomber: 'sbd', count: 8, time: 480, from: 150,
        desc: 'Pengebom tukik AS menyerang empat kapal induk Jepang. BIRU menyerang, MERAH bertahan. Jarak dipadatkan: aslinya armada Jepang berada ratusan kilometer dari atol.' } },
    { id: 'yalu', name: 'MiG Alley — Sungai Yalu, Korea 1951', lat: 40.115, lon: 124.393, bots: [['f86'], ['mig15']],
      bases: [{ n: 'Lapangan darurat PBB (fiksi)', lat: 40.0450, lon: 124.4600, rot: 60 }, { n: 'Lapangan terbang Sinuiju', lat: 40.0880, lon: 124.4150, rot: 20 }],
      landmarks: [
        { t: 'bridge', n: 'Jembatan Sungai Yalu', a: [40.1113, 124.3958], b: [40.1187, 124.3903], w: 14, h: 14, color: 0x4a4f55, tgt: true },
        { t: 'depot', n: 'Depot Sinuiju', lat: 40.1000, lon: 124.4000, tgt: true },
      ],
      mission: { title: 'Pengeboman Jembatan Yalu, 1951', atk: 0, bomber: 'b29', count: 6, time: 480, from: 170,
        desc: 'B-29 menuju jembatan dan depot di Sungai Yalu. BIRU menyerang, MERAH mencegat dengan MiG.' } },
      // Peta fiksi: kota pencakar langit buatan program (tanpa citra satelit). Koordinat landmark dalam meter [x timur, z selatan].
    { id: 'taharica', name: 'Taharica City — kota pencakar langit (peta fiksi)', lat: 0, lon: 0, synthetic: true, relief: 1, base: 0, bots: [['f16', 'su30', 'rafale'], ['f4', 'mig21', 'su35']],
      bases: [{ n: 'Bandara Taharica Barat', off: [-6500, -1500], rot: 0 }, { n: 'Bandara Taharica Timur', off: [6500, -1500], rot: 0 }],
      landmarks: [
        { t: 'site', n: 'Menara Taharica', off: [80, 80], h: 600, hp: 999999 },
        { t: 'site', n: 'Menara Kembar Taharica', off: [560, -400], h: 390, hp: 999999 },
        { t: 'site', n: 'Balai Kota', off: [-560, 400], h: 100, hp: 999999 },
        { t: 'stadium', n: 'Stadion Taharica', off: [-2300, -4300] },
        { t: 'depot', n: 'Depot Utara', off: [1500, -5600], tgt: true },
        { t: 'depot', n: 'Pelabuhan Selatan', off: [-1200, 6300], tgt: true },
        { t: 'depot', n: 'Kilang Timur', off: [5200, 3600], tgt: true },
      ],
      mission: { title: 'Serangan ke Taharica City (fiksi)', atk: 1, bomber: 'pengebom', count: 6, time: 480, from: 30,
        desc: 'Skenario fiksi: MERAH mengebom depot, pelabuhan, dan kilang di pinggir kota; BIRU mempertahankannya. Hati-hati, gedung-gedungnya bisa ditabrak.' } },
];
  const STRUCT_HP = { ship: 400, carrier: 500, bridge: 500, depot: 400 };

  // lat/lon → koordinat lokal [x timur, z selatan] dalam meter (pusat peta = 0,0)
  const M_PER_DEG = 111319.49;
  function toLocal(map, lat, lon) {
    return [(lon - map.lon) * M_PER_DEG * Math.cos(map.lat * Math.PI / 180), -(lat - map.lat) * M_PER_DEG];
  }
  const pointOf = (map, o) => { // titik di luar arena ditarik ke dalam (maks. 85% radius arena)
    const p = pointRaw(map, o), d = Math.hypot(p[0], p[1]), lim = 8000 * 0.85;
    return d > lim ? [p[0] * lim / d, p[1] * lim / d] : p;
  };
  const pointRaw = (map, o) => {
    if (o.off) return o.off.slice();
    if (o.a) { const a = toLocal(map, o.a[0], o.a[1]), b = toLocal(map, o.b[0], o.b[1]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
    return toLocal(map, o.lat, o.lon);
  };
  // Pangkalan kedua tim didekatkan (jarak paling jauh 5 km) supaya pertempuran cepat dimulai; peta berkapal induk dibiarkan
  MAPS.forEach((m) => {
    if (m.bases.some((b) => b.carrier)) return;
    const a = pointOf(m, m.bases[0]), b = pointOf(m, m.bases[1]), d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = 5000 / d;
    if (k >= 1) return;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    m.bases[0].off = [Math.round(mx + (a[0] - mx) * k), Math.round(mz + (a[1] - mz) * k)]; m.bases[1].off = [Math.round(mx + (b[0] - mx) * k), Math.round(mz + (b[1] - mz) * k)];
  });
  // Penjaga darat tiap peta: [id, tim (2 = netral), x, z]
  const groundUnits = (m, mode) => {
    const a = pointOf(m, m.bases[0]), b = pointOf(m, m.bases[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, out = [];
    if (mode === 'boss') { // tiga dinosaurus datang dari luar kota
      const lm = m.landmarks.map((l) => pointOf(m, l)), cx = lm.reduce((s, p) => s + p[0], 0) / lm.length, cz = lm.reduce((s, p) => s + p[1], 0) / lm.length;
      return ['dino_boss', 'dino_boss_brachio', 'dino_boss_tricera'].map((id, i) => { const an = 0.4 + i * 2.1; return [id, 2, Math.round(cx + Math.sin(an) * 3000), Math.round(cz - Math.cos(an) * 3000)]; });
    }
    if (mode !== 'mission' && mode !== 'bots') return []; // meriam pertahanan udara hanya di misi realistik dan dogfight dengan bot
    [a, b].forEach((p, t) => { const o = t ? a : b, dx = o[0] - p[0], dz = o[1] - p[1], d = Math.hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d;
      out.push(['aa', t, p[0] + nx * 450, p[1] + nz * 450], ['aa', t, p[0] - nx * 450, p[1] - nz * 450]); // penjaga pangkalan
      const fx = p[0] + dx * 0.22 + nx * 1500 * (t ? -1 : 1), fz = p[1] + dz * 0.22 + nz * 1500 * (t ? -1 : 1); out.push(['aa', t, fx, fz], ['aa', t, fx + 160, fz + 90]); }); // pos militer depan
    // dinosaurus hanya muncul di mode Bos dinosaurus
    if (false) ['dino_trex', 'dino_brachio', 'dino_tricera'].forEach((id, i) => { const an = 0.7 + i * 2.1, r = 2300 + i * 500; out.push([id, 2, mx + Math.sin(an) * r, mz - Math.cos(an) * r]); });
    return out.map((u) => [u[0], u[1], Math.round(u[2]), Math.round(u[3])]);
  };
  const EMOTES = ['😂 Terlalu mudah!', '👋 Dadah!', '🎯 Kena kau!', '😱 Ampun!', '🔥 Panas ya?', '🐔 Jangan kabur!', '👍 Mantap!', '🙏 Maaf!'];
  // Pilihan muatan senjata sebelum terbang; berat muatan memengaruhi kelincahan
  const LOADOUTS = { std: 'Standar', aa: 'Udara-ke-udara', ag: 'Serang darat', light: 'Ringan (lebih lincah)' };
  const loadAmmo = (sp, lo) => sp.weapons.map((w) => {
    if (w.type === 'gun' || !LOADOUTS[lo] || lo === 'std') return w.ammo;
    if (lo === 'light') return 0;
    if (lo === 'aa') return w.type === 'missile' ? Math.ceil(w.ammo * 1.5) : 0;
    return w.type === 'bomb' ? w.ammo * 2 : w.type === 'rocket' ? Math.ceil(w.ammo * 1.5) : Math.floor(w.ammo / 2);
  });
  const loadFactor = (sp, ammo) => { // 1,08 = tanpa muatan; turun sampai 0,8 bila sangat berat
    let kg = 0; sp.weapons.forEach((w, i) => { const n = ammo[i] || 0; kg += n * (w.type === 'bomb' ? 250 : w.type === 'missile' ? 90 : w.type === 'rocket' ? 60 : 0); });
    return Math.max(0.8, Math.min(1.08, 1.08 - kg / (sp.kind === 'jet' ? 9000 : 4000)));
  };
  ALL.forEach((p) => Object.assign(p.vis, LOOK[p.id]));
  const structHp = (l) => l.hp || STRUCT_HP[l.t] || 600;

  const DATA = { groundUnits, EMOTES, LOADOUTS, loadAmmo, loadFactor,  PLANES, NPCS, ALL, MAPS, planeIndex, toLocal, pointOf, structHp, ARENA: 8000 /* arena 16×16 km (dulu 24×24) */, REARM: { radius: 700, lowAlt: 250, cooldown: 15 }, RELIEF: 1.6, MAX_BOTS: 5,
    MODES: { pvp: 'Dogfight antar pemain', bots: 'Dogfight dengan bot', mission: 'Misi realistik', ctf: 'Rebut bendera', dm: 'Deathmatch (semua lawan semua)', race: 'Balapan (lewati cincin)', boss: 'Dinosaurus menyerang kota (kerja sama)' },
    BOSS: { time: 480, bld: 1, lm: 8 }, // kota 100%: tiap gedung yang diinjak −1, tiap landmark −8
    RACE: { rings: 10, radius: 170, time: 600 },
    raceRings: (map) => Array.from({ length: 10 }, (_, i) => { const a = i / 10 * Math.PI * 2, r = 4200 + 1300 * Math.sin(i * 2.3); return [Math.round(r * Math.sin(a)), Math.round((map.base || 0) + 950 + 350 * Math.sin(i * 1.9)), Math.round(-r * Math.cos(a))]; }),
    DM: { goal: 10, time: 480 }, // deathmatch: menang pada 10 kemenangan atau skor tertinggi saat 8 menit habis
    // Meriam pertahanan udara menurut era sesi: jarak (m), kerusakan per kena, jeda tembak (dtk), ketepatan maksimum
    AA_ERA: { ww2: { range: 1400, dmg: 3, rate: 0.6, acc: 0.25 }, cold: { range: 2000, dmg: 4, rate: 0.45, acc: 0.35 }, modern: { range: 2600, dmg: 5, rate: 0.4, acc: 0.45 }, all: { range: 2600, dmg: 5, rate: 0.4, acc: 0.45 } },
    // Tingkat kesulitan bot: kecepatan belok, ketepatan bidik, sebaran peluru, jarak tembak, jeda tembak (× interval senjata), misil
    BOT_LV: { easy: { n: 'Mudah', turn: 0.3, aim: 0.14, spread: 0.09, range: 550, rate: 4, msl: 0, speed: 0.62 },
      med: { n: 'Sedang', turn: 0.4, aim: 0.09, spread: 0.055, range: 750, rate: 3, msl: 1, speed: 0.67 },
      hard: { n: 'Sulit', turn: 0.5, aim: 0.06, spread: 0.03, range: 900, rate: 2, msl: 1, speed: 0.72 } },
    ERAS: { all: 'Semua era', ww2: 'Perang Dunia II', cold: 'Perang Dingin', modern: 'Modern' },
    CTF: { time: 300, radius: 350, alt: 1500, drain: 5 / 3, deliver: 25 }, // poin lawan −5 tiap 3 detik selama bendera dipegang
    TIMES: [0, 3, 5, 8, 10, 15, 20], // pilihan lama permainan (menit); 0 = bawaan mode
    // Bangunan penting tempat bendera muncul (indeks landmark)
    flagSites: (map) => { const named = map.landmarks.map((l, i) => i).filter((i) => map.landmarks[i].n); const civ = named.filter((i) => !map.landmarks[i].tgt); return civ.length >= 2 ? civ : named; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA;
  else root.GAME_DATA = DATA;
})(typeof self !== 'undefined' ? self : this);

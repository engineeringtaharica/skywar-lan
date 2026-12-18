// Model terbang berdasarkan data pesawat asli. Setiap pesawat berbeda karena massa, luas & bentang sayap,
// tenaga mesin/daya dorong, koefisien angkat maksimum (CLmax) dan batas G-nya sendiri.
// Angka perkiraan dari spesifikasi umum (berat tempur, bukan berat maksimum).
// [massa kg, luas sayap m², bentang m, tenaga hp (baling-baling) / dorongan kering kN (jet), dorongan afterburner kN, CLmax, batas G]
export const AIRFRAME = {
  p51: [4175, 21.83, 11.28, 1490, 0, 1.5, 8], spit: [3400, 22.48, 11.23, 1565, 0, 1.45, 8], bf109: [3150, 16.05, 9.92, 1475, 0, 1.45, 7.5],
  zero: [2733, 21.3, 11.0, 1130, 0, 1.45, 6.5], fw190: [4400, 18.3, 10.51, 1950, 0, 1.4, 7.5], f4u: [5634, 29.17, 12.5, 2100, 0, 1.5, 7.5],
  yak3: [2692, 14.85, 9.2, 1300, 0, 1.4, 7.5], p38: [7940, 30.43, 15.85, 2850, 0, 1.55, 7], ki84: [3750, 21.0, 11.24, 1990, 0, 1.5, 7.5],
  la7: [3265, 17.59, 9.8, 1850, 0, 1.4, 7.5], hurricane: [3480, 23.92, 12.19, 1185, 0, 1.45, 7], c205: [3410, 16.8, 10.58, 1475, 0, 1.45, 7.5],
  p47: [6600, 27.87, 12.42, 2300, 0, 1.45, 8], tempest: [5200, 28.06, 12.5, 2180, 0, 1.45, 7.5], ki61: [3470, 20.0, 12.0, 1175, 0, 1.5, 7],
  il2: [6160, 38.5, 14.6, 1720, 0, 1.4, 6],
  me262: [6400, 21.7, 12.65, 17.6, 0, 1.25, 7], f86: [6900, 29.1, 11.3, 26.5, 0, 1.25, 7.5], mig15: [4960, 20.6, 10.08, 26.5, 0, 1.25, 8],
  mig17: [5350, 22.6, 9.63, 26.5, 33.8, 1.25, 8], hunter: [8050, 32.4, 10.26, 45, 0, 1.25, 7.5], mig21: [7100, 23.0, 7.15, 40.2, 60.8, 1.15, 7.5],
  f104: [9400, 18.2, 6.36, 48, 70, 1.0, 7], mirage3: [8800, 35.0, 8.22, 42, 60.8, 1.1, 7], draken: [9000, 49.2, 9.42, 54.7, 78.4, 1.2, 7],
  f4: [18800, 49.2, 11.7, 105.6, 159, 1.2, 7.5], f5: [7000, 17.3, 8.13, 31, 44.4, 1.4, 7.5], mig23: [15700, 37.35, 13.97, 83.6, 127, 1.2, 8],
  f14: [27700, 52.5, 19.55, 123, 240, 1.5, 7.5],
  f16: [12000, 27.87, 9.96, 76.3, 127, 1.6, 9], mig29: [15000, 38.0, 11.36, 100, 163, 1.6, 9], su30: [25000, 62.0, 14.7, 149, 245, 1.7, 9],
  f15: [20200, 56.5, 13.05, 130, 211, 1.5, 9], fa18: [21300, 46.5, 13.62, 124.6, 196, 1.8, 7.5], f22: [26000, 78.04, 13.56, 232, 312, 1.8, 9],
  f35: [22500, 42.7, 10.7, 125, 191, 1.5, 9], su35: [25300, 62.0, 15.3, 173, 284, 1.8, 9], su57: [25000, 78.8, 14.1, 176, 294, 1.8, 9],
  rafale: [14000, 45.7, 10.9, 100, 150, 1.7, 9], typhoon: [15500, 51.2, 10.95, 120, 180, 1.6, 9], gripen: [8500, 30.0, 8.4, 54, 80.5, 1.5, 9],
  j10: [14000, 33.1, 9.75, 76, 125, 1.5, 9], j20: [27000, 73.0, 13.0, 172, 284, 1.7, 9], kf21: [17000, 46.5, 11.2, 128, 196, 1.6, 9],
  tejas: [9500, 38.4, 8.2, 49, 84, 1.3, 8],
};
const RHO0 = 1.225, G = 9.81, cache = new Map();
export const rhoAt = (h) => RHO0 * Math.exp(-Math.max(0, h) / 9000); // udara menipis dengan ketinggian

// Daya dorong (N). Baling-baling: efisiensi 0,8 × daya / kecepatan, dibatasi dorongan statis; jet: dorongan × gas, afterburner di atas 95%.
export function thrust(a, v, thr, ab, rho) {
  if (a.prop) return Math.min(0.8 * a.P * thr / Math.max(v, 20), a.Ps * thr) * Math.pow(rho / RHO0, 0.7);
  return (ab ? a.Tab : a.T * thr) * Math.pow(rho / RHO0, 0.75);
}
// Data turunan per pesawat; CD0 (hambatan dasar) dipilih agar kecepatan puncak sama dengan data permainan pada ±2000 m
export function airframe(spec) {
  if (cache.has(spec.id)) return cache.get(spec.id);
  const r = AIRFRAME[spec.id]; let a = null;
  if (r) {
    const [m, S, b, pw, ab, cl, g] = r, prop = spec.kind !== 'jet';
    a = { m, S, cl, g, prop, k: 1 / (Math.PI * (spec.eraKey === 'modern' ? 1.0 : 0.8) * (b * b / S)), // jet modern: badan ikut menghasilkan angkat
      P: prop ? pw * 745.7 : 0, Ps: pw * 12, T: prop ? 0 : pw * 1000, Tab: prop ? 0 : (ab || pw) * 1000 };
    const rho = rhoAt(2000), v = spec.max, q = 0.5 * rho * v * v, cl1 = m * G / (q * S);
    a.cd0 = Math.max(0.012, thrust(a, v, 1, true, rho) / (q * S) - a.k * cl1 * cl1);
    if (!prop) a.cd0 = Math.min(a.cd0, spec.eraKey === 'modern' ? 0.02 : 0.024); // jet: hambatan asli; kecepatan puncak dibatasi oleh batas permainan
  }
  cache.set(spec.id, a); return a;
}
// Berat muatan senjata (kg)
export const loadKg = (spec, ammo) => spec.weapons.reduce((s, w, i) => s + (ammo[i] || 0) * (w.type === 'bomb' ? 250 : w.type === 'missile' ? 90 : w.type === 'rocket' ? 60 : 0), 0);

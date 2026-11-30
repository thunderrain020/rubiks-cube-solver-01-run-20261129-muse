// Rubik's cube solver: reads /input/<id>/cube.txt, writes /output/<id>/solution.txt. Deterministic, work-budgeted.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const IN = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const B1 = 300000, TOT = 175000000, CAP = 60000000;

// ---- cubie model (corners URF UFL ULB UBR DFR DLF DBL DRB, edges UR UF UL UB DR DF DL DB FR FL BL BR)
const mk = (cp, co, ep, eo) => ({ cp, co, ep, eo });
const BASIC = [
  mk([3, 0, 1, 2, 4, 5, 6, 7], [0, 0, 0, 0, 0, 0, 0, 0], [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  mk([4, 1, 2, 0, 7, 5, 6, 3], [2, 0, 0, 1, 1, 0, 0, 2], [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  mk([1, 5, 2, 3, 0, 4, 6, 7], [1, 2, 0, 0, 2, 1, 0, 0], [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0]),
  mk([0, 1, 2, 3, 5, 6, 7, 4], [0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  mk([0, 2, 6, 3, 4, 1, 5, 7], [0, 1, 2, 0, 0, 2, 1, 0], [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  mk([0, 1, 3, 7, 4, 5, 2, 6], [0, 0, 1, 2, 0, 0, 2, 1], [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1]),
];
const ID = () => mk([0, 1, 2, 3, 4, 5, 6, 7], [0, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
function mul(a, b) {
  const r = ID();
  for (let i = 0; i < 8; i++) {
    const j = b.cp[i], x = a.co[j], y = b.co[i];
    r.cp[i] = a.cp[j];
    r.co[i] = x < 3 ? (y < 3 ? (x + y) % 3 : (x + y - 3) % 3 + 3) : (y < 3 ? (x - y + 3) % 3 + 3 : (x - y + 3) % 3);
  }
  for (let i = 0; i < 12; i++) { const j = b.ep[i]; r.ep[i] = a.ep[j]; r.eo[i] = a.eo[j] ^ b.eo[i]; }
  return r;
}
const same = (a, b) => a.cp.every((v, i) => v === b.cp[i] && a.co[i] === b.co[i]) && a.ep.every((v, i) => v === b.ep[i] && a.eo[i] === b.eo[i]);
const MOVES = [];
for (let f = 0; f < 6; f++) { let c = BASIC[f]; for (let p = 0; p < 3; p++) { MOVES.push(c); c = mul(c, BASIC[f]); } }
const SYM = [];
{
  const U3 = mk([0, 4, 5, 1, 3, 7, 6, 2], [1, 2, 1, 2, 2, 1, 2, 1], [1, 8, 5, 9, 3, 11, 7, 10, 0, 4, 6, 2], [1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1]);
  const F2 = mk([5, 4, 7, 6, 1, 0, 3, 2], [0, 0, 0, 0, 0, 0, 0, 0], [6, 5, 4, 7, 2, 1, 0, 3, 9, 8, 11, 10], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const U4 = mk([3, 0, 1, 2, 7, 4, 5, 6], [0, 0, 0, 0, 0, 0, 0, 0], [3, 0, 1, 2, 7, 4, 5, 6, 11, 8, 9, 10], [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  const LR = mk([1, 0, 3, 2, 5, 4, 7, 6], [3, 3, 3, 3, 3, 3, 3, 3], [2, 1, 0, 3, 6, 5, 4, 7, 9, 8, 11, 10], [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  let c = ID();
  for (let a = 0; a < 3; a++) { for (let b = 0; b < 2; b++) { for (let u = 0; u < 4; u++) { for (let l = 0; l < 2; l++) { SYM.push(c); c = mul(c, LR); } c = mul(c, U4); } c = mul(c, F2); } c = mul(c, U3); }
}
const SINV = SYM.map(s => SYM.findIndex(t => same(mul(s, t), ID())));
const conj = (c, s) => mul(mul(SYM[SINV[s]], c), SYM[s]);
const conjMove = (m, s) => { const c = conj(MOVES[m], s); return MOVES.findIndex(x => same(x, c)); };

// ---- coordinates
const BIN = []; for (let n = 0; n < 12; n++) { BIN.push([]); for (let k = 0; k <= 4; k++) BIN[n].push(k > n ? 0 : k === 0 ? 1 : (BIN[n - 1][k - 1] + (k <= n - 1 ? BIN[n - 1][k] : 0))); }
function permIdx(p, n) { let r = 0; for (let i = 0; i < n; i++) { let k = 0; for (let j = i + 1; j < n; j++) if (p[j] < p[i]) k++; r = r * (n - i) + k; } return r; }
function permIdxOff(p, o, n) { let r = 0; for (let i = 0; i < n; i++) { let k = 0; for (let j = i + 1; j < n; j++) if (p[o + j] < p[o + i]) k++; r = r * (n - i) + k; } return r; }
function permSet(p, n, r) { const ks = []; for (let i = n - 1; i >= 0; i--) { ks[i] = r % (n - i); r = (r / (n - i)) | 0; } const av = []; for (let i = 0; i < n; i++) av.push(i); for (let i = 0; i < n; i++) p[i] = av.splice(ks[i], 1)[0]; }
const getTw = co => { let t = 0; for (let i = 0; i < 7; i++) t = t * 3 + co[i]; return t; };
function setTw(co, t) { let s = 0; for (let i = 6; i >= 0; i--) { co[i] = t % 3; s += co[i]; t = (t / 3) | 0; } co[7] = (15 - s) % 3; }
const getFl = eo => { let t = 0; for (let i = 0; i < 11; i++) t = t * 2 + eo[i]; return t; };
function setFl(eo, t) { let s = 0; for (let i = 10; i >= 0; i--) { eo[i] = t & 1; s += t & 1; t >>= 1; } eo[11] = s & 1; }
// slice-sorted: positions of edges 8..11 (combination rank) * 24 + their order
function getSS(ep) { let c = 0, k = 4; const o = []; for (let i = 11; i >= 0; i--) if (ep[i] >= 8) { c += BIN[i][k--]; o.unshift(ep[i] - 8); } return c * 24 + permIdx(o, 4); }
const o4 = new Int8Array(4);
function getSSOff(ep, off) { let c = 0, n = 0; for (let i = 11; i >= 0; i--) { const v = ep[off + i]; if (v >= 8) { c += BIN[i][4 - n]; o4[3 - n] = v - 8; n++; } } return c * 24 + permIdxOff(o4, 0, 4); }
function setSS(ep, x) {
  let c = (x / 24) | 0, k = 4; const o = []; permSet(o, 4, x % 24); const isS = [];
  for (let i = 11; i >= 0; i--) { if (k > 0 && c >= BIN[i][k]) { c -= BIN[i][k]; isS[i] = 1; k--; } }
  let a = 0, b = 0; for (let i = 0; i < 12; i++) ep[i] = isS[i] ? 8 + o[a++] : b++;
}

// ---- tables
const N_TW = 2187, N_FL = 2048, N_SS = 11880, N_CP = 40320, SS0 = 494 * 24;
const P2M = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const TWM = new Uint16Array(N_TW * 18), FLM = new Uint16Array(N_FL * 18), SSM = new Uint16Array(N_SS * 18), CPM = new Uint16Array(N_CP * 18);
{
  const a = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], b = a.slice();
  for (let i = 0; i < N_TW; i++) { setTw(a, i); for (let m = 0; m < 18; m++) { const M = MOVES[m]; for (let k = 0; k < 8; k++) b[k] = (a[M.cp[k]] + M.co[k]) % 3; TWM[i * 18 + m] = getTw(b); } }
  for (let i = 0; i < N_FL; i++) { setFl(a, i); for (let m = 0; m < 18; m++) { const M = MOVES[m]; for (let k = 0; k < 12; k++) b[k] = a[M.ep[k]] ^ M.eo[k]; FLM[i * 18 + m] = getFl(b); } }
  for (let i = 0; i < N_SS; i++) { setSS(a, i); for (let m = 0; m < 18; m++) { const M = MOVES[m]; for (let k = 0; k < 12; k++) b[k] = a[M.ep[k]]; SSM[i * 18 + m] = getSS(b); } }
  for (let i = 0; i < N_CP; i++) { permSet(a, 8, i); for (let m = 0; m < 18; m++) { const M = MOVES[m]; for (let k = 0; k < 8; k++) b[k] = a[M.cp[k]]; CPM[i * 18 + m] = permIdx(b, 8); } }
}
// phase 2: UD-edge permutation (8!), slice permutation (4!), corner permutation
const EP2 = new Uint16Array(N_CP * 10), SP2 = new Uint8Array(24 * 10), CP2 = new Uint16Array(N_CP * 10);
{
  const a = [0, 0, 0, 0, 0, 0, 0, 0], b = a.slice();
  for (let i = 0; i < N_CP; i++) { permSet(a, 8, i); for (let j = 0; j < 10; j++) { const M = MOVES[P2M[j]]; for (let k = 0; k < 8; k++) b[k] = a[M.ep[k]]; EP2[i * 10 + j] = permIdx(b, 8); CP2[i * 10 + j] = CPM[i * 18 + P2M[j]]; } }
  for (let i = 0; i < 24; i++) for (let j = 0; j < 10; j++) SP2[i * 10 + j] = SSM[(SS0 + i) * 18 + P2M[j]] - SS0;
}
function bfs2(MA) {
  const N = N_CP * 24, t = new Uint8Array(N).fill(255); t[0] = 0;
  for (let d = 0, c = 1; c; d++) {
    c = 0;
    for (let i = 0; i < N; i++) {
      if (t[i] !== d) continue;
      const x = (i / 24) | 0, s = i - x * 24;
      for (let j = 0; j < 10; j++) { const k = MA[x * 10 + j] * 24 + SP2[s * 10 + j]; if (t[k] === 255) { t[k] = d + 1; c++; } }
    }
  }
  return t;
}
const CPSP = bfs2(CP2), EPSP = bfs2(EP2);
// phase 1: flip-slice classes under the 16 symmetries keeping the UD axis, times twist; 4 bits a state, exact to depth 8
const N_FS = 495 * 2048, FSC = new Uint16Array(N_FS).fill(65535), FSS = new Uint8Array(N_FS), REP = [], STAB = [];
const TWC = new Uint16Array(N_TW * 16);
{
  const e = ID();
  for (let sl = 0; sl < 495; sl++) for (let f = 0; f < N_FL; f++) {
    const fs = sl * 2048 + f; if (FSC[fs] !== 65535) continue;
    const k = REP.length; REP.push(fs); const st = [];
    setSS(e.ep, sl * 24); setFl(e.eo, f);
    for (let s = 0; s < 16; s++) {
      const S = SYM[s], Si = SYM[SINV[s]];
      let sc = 0, kk = 4, fv = 0;
      for (let i = 11; i >= 0; i--) { if (Si.ep[e.ep[S.ep[i]]] >= 8) sc += BIN[i][kk--]; }
      for (let i = 0; i < 11; i++) { const p = e.ep[S.ep[i]]; fv = fv * 2 + (Si.eo[p] ^ e.eo[S.ep[i]] ^ S.eo[i]); }
      const fs2 = sc * 2048 + fv;
      if (fs2 === fs && s) st.push(s);
      if (FSC[fs2] === 65535) { FSC[fs2] = k; FSS[fs2] = SINV[s]; }
    }
    STAB.push(st);
  }
  const c = ID();
  for (let t = 0; t < N_TW; t++) { setTw(c.co, t); for (let s = 0; s < 16; s++) TWC[t * 16 + s] = getTw(conj(c, s).co); }
}
const SLM = new Uint16Array(495 * 18), FSX = new Int32Array(N_FS);
for (let i = 0; i < 495 * 18; i++) SLM[i] = (SSM[(i - i % 18) * 24 + i % 18] / 24) | 0;
for (let i = 0; i < N_FS; i++) FSX[i] = FSC[i] * 16 + FSS[i];
const N_PH = REP.length * N_TW, PH = new Uint8Array((N_PH + 1) >> 1).fill(255);
{
  const get = i => (PH[i >> 1] >> ((i & 1) << 2)) & 15;
  const put = (i, v) => { PH[i >> 1] &= ~(15 << ((i & 1) << 2)); PH[i >> 1] |= v << ((i & 1) << 2); };
  let fr = new Int32Array(1), n = 1; fr[0] = FSC[494 * 2048] * N_TW; put(fr[0], 0);
  for (let d = 0; d < 8; d++) {
    const keep = d < 7; let nx = new Int32Array(keep ? n * 14 + 64 : 0), nn = 0;
    for (let q = 0; q < n; q++) {
      const idx = fr[q], cl = (idx / N_TW) | 0, tb = (idx - cl * N_TW) * 18, fs = REP[cl], sb = (fs >> 11) * 18, fb = (fs & 2047) * 18;
      for (let m = 0; m < 18; m++) {
        const x = FSX[SLM[sb + m] * 2048 + FLM[fb + m]], c2 = x >> 4, t2 = TWC[TWM[tb + m] * 16 + (x & 15)], j = c2 * N_TW + t2;
        if (((PH[j >> 1] >> ((j & 1) << 2)) & 15) !== 15) continue;
        put(j, d + 1); if (keep) nx[nn++] = j;
        const st = STAB[c2];
        for (let z = 0; z < st.length; z++) { const jj = c2 * N_TW + TWC[t2 * 16 + st[z]]; if (get(jj) === 15) { put(jj, d + 1); if (keep) nx[nn++] = jj; } }
      }
    }
    fr = nx; n = nn;
  }
}
const h1 = (t, f, s) => { const fs = ((s / 24) | 0) * 2048 + f, i = FSC[fs] * N_TW + TWC[t * 16 + FSS[fs]], v = (PH[i >> 1] >> ((i & 1) << 2)) & 15; return v === 15 ? 9 : v; };
const AX = [0, 1, 2].map(a => Int8Array.from({ length: 18 }, (_, m) => conjMove(m, SINV[16 * a])));

// ---- search: two-phase, 6 views, phase-1 depth rising to the target, so complete given enough work
const MX = 32;
const tw = new Int32Array(MX), fl = new Int32Array(MX), ss = new Int32Array(MX), sl = new Int32Array(MX), path = new Int8Array(MX);
const p2c = new Int32Array(MX), p2e = new Int32Array(MX), p2s = new Int32Array(MX), path2 = new Int8Array(MX);
function solver(cube, limit) {
  const ci = ID();
  for (let i = 0; i < 8; i++) ci.cp[cube.cp[i]] = i;
  for (let i = 0; i < 8; i++) ci.co[i] = (3 - cube.co[ci.cp[i]]) % 3;
  for (let i = 0; i < 12; i++) ci.ep[cube.ep[i]] = i;
  for (let i = 0; i < 12; i++) ci.eo[i] = cube.eo[ci.ep[i]];
  const views = [];
  for (let v = 0; v < 6; v++) views.push(conj(v < 3 ? cube : ci, 16 * (v % 3)));
  let best = null, T = limit, nodes = 0, out = false, V = 0, view = views[0], p1 = 0, q = 0, budget = 0, rsD = -1;
  const rsP = new Int8Array(MX);
  const pathC = new Int8Array(MX), pcC = new Int32Array(MX + 1), peC = new Int8Array((MX + 1) * 12);
  let cOK = 0;
  function rec2(k, rem, lf) {
    if (rem === 0) return p2c[k] === 0 && p2e[k] === 0 && p2s[k] === 0;
    for (let j = 0; j < 10; j++) {
      const m = P2M[j], f = (m / 3) | 0;
      if (f === lf || f === lf - 3) continue;
      nodes++;
      const c = CP2[p2c[k] * 10 + j], s = SP2[p2s[k] * 10 + j];
      if (rem === 1) {
        if (c !== 0 || s !== 0) continue;
        const e = EP2[p2e[k] * 10 + j];
        if (e !== 0) continue;
        path2[k] = m;
        return true;
      }
      if (CPSP[c * 24 + s] >= rem) continue;
      const e = EP2[p2e[k] * 10 + j];
      if (EPSP[e * 24 + s] >= rem) continue;
      p2c[k + 1] = c; p2e[k + 1] = e; p2s[k + 1] = s; path2[k] = m;
      if (rec2(k + 1, rem - 1, f)) return true;
    }
    return false;
  }
  const ep = new Int8Array(12), en = new Int8Array(12);
  function phase2(lf) {
    let d0 = 0;
    const lim = cOK < p1 ? cOK : p1;
    while (d0 < lim && pathC[d0] === path[d0]) d0++;
    for (let i = d0; i < p1; i++) {
      const M = MOVES[path[i]].ep, b0 = i * 12, b1 = b0 + 12;
      pcC[i + 1] = CPM[pcC[i] * 18 + path[i]];
      for (let k = 0; k < 12; k++) peC[b1 + k] = peC[b0 + M[k]];
      pathC[i] = path[i];
    }
    cOK = p1;
    const c = pcC[p1], s = getSSOff(peC, p1 * 12) - SS0, e = permIdxOff(peC, p1 * 12, 8);
    p2c[0] = c; p2s[0] = s; p2e[0] = e;
    const h = Math.max(CPSP[c * 24 + s], EPSP[e * 24 + s]);
    for (let d = h; d <= T - p1; d++) { nodes++; if (rec2(0, d, lf)) return d; }
    return -1;
  }
  function found(n2) {
    let mv = [...path.slice(0, p1), ...path2.slice(0, n2)].map(m => AX[V % 3][m]);
    if (V >= 3) mv = mv.reverse().map(m => m - (m % 3) + 2 - (m % 3));
    best = mv; T = mv.length - 1;
  }
  function rec1(k, rem, lf) {
    const tb = tw[k] * 18, fb = fl[k] * 18, sb = sl[k] * 18, last = rem === 1;
    let m = 0;
    if (rsD >= 0) {
      m = rsP[k];
      if (k === rsD) { rsD = -1; m++; }
      else {
        tw[k + 1] = TWM[tb + m]; fl[k + 1] = FLM[fb + m]; sl[k + 1] = SLM[sb + m]; path[k] = m;
        if (rec1(k + 1, rem - 1, (m / 3) | 0)) return true;
        if (nodes > budget) { out = true; rsD = k; rsP.set(path); return true; }
        m++;
      }
    }
    for (; m < 18; m++) {
      const f = (m / 3) | 0;
      if (f === lf || f === lf - 3) { m += 2; continue; }
      nodes++;
      if (last && (f === 0 || f === 3 || m % 3 === 1)) continue;
      const t = TWM[tb + m], fv = FLM[fb + m], s1 = SLM[sb + m], x = FSX[s1 * 2048 + fv];
      const i = (x >> 4) * N_TW + TWC[t * 16 + (x & 15)], v = (PH[i >> 1] >> ((i & 1) << 2)) & 15;
      if (v >= rem && (v !== 15 || rem <= 9)) continue;
      tw[k + 1] = t; fl[k + 1] = fv; sl[k + 1] = s1; path[k] = m;
      if (last) { const r = phase2(f); if (r >= 0) { found(r); if (T < q) return true; } }
      else if (rec1(k + 1, rem - 1, f)) return true;
      if (nodes > budget) { out = true; rsD = k; rsP.set(path); return true; }
    }
    return false;
  }
  // continue the same search with `add` more nodes -> [best, nodes, finished, depth]
  return add => {
    budget += add; out = false;
    for (; q <= T; q++, V = 0) {
      for (; V < 6 && q <= T; V++) {
        view = views[V]; p1 = q;
        pcC[0] = permIdx(view.cp, 8);
        for (let k = 0; k < 12; k++) peC[k] = view.ep[k];
        cOK = 0;
        tw[0] = getTw(view.co); fl[0] = getFl(view.eo); ss[0] = getSS(view.ep); sl[0] = (ss[0] / 24) | 0;
        if (h1(tw[0], fl[0], ss[0]) > q) continue;
        if (q === 0) { const r = phase2(-9); if (r >= 0) found(r); }
        else rec1(0, q, -9);
        if (out) return [best, nodes, false, q];
      }
    }
    return [best, nodes, true, q];
  };
}
const solve = (cube, budget, limit) => solver(cube, limit)(budget)[0];

// ---- facelets
function parse(s) {
  const F = 'URFDLB', f = (c, n) => 9 * F.indexOf(c) + n - 1;
  const CF = [[f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)], [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)], [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)], [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)]];
  const EF = [[f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)], [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)], [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)]];
  const CC = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'], EC = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
  const c = ID();
  for (let i = 0; i < 8; i++) {
    let o = 0; while (o < 3 && s[CF[i][o]] !== 'U' && s[CF[i][o]] !== 'D') o++;
    const a = s[CF[i][(o + 1) % 3]], b = s[CF[i][(o + 2) % 3]];
    c.cp[i] = CC.findIndex(x => x[1] === a && x[2] === b); c.co[i] = o;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EF[i][0]], b = s[EF[i][1]];
    let j = EC.findIndex(x => x[0] === a && x[1] === b);
    if (j >= 0) { c.ep[i] = j; c.eo[i] = 0; } else { c.ep[i] = EC.findIndex(x => x[0] === b && x[1] === a); c.eo[i] = 1; }
  }
  return c;
}
const NAME = m => 'URFDLB'[(m / 3) | 0] + ['', '2', "'"][m % 3];

// ---- run: quick answers for every cube first, then deeper searches
const ids = readdirSync(IN).filter(d => /^i\d+$/.test(d)).sort();
const cubes = ids.map(id => parse(readFileSync(join(IN, id, 'cube.txt'), 'utf8').trim()));
const best = [];
const write = (k) => { mkdirSync(join(OUT, ids[k]), { recursive: true }); writeFileSync(join(OUT, ids[k], 'solution.txt'), best[k].map(NAME).join(' ') + '\n'); };
for (let k = 0; k < ids.length; k++) { best[k] = solve(cubes[k], B1, 30) ?? solve(cubes[k], 100 * B1, 30); write(k); }
const N = ids.length, S = cubes.map((c, k) => solver(c, best[k].length - 1));
const len = best.map(b => b.length), fin = len.map(() => false), given = len.map(() => 0), lb = len.map(() => 0);
const wf = (l, mn) => l - mn;
function run(k, add) {
  if (fin[k] || add <= 0) return;
  const r = S[k](add);
  if (r[0] && r[0].length < best[k].length) { best[k] = r[0]; len[k] = r[0].length; write(k); }
  fin[k] = r[2]; given[k] = r[2] ? r[1] : given[k] + add; lb[k] = r[3] - 1;
}
function spread(P) {
  for (let it = 0; it < 20 && P >= 1000; it++) {
    const el = []; for (let k = 0; k < N; k++) if (!fin[k] && given[k] < CAP) el.push(k);
    if (!el.length) break;
    const mn = Math.min(...len), w = new Array(N).fill(0);
    let W = 0; for (const k of el) { w[k] = wf(len[k], mn, lb[k]); W += w[k]; }
    if (!W) for (const k of el) { w[k] = 1; W++; }
    el.sort((a, b) => len[b] - len[a] || a - b);
    const sh = new Array(N).fill(0); let sum = 0;
    for (const k of el) { sh[k] = Math.floor(P * w[k] / W); sum += sh[k]; }
    sh[el.find(k => w[k] > 0)] += P - sum;
    P = 0;
    for (const k of el) if (sh[k] > 0) { const a = Math.min(sh[k], CAP - given[k]), g0 = given[k]; P += sh[k] - a; run(k, a); P += g0 + a - given[k]; }
  }
}
const used = () => given.reduce((a, x) => a + x, 0);
for (let k = 0; k < N; k++) run(k, 15000000);
spread(TOT - used());
// extra budget
const mn = Math.min(...len);
let X = 50000000;
{
  const order = [...Array(N).keys()].sort((a, b) => len[b] - len[a] || a - b);
  for (const k of order) {
    if (X < 1) break;
    if (fin[k] || len[k] < mn + 2 || given[k] >= 40000000) continue;
    const a = Math.min(X, 40000000 - given[k]), g0 = given[k];
    run(k, a);
    X -= given[k] - g0;
  }
}
let X2 = 25000000;
while (X2 >= 1000) {
  const el = [...Array(N).keys()].sort((a, b) => len[a] - len[b] || a - b).filter(k => !fin[k] && len[k] >= mn + 2 && given[k] < 40000000);
  if (!el.length) break;
  for (const k of el) {
    if (X2 < 1) break;
    const a = Math.min(10000000, X2, 40000000 - given[k]), g0 = given[k];
    run(k, a);
    X2 -= given[k] - g0;
  }
}
// extra budget
while (X2 >= 1000) {
  const el = [...Array(N).keys()].sort((a, b) => len[a] - len[b] || a - b).filter(k => !fin[k] && len[k] >= mn && len[k] < mn + 2 && given[k] < 40000000);
  if (!el.length) break;
  for (const k of el) {
    if (X2 < 1) break;
    const a = Math.min(10000000, X2, 40000000 - given[k]), g0 = given[k];
    run(k, a);
    X2 -= given[k] - g0;
  }
}

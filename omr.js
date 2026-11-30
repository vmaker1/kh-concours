/* 종이 채점표 사진 읽기 (표시 읽기 · OMR)
 *  - 인쇄: OMR.pageHTML(page) — A4 세로, 여백 20mm 안쪽 170×257mm. 네 귀퉁이 검은 네모 + 아래 '읽기용 표시'(이 장이 누구의 몇 장째인지)
 *  - 읽기: OMR.read(image, pages) — 귀퉁이 네모로 기울기·원근을 바로잡고, 칸마다 잉크 양을 재서 ○/✕(예선) 또는 등위(본선)를 고름
 *    사진은 이 브라우저 안에서만 처리(바깥 서비스로 보내지 않음). 애매한 칸은 사람이 확인하도록 표시
 *  page: { key, kind:'ox'|'rank', max, title, sub, judge, slots:[{ no, mark, gk, sid }] } */
var OMR = (function () {
  var W = 170, H = 257, MK = 7;
  var MKC = [[MK / 2, MK / 2], [W - MK / 2, MK / 2], [W - MK / 2, H - MK / 2], [MK / 2, H - MK / 2]];   // 왼위·오른위·오른아래·왼아래 (시계 방향)
  var NB = 24, BIT = { x0: 18, y: 243, s: 3.2, p: 4.6 };
  var TOP = 40, RH = 6.5, ROWS = 30;

  function hash24(str) { var h = 0x811c9dc5; str = String(str); for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995) >>> 0; h ^= h >>> 15; return h & 0xffffff; }
  function bitsOf(key) { var c = hash24(key), a = []; for (var i = 0; i < NB; i++) a.push((c >>> (NB - 1 - i)) & 1); return a; }
  function ham(a, b) { var d = 0; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; }

  // 칸 배치 (mm, 왼위 귀퉁이 기준)
  function layout(kind, max) {
    var rows = [];
    if (kind === 'ox') {
      for (var c = 0; c < 2; c++) { var x = c ? 87 : 5; for (var r = 0; r < ROWS; r++) rows.push({ i: c * ROWS + r, x: x, y: TOP + r * RH, no: [x, 15], opts: [[x + 15, 13], [x + 28, 13]], memo: [x + 41, 37] }); }
      return { kind: 'ox', per: 60, rows: rows, labels: ['○', '✕'], heads: [[5, 15, '경연순번'], [20, 13, '○ 추천'], [33, 13, '✕'], [46, 37, '메모'], [87, 15, '경연순번'], [102, 13, '○ 추천'], [115, 13, '✕'], [128, 37, '메모']] };
    }
    max = Math.max(2, Math.min(10, +max || 5));
    var bw = max <= 6 ? 13 : 10, x0 = 5, memoX = x0 + 18 + max * bw, heads = [[x0, 18, '경연순번']];
    for (var k = 0; k < max; k++) heads.push([x0 + 18 + k * bw, bw, (k + 1) + '위']);
    heads.push([memoX, 165 - memoX, '메모']);
    for (var r2 = 0; r2 < ROWS; r2++) { var opts = []; for (var j = 0; j < max; j++) opts.push([x0 + 18 + j * bw, bw]); rows.push({ i: r2, x: x0, y: TOP + r2 * RH, no: [x0, 18], opts: opts, memo: [memoX, 165 - memoX] }); }
    return { kind: 'rank', per: 30, max: max, rows: rows, labels: opts.map(function (_, k) { return String(k + 1); }), heads: heads };
  }

  /* ---------- 인쇄 ---------- */
  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function box(x, y, w, h, cls, inner, style) { return '<div class="' + cls + '" style="left:' + x + 'mm;top:' + y + 'mm;width:' + w + 'mm;height:' + h + 'mm;' + (style || '') + '">' + (inner || '') + '</div>'; }
  function pageHTML(pg) {
    var L = layout(pg.kind, pg.max), h = '', n = (pg.slots || []).length;
    MKC.forEach(function (c) { h += box(c[0] - MK / 2, c[1] - MK / 2, MK, MK, 'mk'); });
    h += box(10, 0, 150, 8, 'tt', esc(pg.title));
    h += box(10, 9, 150, 5.5, 'mt', esc(pg.sub || ''));
    h += box(10, 16, 150, 7, 'jn', '<span>심사위원 <b>' + esc(pg.judge || '') + '</b></span><span>서명 ______________</span>' + (pg.kind === 'ox' ? '<span>○ 합계 <b class="ln"></b> 명</span>' : '<span>표시한 사람 <b class="ln"></b> 명</span>'));
    h += box(10, 24.5, 150, 8, 'ins', pg.kind === 'ox'
      ? '사람마다 <b>○ 추천 칸이나 ✕ 칸 하나에만 ✓ 또는 ●</b>로, <b>볼펜·사인펜</b>으로 표시해 주세요. 칸 밖으로 크게 넘지 않게. 고친 곳은 사무국이 사진을 보고 확인합니다.'
      : '사람마다 <b>등위 칸 하나에만 ✓ 또는 ●</b>로, <b>볼펜·사인펜</b>으로 표시해 주세요. 칸 밖으로 크게 넘지 않게. 고친 곳은 사무국이 사진을 보고 확인합니다.');
    L.heads.forEach(function (x) { h += box(x[0], 34, x[1], 6, 'hd', esc(x[2])); });
    L.rows.forEach(function (r, i) {
      var sl = (pg.slots || [])[i], use = !!(sl && sl.no);
      h += box(r.no[0], r.y, r.no[1], RH, 'c no' + (use ? '' : ' off'), use ? '<b>' + esc(sl.no) + '</b>' : '');
      r.opts.forEach(function (o) { h += box(o[0], r.y, o[1], RH, 'c op' + (use ? '' : ' off')); });
      h += box(r.memo[0], r.y, r.memo[1], RH, 'c memo' + (use ? '' : ' off'), use && sl.mark ? '<span>' + esc(sl.mark) + '</span>' : '');
    });
    h += box(5, 236, 160, 5, 'nt', esc(pg.note || '') + (pg.pages > 1 ? ' · ' + pg.page + ' / ' + pg.pages + '장' : ''));
    var bits = bitsOf(pg.key);
    bits.forEach(function (b, i) { h += box(BIT.x0 + i * BIT.p, BIT.y, BIT.s, BIT.s, 'bit' + (b ? ' on' : '')); });
    h += box(BIT.x0 + NB * BIT.p + 3, BIT.y - 0.6, 165 - (BIT.x0 + NB * BIT.p + 3), 4.5, 'bl', '읽기용 표시 · 가리지 마세요');
    return '<div class="pg omrp"><div class="omr">' + h + '</div></div>';
  }

  /* ---------- 읽기 ---------- */
  // 사진 → 회색조 (긴 변 maxSide px)
  function grayOf(img, maxSide) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(1, (maxSide || 1800) / Math.max(iw, ih));
    var w = Math.round(iw * k), h = Math.round(ih * k), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
    var d = g.getImageData(0, 0, w, h).data, out = new Uint8ClampedArray(w * h);
    for (var i = 0, j = 0; i < out.length; i++, j += 4) out[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000;
    return { w: w, h: h, g: out, canvas: cv };
  }
  // 주변 평균보다 확실히 어두우면 잉크 (그림자·조명 차이에 강함)
  function binarize(G, winFrac, C) {
    var w = G.w, h = G.h, g = G.g, I = new Float64Array((w + 1) * (h + 1));
    for (var y = 0; y < h; y++) { var row = 0; for (var x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; } }
    var r = Math.max(4, Math.round(Math.max(w, h) * (winFrac || 0.04) / 2)), b = new Uint8Array(w * h);
    for (var yy = 0; yy < h; yy++) {
      var y0 = Math.max(0, yy - r), y1 = Math.min(h, yy + r + 1);
      for (var xx = 0; xx < w; xx++) {
        var x0 = Math.max(0, xx - r), x1 = Math.min(w, xx + r + 1);
        var sum = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0], mean = sum / ((y1 - y0) * (x1 - x0));
        b[yy * w + xx] = g[yy * w + xx] < mean * (1 - (C || 0.2)) && g[yy * w + xx] < 200 ? 1 : 0;
      }
    }
    b.mean = function (x, y) { var x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1); return (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((y1 - y0) * (x1 - x0)); };
    return b;
  }
  // 칸 안 잉크 양(연한 연필도) — 주변 종이 밝기보다 어두운 정도를 평균. 빈칸 ≈ 0
  function inkSoft(G, b, Hm, u0, v0, u1, v1, step) {
    step = step || 0.25; var n = 0, t = 0, w = G.w, h = G.h, g = G.g;
    for (var v = v0; v <= v1 + 1e-9; v += step) for (var u = u0; u <= u1 + 1e-9; u += step) {
      var p = map(Hm, u, v), x = Math.round(p[0]), y = Math.round(p[1]);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      var m = b.mean(x, y) || 1, d = (m - g[y * w + x]) / m - 0.07;
      n++; if (d > 0) t += Math.min(1, d * 2.5);
    }
    return n ? t / n : 0;
  }
  // 이어진 잉크 덩어리
  function blobs(b, w, h) {
    var lab = new Int32Array(w * h), out = [], st = new Int32Array(w * h), id = 0;
    for (var p = 0; p < w * h; p++) {
      if (!b[p] || lab[p]) continue;
      id++; var top = 0, area = 0, sx = 0, sy = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; st[top++] = p; lab[p] = id;
      while (top) {
        var q = st[--top], qx = q % w, qy = (q - qx) / w; area++; sx += qx; sy += qy;
        if (qx < x0) x0 = qx; if (qx > x1) x1 = qx; if (qy < y0) y0 = qy; if (qy > y1) y1 = qy;
        if (qx > 0 && b[q - 1] && !lab[q - 1]) { lab[q - 1] = id; st[top++] = q - 1; }
        if (qx < w - 1 && b[q + 1] && !lab[q + 1]) { lab[q + 1] = id; st[top++] = q + 1; }
        if (qy > 0 && b[q - w] && !lab[q - w]) { lab[q - w] = id; st[top++] = q - w; }
        if (qy < h - 1 && b[q + w] && !lab[q + w]) { lab[q + w] = id; st[top++] = q + w; }
      }
      var bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      if (area > 30) out.push({ area: area, cx: sx / area, cy: sy / area, w: bw, h: bh, fill: area / (bw * bh), x0: x0, y0: y0, x1: x1, y1: y1 });
    }
    return out;
  }
  // 3×3 원근 변환: mm(u,v) → 사진(x,y)
  function homography(src, dst) {
    var A = [], B = [];
    for (var i = 0; i < 4; i++) {
      var u = src[i][0], v = src[i][1], x = dst[i][0], y = dst[i][1];
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); B.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); B.push(y);
    }
    for (var c = 0; c < 8; c++) {
      var piv = c; for (var r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
      var t = A[c]; A[c] = A[piv]; A[piv] = t; var tb = B[c]; B[c] = B[piv]; B[piv] = tb;
      if (Math.abs(A[c][c]) < 1e-12) return null;
      for (var r2 = 0; r2 < 8; r2++) { if (r2 === c) continue; var f = A[r2][c] / A[c][c]; if (!f) continue; for (var k = c; k < 8; k++) A[r2][k] -= f * A[c][k]; B[r2] -= f * B[c]; }
    }
    var hh = []; for (var j = 0; j < 8; j++) hh.push(B[j] / A[j][j]); hh.push(1);
    return hh;
  }
  function map(Hm, u, v) { var d = Hm[6] * u + Hm[7] * v + 1; return [(Hm[0] * u + Hm[1] * v + Hm[2]) / d, (Hm[3] * u + Hm[4] * v + Hm[5]) / d]; }
  // 사각형(mm) 안 잉크 비율 — 테두리 선은 빼고 안쪽만
  function ink(b, w, h, Hm, u0, v0, u1, v1, step) {
    step = step || 0.3; var n = 0, k = 0;
    for (var v = v0; v <= v1 + 1e-9; v += step) for (var u = u0; u <= u1 + 1e-9; u += step) {
      var p = map(Hm, u, v), x = Math.round(p[0]), y = Math.round(p[1]);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      n++; if (b[y * w + x]) k++;
    }
    return n ? k / n : 0;
  }
  // 귀퉁이 네모 4개 찾기 → 시계 방향 [왼위, 오른위, 오른아래, 왼아래] (사진 기준)
  function findMarkers(bl, w, h) {
    var L = Math.max(w, h);
    var cand = bl.filter(function (o) { var s = Math.max(o.w, o.h); return s > L * 0.008 && s < L * 0.08 && o.fill > 0.55 && o.w / o.h > 0.5 && o.w / o.h < 2; })
      .sort(function (a, b) { return b.area - a.area; }).slice(0, 10);
    if (cand.length < 4) return null;
    var best = null;
    for (var a = 0; a < cand.length; a++) for (var b2 = a + 1; b2 < cand.length; b2++) for (var c = b2 + 1; c < cand.length; c++) for (var d = c + 1; d < cand.length; d++) {
      var q = [cand[a], cand[b2], cand[c], cand[d]];
      var ar = q.map(function (o) { return o.area; }), amin = Math.min.apply(null, ar), amax = Math.max.apply(null, ar);
      if (amax > amin * 3) continue;
      var cx = (q[0].cx + q[1].cx + q[2].cx + q[3].cx) / 4, cy = (q[0].cy + q[1].cy + q[2].cy + q[3].cy) / 4;
      var ord = q.slice().sort(function (p1, p2) { return Math.atan2(p1.cy - cy, p1.cx - cx) - Math.atan2(p2.cy - cy, p2.cx - cx); });   // 각도순 = 시계 방향(화면 좌표)
      var dist = function (p1, p2) { return Math.hypot(p1.cx - p2.cx, p1.cy - p2.cy); };
      var s1 = (dist(ord[0], ord[1]) + dist(ord[2], ord[3])) / 2, s2 = (dist(ord[1], ord[2]) + dist(ord[3], ord[0])) / 2;
      var ratio = Math.min(s1, s2) / Math.max(s1, s2), want = (W - MK) / (H - MK);
      var area = Math.abs(polyArea(ord)), err = Math.abs(ratio - want) / want;
      if (err > 0.35 || area < w * h * 0.12) continue;
      var score = area * (1 - err) * (amin / amax);
      if (!best || score > best.score) best = { score: score, q: ord, portrait: s1 < s2 };
    }
    if (!best) return null;
    // 왼위 = 사진에서 x+y가 가장 작은 것부터 시계 방향
    var q2 = best.q, i0 = 0; for (var i = 1; i < 4; i++) if (q2[i].cx + q2[i].cy < q2[i0].cx + q2[i0].cy) i0 = i;
    return { pts: [0, 1, 2, 3].map(function (k) { var o = q2[(i0 + k) % 4]; return [o.cx, o.cy]; }), size: Math.sqrt(best.q.reduce(function (s, o) { return s + o.area; }, 0) / 4) };
  }
  function polyArea(p) { var s = 0; for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length]; s += a.cx * b.cy - b.cx * a.cy; } return s / 2; }

  /* 사진 한 장 읽기
   *  pages: 이 회차의 채점표 목록(같은 key로 인쇄한 것) — 읽기용 표시로 어느 장인지 찾음 (못 찾으면 opt.page로)
   *  → { ok, error?, page, rot, rows:[{ i, no, ink:[…], pick:index|-1, state:'ok'|'empty'|'multi'|'weak' }], overlay(canvas) } */
  function read(img, pages, opt) {
    opt = opt || {};
    var G = grayOf(img, opt.maxSide || 1800), w = G.w, h = G.h;
    var b = binarize(G, 0.045, 0.22);
    var mk = findMarkers(blobs(b, w, h), w, h);
    if (!mk) return { ok: false, error: '네 귀퉁이의 검은 네모를 찾지 못했어요. 종이 전체가 나오게, 그림자·빛 반사 없이 위에서 다시 찍어 주세요.', canvas: G.canvas };
    var codes = (pages || []).map(function (p) { return { p: p, bits: bitsOf(p.key) }; });
    var tries = [];
    for (var rot = 0; rot < 4; rot++) {
      var dst = [0, 1, 2, 3].map(function (k) { return mk.pts[(k + rot) % 4]; });
      var Hm = homography(MKC, dst); if (!Hm) continue;
      var bits = []; for (var i = 0; i < NB; i++) { var x = BIT.x0 + i * BIT.p; bits.push(ink(b, w, h, Hm, x + 0.7, BIT.y + 0.7, x + BIT.s - 0.7, BIT.y + BIT.s - 0.7, 0.25) > 0.45 ? 1 : 0); }
      var sc = codes.map(function (c) { return { p: c.p, d: ham(bits, c.bits) }; }).sort(function (x1, x2) { return x1.d - x2.d; });
      tries.push({ rot: rot, H: Hm, bits: bits, best: sc[0], second: sc[1] });
    }
    tries.sort(function (a, c) { return (a.best ? a.best.d : 99) - (c.best ? c.best.d : 99); });
    var T = tries[0], page = null;
    if (T && T.best && T.best.d <= 3 && (!T.second || T.second.d >= T.best.d + 3)) page = T.best.p;
    if (!page && opt.page) { page = opt.page; T = tries.filter(function (t) { return t.rot === 0; })[0] || T; }
    if (!page) return { ok: false, error: '어느 심사위원의 몇 장째인지 알아보지 못했어요 (아래 읽기용 표시가 가려졌거나 이 회차 채점표가 아니에요). 아래에서 직접 골라 주세요.', canvas: G.canvas, needPage: true };
    var L = layout(page.kind, page.max), rows = [], all = [];
    L.rows.forEach(function (r, i) {
      var sl = (page.slots || [])[i]; if (!sl || !sl.no) return;
      var v = r.opts.map(function (o) { return inkSoft(G, b, T.H, o[0] + 1.1, r.y + 1.0, o[0] + o[1] - 1.1, r.y + RH - 1.0); });
      v.forEach(function (x) { all.push(x); });
      rows.push({ i: i, no: sl.no, slot: sl, ink: v });
    });
    // 이 장의 바탕 잉크(빈칸 수준)를 보고 문턱을 정함
    var srt = all.slice().sort(function (a, c) { return a - c; }), floor = srt.length ? srt[Math.floor(srt.length * 0.15)] : 0;
    var TH = Math.max(opt.th || 0.006, floor + 0.006);
    rows.forEach(function (r) {
      var idx = r.ink.map(function (x, k) { return k; }).sort(function (a, c) { return r.ink[c] - r.ink[a]; }), m1 = r.ink[idx[0]], m2 = r.ink.length > 1 ? r.ink[idx[1]] : 0;
      if (m1 < TH) { r.pick = -1; r.state = 'empty'; }
      else if (m2 >= TH && (m2 > m1 * 0.3 || m2 >= TH * 4)) { r.pick = idx[0]; r.state = 'multi'; }
      else { r.pick = idx[0]; r.state = m1 < TH * 1.6 && m2 > TH * 0.5 ? 'weak' : 'ok'; }
    });
    // 확인용 그림: 고른 칸 초록 · 애매 주황 · 빈칸 회색 테두리
    var cv = G.canvas, g = cv.getContext('2d');
    var poly = function (u0, v0, u1, v1, col, lw) { var p = [map(T.H, u0, v0), map(T.H, u1, v0), map(T.H, u1, v1), map(T.H, u0, v1)]; g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (var k = 1; k < 4; k++) g.lineTo(p[k][0], p[k][1]); g.closePath(); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); };
    rows.forEach(function (r) {
      var lr = L.rows[r.i];
      if (r.pick >= 0) { var o = lr.opts[r.pick]; poly(o[0] + 0.4, lr.y + 0.4, o[0] + o[1] - 0.4, lr.y + RH - 0.4, r.state === 'ok' ? '#12a150' : '#f08c00', Math.max(2, w / 500)); }
      if (r.state !== 'ok') poly(lr.x - 0.6, lr.y + 0.2, lr.opts[lr.opts.length - 1][0] + lr.opts[lr.opts.length - 1][1] + 0.6, lr.y + RH - 0.2, r.state === 'empty' ? '#888' : '#f08c00', Math.max(1.5, w / 700));
    });
    mk.pts.forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], mk.size * 0.9, 0, 6.3); g.strokeStyle = '#1971c2'; g.lineWidth = 3; g.stroke(); });
    var nEmpty = rows.filter(function (r) { return r.state === 'empty'; }).length;
    return { ok: true, page: page, rot: T.rot, rows: rows, threshold: TH, lowInk: rows.length >= 5 && nEmpty > rows.length * 0.3, canvas: cv, matched: !!(T.best && page === T.best.p && T.best.d <= 3), bitDist: T.best ? T.best.d : null };
  }

  return { layout: layout, pageHTML: pageHTML, read: read, hash24: hash24, bitsOf: bitsOf, homography: homography, map: map, W: W, H: H, MKC: MKC, BIT: BIT, NB: NB, TOP: TOP, RH: RH };
})();
if (typeof module !== 'undefined') module.exports = OMR;

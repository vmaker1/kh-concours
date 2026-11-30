/* 명단 점검 — 조편성·시간표·추첨·심사위원·참가자 정보를 한 번에 맞춰 보기
 *  KCHK.run(D, { round:'R1' }) → { round, rows:[부문별 인원표], total, issues:[{lv:'bad'|'warn'|'info', cat, gk, pid, sid, text}], counts:{bad,warn,info} }
 *  KCHK.diffFile(D, rows, cfg) → 원본 신청자 파일과 지금 명단 비교 (저장 안 함)
 *  화면 없이 계산만 — admin.html 점검 탭과 시험(test/check.test.js)에서 같이 씀 */
var KCHK = (function () {
  var K = typeof KC !== 'undefined' ? KC : (typeof require !== 'undefined' ? require('./core.js') : null);
  function s(v) { return v == null ? '' : String(v).trim(); }
  function dg(v) { return s(v).replace(/\D/g, ''); }
  var CAT = { '초': '초등', '중': '중등', '고': '고등', '대': '대학·일반' };
  // 부문 구분(초등부·중등부·고등부·대학일반부) → 학교급
  function levelOfCat(cat) { cat = s(cat); if (/초등/.test(cat)) return '초'; if (/중등/.test(cat)) return '중'; if (/고등/.test(cat)) return '고'; if (/대학|일반/.test(cat)) return '대'; return ''; }
  // 학교 이름·학년 글자 → 학교급
  function levelOfSchool(sc, gr) {
    sc = s(sc).replace(/\s+/g, ''); gr = s(gr).replace(/\s+/g, '');
    if (/초등학교$|초교$|초$/.test(sc)) return '초';
    if (/중학교$|중$/.test(sc)) return '중';
    if (/고등학교$|고$|예고$|예술고|국악고|과학고|외고$/.test(sc)) return '고';
    if (/대학교$|대학$|대학원|음대|예대|예술대|대$|학원$/.test(sc)) return '대';
    if (/^초/.test(gr)) return '초'; if (/^중/.test(gr)) return '중'; if (/^고/.test(gr)) return '고'; if (/^대|학부|졸업|일반/.test(gr)) return '대';
    return '';
  }
  // 생년월일(6·8자리) → 출생연도 (못 읽으면 0)
  function birthYear(b) {
    var d = dg(b);
    if (d.length === 8) return +d.slice(0, 4);
    if (d.length !== 6) return 0;
    var yy = +d.slice(0, 2), now = new Date().getFullYear() % 100;
    return yy > now ? 1900 + yy : 2000 + yy;
  }
  function validBirth(b) {
    var d = dg(b); if (d.length === 8) d = d.slice(2);
    if (d.length !== 6) return false;
    var y = birthYear(d), m = +d.slice(2, 4), dd = +d.slice(4, 6);
    if (m < 1 || m > 12 || dd < 1) return false;
    var last = new Date(y, m, 0).getDate();
    return dd <= last;
  }
  function validPhone(v) { var d = dg(v); return /^01[016789]\d{7,8}$/.test(d) || /^0[2-6]\d{7,9}$/.test(d); }
  function genderOf(v) { v = s(v); return /남|^M$/i.test(v) ? '남' : /여|^F$/i.test(v) ? '여' : ''; }
  // 부문별 보통 나이(학교급) — 대회 해의 출생연도 범위. 앞뒤 1년은 조기입학·유예로 봐 줌
  var AGE = { '초': [7, 12], '중': [13, 15], '고': [16, 18] };

  function run(D, opt) {
    opt = opt || {};
    var round = opt.round === 'R2' ? 'R2' : 'R1', cfg = D.cfg || {};
    var P = D.participants || [], E = (D.entries || []).filter(function (e) { return e.round === round; }), S = (D.sessions || []).filter(function (x) { return x.round === round; });
    var pk = {}; P.forEach(function (p) { pk[p.id] = p; });
    var sk = {}; S.forEach(function (x) { sk[x.sessionId] = x; });
    var issues = [];
    var add = function (lv, cat, text, o) { issues.push(Object.assign({ lv: lv, cat: cat, text: text }, o || {})); };
    var GL = function (gk) { return K.groupLabel(gk); };
    var SL = function (x) { return x ? GL(x.groupKey) + ' ' + (x.label || (x.no + '조')) : '(없는 조)'; };
    // 대상: 예선 = 유효(취소·환불 아님) + 입금 확인 / 본선 = 예선 합격(pass Y) + 유효
    var r1pass = {}; (D.entries || []).forEach(function (e) { if (e.round === 'R1' && e.pass === 'Y') r1pass[e.pid] = 1; });
    var elig = function (p) { return round === 'R1' ? K.isActive(p) && K.isPaid(p) : K.isActive(p) && !!r1pass[p.id]; };
    var byP = {}; E.forEach(function (e) { (byP[e.pid] = byP[e.pid] || []).push(e); });
    var sesOfGk = {}; S.forEach(function (x) { (sesOfGk[x.groupKey] = sesOfGk[x.groupKey] || []).push(x); });

    /* ---- 1. 부문별 인원 맞추기 ---- */
    var gks = {}; P.forEach(function (p) { if (p.groupKey) gks[p.groupKey] = 1; }); S.forEach(function (x) { gks[x.groupKey] = 1; });
    var rows = Object.keys(gks).sort(K.groupKeyCmp).map(function (gk) {
      var ps = P.filter(function (p) { return p.groupKey === gk; });
      var r = { groupKey: gk, label: GL(gk), applied: ps.length, cancel: 0, unpaid: 0, target: 0, placed: 0, sessions: (sesOfGk[gk] || []).length };
      ps.forEach(function (p) {
        if (!K.isActive(p)) r.cancel++;
        else if (round === 'R1' && !K.isPaid(p)) r.unpaid++;
        if (elig(p)) r.target++;
      });
      if (round === 'R2') r.r1pass = ps.filter(function (p) { return r1pass[p.id]; }).length;
      // 편성 = 대상 중 이 부문 조에 들어간 사람 · 그 밖 = 대상이 아닌데 들어간 사람(취소·미입금·다른 부문) · 겹침 = 두 조 이상
      var seen = {}; r.extra = 0; r.dup = 0;
      E.forEach(function (e) {
        var x = sk[e.sessionId]; if (!x || x.groupKey !== gk) return;
        if (seen[e.pid]) { if (seen[e.pid] === 1) r.dup++; seen[e.pid]++; return; }
        seen[e.pid] = 1; var q = pk[e.pid];
        if (q && elig(q) && q.groupKey === gk) r.placed++; else r.extra++;
      });
      r.diff = r.sessions ? r.target - r.placed : null;
      r.ok = r.sessions ? r.diff === 0 && !r.extra && !r.dup : r.target === 0;
      return r;
    }).filter(function (r) { return r.applied || r.sessions; });
    if (round === 'R2') rows = rows.filter(function (r) { return r.r1pass || r.sessions; });
    var total = rows.reduce(function (a, r) { ['applied', 'cancel', 'unpaid', 'target', 'placed', 'extra', 'dup', 'sessions'].forEach(function (k) { a[k] += r[k] || 0; }); if (r.r1pass) a.r1pass += r.r1pass; return a; }, { applied: 0, cancel: 0, unpaid: 0, target: 0, placed: 0, extra: 0, dup: 0, sessions: 0, r1pass: 0 });

    /* ---- 2. 빠진 사람 · 겹친 사람 · 잘못 들어간 사람 ---- */
    rows.forEach(function (r) {
      if (!r.sessions && r.target) add('warn', '편성', r.label + ': 아직 조편성 안 함 (대상 ' + r.target + '명)', { gk: r.groupKey });
    });
    P.forEach(function (p) {
      var es = byP[p.id] || [], ok = elig(p);
      if (ok && !es.length && (sesOfGk[p.groupKey] || []).length) add('bad', '편성', p.name + ' (' + p.id + ') — ' + GL(p.groupKey) + ' 조에 없어요', { pid: p.id, gk: p.groupKey });
      if (es.length > 1) add('bad', '편성', p.name + ' (' + p.id + ') — 조 ' + es.length + '곳에 들어가 있어요: ' + es.map(function (e) { return SL(sk[e.sessionId]); }).join(', '), { pid: p.id, gk: p.groupKey });
      if (es.length && !K.isActive(p)) add('bad', '편성', p.name + ' (' + p.id + ') — 취소·환불인데 ' + SL(sk[es[0].sessionId]) + '에 남아 있어요', { pid: p.id, sid: es[0].sessionId });
      else if (es.length && round === 'R1' && !K.isPaid(p)) add('warn', '편성', p.name + ' (' + p.id + ') — 입금 확인 전인데 ' + SL(sk[es[0].sessionId]) + '에 들어가 있어요', { pid: p.id, sid: es[0].sessionId });
      else if (es.length && round === 'R2' && !r1pass[p.id]) add('bad', '편성', p.name + ' (' + p.id + ') — 예선 합격이 아닌데 본선 조에 있어요', { pid: p.id, sid: es[0].sessionId });
      es.forEach(function (e) { var x = sk[e.sessionId]; if (x && x.groupKey !== p.groupKey) add('bad', '편성', p.name + ' (' + p.id + ') — 신청은 ' + GL(p.groupKey) + '인데 ' + SL(x) + '에 들어가 있어요', { pid: p.id, sid: e.sessionId }); });
    });
    E.forEach(function (e) {
      if (!pk[e.pid]) add('bad', '편성', '접수번호 ' + e.pid + ' — 참가자 명단에 없는 사람이 ' + SL(sk[e.sessionId]) + '에 있어요', { sid: e.sessionId });
      else if (!sk[e.sessionId]) add('bad', '편성', pk[e.pid].name + ' (' + e.pid + ') — 없어진 조(' + e.sessionId + ')에 묶여 있어요', { pid: e.pid });
    });

    /* ---- 3. 조 · 순번 · 추첨번호 · 시간 ---- */
    var seqSeen = {};
    S.slice().sort(function (a, b) { return K.groupKeyCmp(a.groupKey, b.groupKey) || (+a.no) - (+b.no); }).forEach(function (x) {
      var es = E.filter(function (e) { return e.sessionId === x.sessionId; }), n = es.length;
      if (!n) add('warn', '조', SL(x) + ' — 사람이 없는 빈 조예요', { sid: x.sessionId });
      if (!s(x.date)) add('warn', '조', SL(x) + ' — 날짜가 비어 있어요', { sid: x.sessionId });
      if (!s(x.startTime)) add('warn', '조', SL(x) + ' — 시작 시각이 비어 있어요', { sid: x.sessionId });
      var dn = {};
      es.forEach(function (e) {
        var q = pk[e.pid] || { name: e.pid };
        var k = x.groupKey + '|' + s(e.seq);
        if (s(e.seq)) { if (seqSeen[k]) add('warn', '조', SL(x) + ' — 순번 ' + e.seq + '번이 ' + seqSeen[k] + '·' + q.name + ' 두 사람에게 겹쳐요', { sid: x.sessionId }); else seqSeen[k] = q.name; }
        if (s(e.drawNo)) {
          var v = +e.drawNo;
          if (dn[v]) add('bad', '추첨', SL(x) + ' — 연주순서 ' + v + '번이 ' + dn[v] + '·' + q.name + ' 두 사람에게 겹쳐요', { sid: x.sessionId });
          else dn[v] = q.name;
          if (!(v >= 1 && v <= n)) add('warn', '추첨', SL(x) + ' — ' + q.name + '의 연주순서 ' + e.drawNo + '번이 조 인원(' + n + '명)을 넘어요', { sid: x.sessionId, pid: e.pid });
          if (e.attend === 'N') add('warn', '추첨', SL(x) + ' — ' + q.name + ' 불참인데 추첨번호가 있어요', { sid: x.sessionId, pid: e.pid });
        } else if (e.attend === 'Y' && es.some(function (y) { return s(y.drawNo); })) add('warn', '추첨', SL(x) + ' — ' + q.name + ' 출석했는데 추첨번호가 없어요', { sid: x.sessionId, pid: e.pid });
      });
      // 같은 조 동명이인
      var nm = {}; es.forEach(function (e) { var q = pk[e.pid]; if (!q || !K.isActive(q)) return; var k = K.nameKey(q.name); if (nm[k]) add('warn', '조', SL(x) + ' — 동명이인 ' + q.name + ' 두 사람이 같은 조예요', { sid: x.sessionId }); nm[k] = 1; });
    });
    if (K.checkSessions) {
      var W = K.checkSessions(cfg, S, D.plan || []);
      Object.keys(W).sort().forEach(function (k) { W[k].forEach(function (w) { add('warn', '시간', k.split('|')[1] + ' — ' + (w.text || w.msg || w), {}); }); });
    }

    /* ---- 4. 심사위원 ---- */
    var rc = K.roundCfg(cfg, round), J = (D.judges || []).filter(function (j) { return j.round === round; });
    var need = +rc.judges || 0, dayG = {};
    S.forEach(function (x) { if (x.date) dayG[x.date + '|' + x.groupKey] = 1; });
    Object.keys(dayG).sort().forEach(function (k) {
      var d = k.split('|')[0], gk = k.slice(d.length + 1);
      var js = J.filter(function (j) { var ds = s(j.dates).split(/[,\s]+/).filter(Boolean); return K.judgeCovers(j, gk) && (!ds.length || ds.indexOf(d) >= 0); });
      if (!J.length) return;
      if (js.length < need) add('warn', '심사위원', d.slice(5).replace('-', '/') + ' ' + GL(gk) + ' — 심사위원 ' + need + '명이 필요한데 ' + js.length + '명이에요', { gk: gk });
    });
    if (!J.length && S.length) add('warn', '심사위원', (rc.name || round) + ' 심사위원이 아직 등록되지 않았어요', {});
    var pins = {};
    J.forEach(function (j) {
      if (!s(j.pin)) add('warn', '심사위원', j.name + ' — 채점 PIN이 없어요', {});
      else if (pins[j.pin]) add('bad', '심사위원', j.name + '·' + pins[j.pin] + ' — PIN이 겹쳐요', {}); else pins[j.pin] = j.name;
      var ds = s(j.dates).split(/[,\s]+/).filter(Boolean);
      ds.forEach(function (d) { if (!S.some(function (x) { return x.date === d && K.judgeCovers(j, x.groupKey); })) add('info', '심사위원', j.name + ' — ' + d.slice(5).replace('-', '/') + '에 맡은 조가 없어요 (날짜·부문 확인)', {}); });
    });

    /* ---- 5. 참가자 정보 (대상만) ---- */
    var years = S.map(function (x) { return +s(x.date).slice(0, 4); }).filter(Boolean), Y = years.length ? Math.min.apply(null, years) : new Date().getFullYear();
    var act = P.filter(elig);
    var withPieces = {}; act.forEach(function (p) { var g = withPieces[p.groupKey] = withPieces[p.groupKey] || [0, 0]; g[1]++; if (K.piecesFor(p, round).length) g[0]++; });
    var dupKey = {}, twin = {};
    act.forEach(function (p) {
      var who = p.name + ' (' + p.id + ', ' + GL(p.groupKey) + ')', o = { pid: p.id, gk: p.groupKey };
      var pr = s(p.groupKey).split('|'), cat = pr[1] || p.category || '';
      if (!s(p.name)) add('bad', '정보', '접수번호 ' + p.id + ' — 이름이 비어 있어요', o);
      else if (/[0-9A-Za-z]/.test(p.name.replace(/\s/g, '')) && !/^[A-Za-z\s.-]+$/.test(p.name)) add('warn', '정보', who + ' — 이름에 숫자·영문이 섞여 있어요', o);
      if (!s(p.birth)) add('bad', '정보', who + ' — 생년월일이 비어 있어요', o);
      else if (!validBirth(p.birth)) add('bad', '정보', who + ' — 생년월일이 날짜가 아니에요 (' + p.birth + ')', o);
      if (!dg(p.phone) && !dg(p.guardianPhone)) add('bad', '정보', who + ' — 연락처(본인·보호자)가 모두 비어 있어요', o);
      else {
        if (dg(p.phone) && !validPhone(p.phone)) add('warn', '정보', who + ' — 휴대폰 번호 형식 확인 (' + p.phone + ')', o);
        if (dg(p.guardianPhone) && !validPhone(p.guardianPhone)) add('warn', '정보', who + ' — 보호자 번호 형식 확인 (' + p.guardianPhone + ')', o);
      }
      var lc = levelOfCat(cat), ls = levelOfSchool(p.school, p.grade);
      if (lc && lc !== '대' && !s(p.school)) add('warn', '정보', who + ' — 학교가 비어 있어요', o);
      if (lc && ls && lc !== ls) add('warn', '정보', who + ' — ' + cat + '인데 학교·학년은 ' + CAT[ls] + ' (' + [p.school, p.grade].filter(Boolean).join(' ') + ')', o);
      var by = birthYear(p.birth);
      if (lc && AGE[lc] && by && validBirth(p.birth)) {
        var age = Y - by, r = AGE[lc];
        if (age < r[0] - 1 || age > r[1] + 1) add('warn', '정보', who + ' — ' + cat + ' 나이로 보기 어려워요 (' + by + '년생)', o);
      }
      var gc = /\(남\)/.test(cat) ? '남' : /\(여\)/.test(cat) ? '여' : '', gp = genderOf(p.gender);
      if (gc && gp && gc !== gp) add('bad', '정보', who + ' — ' + gc + '자 부문인데 성별이 ' + gp + '로 되어 있어요', o);
      var wp = withPieces[p.groupKey];
      if (wp && wp[0] * 2 >= wp[1] && wp[0] && !K.piecesFor(p, round).length) add('warn', '정보', who + ' — 곡목이 없어요', o);
      var dk = K.nameKey(p.name) + '|' + K.normBirth(p.birth);
      if (s(p.name) && s(p.birth)) (dupKey[dk] = dupKey[dk] || []).push(p);
      (twin[K.nameKey(p.name)] = twin[K.nameKey(p.name)] || []).push(p);
    });
    Object.keys(dupKey).forEach(function (k) {
      var L = dupKey[k]; if (L.length < 2) return;
      var sameG = L.some(function (a, i) { return L.some(function (b, j) { return j > i && a.groupKey === b.groupKey; }); });
      add(sameG ? 'bad' : 'info', '정보', L[0].name + ' (' + K.normBirth(L[0].birth) + ') — ' + (sameG ? '같은 부문에 두 번 신청: ' : '여러 부문 신청: ') + L.map(function (p) { return p.id + ' ' + GL(p.groupKey); }).join(', '), { pid: L[0].id });
    });
    Object.keys(twin).forEach(function (k) {
      var L = twin[k]; if (L.length < 2) return;
      var births = {}; L.forEach(function (p) { births[K.normBirth(p.birth)] = 1; });
      if (Object.keys(births).length < 2) return;   // 생년월일까지 같으면 위 '두 번 신청'에서
      add('info', '정보', '동명이인 ' + L[0].name + ' ' + L.length + '명 — ' + L.map(function (p) { return p.id + ' ' + (p.birth || '') + ' ' + GL(p.groupKey); }).join(' / '), { pid: L[0].id });
    });

    var counts = { bad: 0, warn: 0, info: 0 }; issues.forEach(function (x) { counts[x.lv]++; });
    var ord = { bad: 0, warn: 1, info: 2 }, cats = ['편성', '추첨', '조', '시간', '심사위원', '정보'];
    issues.sort(function (a, b) { return ord[a.lv] - ord[b.lv] || cats.indexOf(a.cat) - cats.indexOf(b.cat); });
    return { round: round, rows: rows, total: total, issues: issues, counts: counts };
  }

  /* 원본 신청자 파일(불러오기 화면의 열 연결을 거친 줄)과 지금 명단 비교 — 저장하지 않음 */
  var FIELDS = [['name', '이름'], ['birth', '생년월일'], ['groupKey', '편성 부문'], ['phone', '휴대폰'], ['guardianPhone', '보호자 휴대폰'], ['school', '학교'], ['grade', '학년'], ['state', '상태']];
  function norm(cfg, r) {
    var sd = K.splitDivision(r.division || '');
    return {
      id: s(r.id), name: s(r.name).replace(/\s+/g, ''), birth: K.normBirth(r.birth), phone: K.normPhone(r.phone), guardianPhone: K.normPhone(r.guardianPhone),
      school: s(r.school).replace(/\s+/g, ''), grade: s(r.grade).replace(/\s+/g, ''),
      groupKey: K.makeGroupKey(cfg, r.division, s(r.category), s(r.gender) || sd.gender),
      state: /취소|환불|삭제/.test(s(r.status) + ' ' + s(r.payStatus)) ? '취소·환불' : '유효'
    };
  }
  function normP(p) {
    return { id: s(p.id), name: s(p.name).replace(/\s+/g, ''), birth: K.normBirth(p.birth), phone: K.normPhone(p.phone), guardianPhone: K.normPhone(p.guardianPhone),
      school: s(p.school).replace(/\s+/g, ''), grade: s(p.grade).replace(/\s+/g, ''), groupKey: s(p.groupKey), state: K.isActive(p) ? '유효' : '취소·환불' };
  }
  function diffFile(D, rows, cfg) {
    cfg = cfg || D.cfg || {};
    var F = {}, dupIds = [];
    (rows || []).forEach(function (r) { var o = norm(cfg, r); if (!o.id) return; if (F[o.id]) dupIds.push(o.id); F[o.id] = o; });
    var cur = {}; (D.participants || []).forEach(function (p) { cur[s(p.id)] = p; });
    var onlyFile = [], onlySys = [], changed = [], same = 0;
    Object.keys(F).forEach(function (id) {
      var f = F[id], p = cur[id];
      if (!p) { onlyFile.push(f); return; }
      var n = normP(p), d = [];
      FIELDS.forEach(function (x) { var k = x[0]; if (s(f[k]) !== s(n[k])) d.push({ field: k, label: x[1], file: f[k], sys: n[k] }); });
      if (d.length) changed.push({ id: id, name: p.name, diffs: d }); else same++;
    });
    Object.keys(cur).forEach(function (id) { if (!F[id]) onlySys.push(cur[id]); });
    var cnt = function (list, key) { var c = {}; list.forEach(function (x) { if (x.state === '유효') c[x[key]] = (c[x[key]] || 0) + 1; }); return c; };
    var fc = cnt(Object.keys(F).map(function (k) { return F[k]; }), 'groupKey'), sc = cnt((D.participants || []).map(normP), 'groupKey');
    var gks = {}; Object.keys(fc).concat(Object.keys(sc)).forEach(function (k) { gks[k] = 1; });
    var byGroup = Object.keys(gks).sort(K.groupKeyCmp).map(function (k) { return { groupKey: k, label: K.groupLabel(k), file: fc[k] || 0, sys: sc[k] || 0 }; });
    return { fileCount: Object.keys(F).length, sysCount: Object.keys(cur).length, same: same, onlyFile: onlyFile, onlySys: onlySys, changed: changed, dupIds: dupIds, byGroup: byGroup };
  }

  return { run: run, diffFile: diffFile, levelOfCat: levelOfCat, levelOfSchool: levelOfSchool, validBirth: validBirth, validPhone: validPhone, birthYear: birthYear };
})();
if (typeof module !== 'undefined') module.exports = KCHK;

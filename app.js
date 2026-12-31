/* 지도 앱 화면 — 휴대폰 기준(2026-11-28). 로그인·잠금 풀기는 lock.js(window.Lock), 여기서는 화면만 다룬다.
   화면 4개를 주소 끝(#/region · #/list · #/detail=공고ID · #/me)으로 오간다 → 휴대폰 '뒤로' 버튼이 그대로 먹는다.
   데이터: window.GEO(geo/sido.js) · window.GEO_SGG(geo/sgg_<코드>.js, 시도를 누를 때 불러옴) · 공고는 로그인 뒤 data/feed.enc 를 풀어 쓴다
   (이 PC 에서 ?dev=1 을 붙이면 평문 ../dev/feed.js — 개발용).
   공고 글은 외부에서 수집한 것이라 화면에 넣을 때 항상 textContent 로만 넣는다(innerHTML 은 아래 고정 아이콘에만). */
(function () {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  var KEY = 'govmap.state.v1', SESSION_KEY = 'govmap.session.v1';
  // ★ 2026-11-29 사용자 지시 "현재는 ID·PW 없이 접근 가능하게": 공개용 계정(guest)으로 첫 화면에서 자동으로 들어간다.
  //   아래 비밀번호는 누구나 볼 수 있는 값이다(비밀 아님 — 이 계정으로는 공고만 열린다). 잠금·게시 검사 구조는 그대로 둔다.
  //   되돌리기(다시 로그인 받기): OPEN = null 로 바꾸고 → `계정관리.py 삭제 guest`(공용 열쇠 교체) → `deploy.py`.
  var OPEN = { id: 'guest', pw: '2tuj-8m39-ptht-trjp' };
  var FIELDS = ['자금', '경영', '창업', '인력', '기타'];      // 기술·판로 계열은 기타로 묶는다(11-28)
  var WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  // 전국 지도에서 이름표가 겹치는 곳만 자리를 옮긴다(지도 단위)
  var NUDGE = { '경기': [26, 44], '서울': [4, -6], '인천': [-50, 10], '세종': [-2, -14], '대전': [10, 16], '충남': [-36, 10],
                '대구': [0, 6], '울산': [16, 0], '부산': [12, 14], '충북': [24, -20], '경북': [14, -24] };
  // 아이콘은 한 세트만 쓴다 — Lucide(ISC License, lucide.dev). 24칸·선 굵기 2 로 통일.
  var ICON = {
    back: '<path d="m15 18-6-6 6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
    list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
    link: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>'
  };

  function $(s) { return document.querySelector(s); }
  function el(tag, attrs) {
    var n = document.createElement(tag), i, k;
    if (attrs) for (k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (i = 2; i < arguments.length; i++) append(n, arguments[i]);
    return n;
  }
  function append(n, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(function (x) { append(n, x); }); return; }
    n.appendChild(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  function svg(tag, attrs) {
    var n = document.createElementNS(SVGNS, tag), k, i;
    if (attrs) for (k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    for (i = 2; i < arguments.length; i++) append(n, arguments[i]);
    return n;
  }
  function icon(name) {
    var s = svg('svg', { viewBox: '0 0 24 24', 'class': 'ic', 'aria-hidden': 'true' });
    s.innerHTML = ICON[name] || '';          // 위 고정 문자열만 들어간다
    return s;
  }
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = function () { rej(new Error(src)); };
      document.head.appendChild(s);
    });
  }
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : ''; }
  function fullDate(s) {                      // '2026-12-10' → '2026.12.10(목)'
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return s || '';
    return m[1] + '.' + m[2] + '.' + m[3] + '(' + WEEK[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] + ')';
  }
  function niceTime(s) { return String(s || '').replace('T', ' ').slice(0, 16); }

  // ── 상태 ────────────────────────────────────────────────────────────────
  var DEFAULTS = { sido: '', sgg: '', scope: { sgg: true, sido: true, nation: true },
                   status: 'all', fields: [], q: '', scaleOnly: false, sort: 'deadline' };
  function fresh() { return JSON.parse(JSON.stringify(DEFAULTS)); }
  var stateKey = KEY + '.dev';          // 로그인하면 ID 칸 이름별로 따로 저장한다
  var session = null;                   // {id, slot, defaults} — 개발용 평문 모드에선 null
  var state = fresh();
  var items = [], byId = {}, today = ymd(new Date()), sidoById = {}, shown = 40;
  var started = false, lastRoute = '', listScroll = 0, checkedAt = '';
  var ADMIN_KEY = 'govmap.admin.v1', ALERT_DAYS = 10, statusInfo = null, alerts = [], taps = [];
  var SEEN_KEY = 'govmap.seen.v1', SEEN_MAX = 3000, NEW_DAYS = 7, NEW_SHOW = 30;      // 새 지원사업 알림(12-25) — 아래 '새 지원사업 알림' 절
  var newIds = {}, newFirst = false, popRegion = null;

  /* 관리자가 ID 에 정해 준 기본값(내 지역·분야·접수 상태·정렬)을 화면 상태로. 지도 표에 없는 값은 버린다. */
  function fromDefaults(d) {
    var s = fresh();
    if (!d) return s;
    if (d.sido && sidoById[d.sido]) {
      s.sido = d.sido;
      if (d.sgg && sidoById[d.sido].sgg.indexOf(d.sgg) >= 0) s.sgg = d.sgg;
    }
    if (Array.isArray(d.fields)) s.fields = d.fields.filter(function (f) { return FIELDS.indexOf(f) >= 0; });
    if (d.sort === 'latest' || d.sort === 'deadline') s.sort = d.sort;
    return s;
  }
  function loadState() {
    var s = fromDefaults(session && session.defaults);
    try {
      var saved = JSON.parse(localStorage.getItem(stateKey) || 'null');
      if (saved && typeof saved === 'object') for (var k in s) if (k in saved) s[k] = saved[k];
    } catch (e) { /* 저장소를 못 쓰는 환경 — 기본값으로 */ }
    // 범위·지원 규모·접수 상태는 화면에서 고르는 곳을 없앴다(11-28) — 예전에 저장된 값이 남아 목록이 줄지 않게 항상 기본으로
    s.scope = { sgg: true, sido: true, nation: true }; s.scaleOnly = false; s.status = 'all';
    if (!(session && session.defaults && session.defaults.sort === 'latest')) s.sort = 'deadline';
    return s;
  }
  function saveState() { try { localStorage.setItem(stateKey, JSON.stringify(state)); } catch (e) { /* 무시 */ } }

  // ── 공고 한 건의 계산값 ──────────────────────────────────────────────────
  function prep(p) {
    var end = p['신청종료'], start = p['신청시작'], st, left = null;
    if (!end) st = 'open';
    else {
      left = Math.round((Date.parse(end) - Date.parse(today)) / 86400000);
      st = left < 0 ? 'closed' : (start && start > today) ? 'upcoming' : left <= 7 ? 'soon' : 'dated';
    }
    var sum = p['요약'] || {}, hay = [p['사업명'], p['개요'], p['소관기관'], p['수행기관'], p['지원규모']];
    for (var k in sum) hay.push(sum[k]);
    return { p: p, st: st, left: left, hay: hay.join(' ').toLowerCase() };
  }
  function passFilters(it) {
    if (it.st === 'closed') return false;
    if (state.fields.length && state.fields.indexOf(it.p['분야6']) < 0) return false;
    if (state.scaleOnly && !it.p['지원규모']) return false;
    if (state.q && it.hay.indexOf(state.q.toLowerCase()) < 0) return false;
    return true;
  }
  /* 고른 지역에서 이 공고가 어느 묶음인지: 'nation' 전국 공통 / 'sido' 시도 전체 / 'sgg' 시군구 한정 / '' 해당 없음 */
  function scopeOf(it) {
    var sd = it.p['시도'], sg = it.p['시군구'];
    if (!sd.length) return 'nation';
    if (!state.sido) return sg.length ? 'sgg' : 'sido';
    if (sd.indexOf(state.sido) < 0) return '';
    if (!sg.length) return 'sido';
    if (!state.sgg) return 'sgg';
    return sg.indexOf(state.sgg) >= 0 ? 'sgg' : '';
  }
  function compute() {
    var all = [], cnt = { sgg: 0, sido: 0, nation: 0 };
    items.forEach(function (it) {
      if (!passFilters(it)) return;
      var sc = scopeOf(it);
      if (!sc) return;
      cnt[sc]++;
      if (state.scope[sc]) all.push(it);
    });
    var byNew = function (a, b) { return (b.p['등록일'] || '').localeCompare(a.p['등록일'] || ''); };
    var base = state.sort === 'latest' ? byNew : function (a, b) {
      var ea = a.p['신청종료'], eb = b.p['신청종료'];
      if (ea && eb) return ea.localeCompare(eb) || byNew(a, b);
      if (ea || eb) return ea ? -1 : 1;
      return byNew(a, b);
    };
    // 새 사업 알림에서 '목록에서 보기'로 왔으면 새 사업을 맨 위에 둔다
    all.sort(newFirst ? function (a, b) { return (newIds[b.p['공고ID']] || 0) - (newIds[a.p['공고ID']] || 0) || base(a, b); } : base);
    return { all: all, cnt: cnt };
  }
  function whereName() { return state.sgg ? state.sido + ' ' + state.sgg : state.sido ? sidoById[state.sido].name : '전국'; }
  function scopeNames() {
    return state.sgg ? [state.sgg + ' 한정', state.sido + ' 전체', '전국 공통']
         : state.sido ? [state.sido + ' 안 시군구 한정', state.sido + ' 전체', '전국 공통']
         : ['시군구 한정', '시도 전체', '전국 공통'];
  }

  // ── ① 지역 화면 ─────────────────────────────────────────────────────────
  function countBy(fn) {
    var c = {};
    items.forEach(function (it) { if (passFilters(it)) fn(it).forEach(function (k) { c[k] = (c[k] || 0) + 1; }); });
    return c;
  }
  // 2026-11-29 사용자 지시: 건수에 따라 색을 달리하지 않는다(경계선으로만 지역 구분). 건수는 화면 낭독용 이름표(aria-label)에만 남긴다.
  function shade() { return ''; }
  function regionNode(d, cls, label, onPick) {
    var node = svg('path', { d: d, 'class': cls, tabindex: 0, role: 'button', 'aria-label': label }, svg('title', null, label));
    node.addEventListener('click', onPick);
    node.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } });
    return node;
  }
  /* 이름표 글자가 화면에서 약 12.5px 로 보이도록 지도 단위로 바꾼다(지도는 확대·축소되므로 화면 폭으로 계산). */
  function labelSize(map, w, h) {
    var r = map.getBoundingClientRect();
    var scale = r.width ? Math.min(r.width / w, (r.height || r.width * h / w) / h) : 350 / w;
    return 13 / scale;
  }
  function overlap(a, b) { return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height; }
  function renderMap() {
    var map = $('#map'), far = $('#farRow');
    map.textContent = '';
    far.textContent = ''; far.hidden = true;
    if (!state.sido) {
      var vb = GEO.viewBox, pad = 12, w = vb[2] + pad * 2, h = vb[3] + pad * 2;
      map.setAttribute('viewBox', [vb[0] - pad, vb[1] - pad, w, h].join(' '));
      var cnt = countBy(function (it) { return it.p['시도']; }), max = 1, k;
      for (k in cnt) max = Math.max(max, cnt[k]);
      var fs = labelSize(map, w, h), labels = [];
      GEO.sido.forEach(function (s) {
        var n = cnt[s.id] || 0;
        map.appendChild(regionNode(s.d, 'region' + shade(n, max), s.name + ', 지역 사업 ' + n + '건', function () { pick(s.id, ''); }));
        var o = NUDGE[s.id] || [0, 0];
        labels.push(svg('text', { x: s.c[0] + o[0], y: s.c[1] + o[1] + fs * 0.35, 'font-size': fs, 'stroke-width': fs / 4 }, s.id));
      });
      labels.forEach(function (t) { map.appendChild(t); });
      return;
    }
    var g = window.GEO_SGG && window.GEO_SGG[state.sido];
    if (!g) {
      hint('지도를 불러오는 중이에요…');
      var want = state.sido;
      loadScript('geo/sgg_' + sidoById[want].code + '.js').then(function () { if (state.sido === want) renderMap(); },
        function () { hint('지도를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'); });
      return;
    }
    var b = g.box, p2 = Math.max(b[2], b[3]) * 0.04, w2 = b[2] + p2 * 2, h2 = b[3] + p2 * 2;
    map.setAttribute('viewBox', [b[0] - p2, b[1] - p2, w2, h2].join(' '));
    var c2 = countBy(function (it) { return it.p['시도'].indexOf(state.sido) >= 0 ? it.p['시군구'] : []; }), m2 = 1, k2;
    for (k2 in c2) m2 = Math.max(m2, c2[k2]);
    var fs2 = labelSize(map, w2, h2), lab2 = [];
    g.regions.forEach(function (r) {
      var n = c2[r.name] || 0;
      map.appendChild(regionNode(r.d, 'region' + shade(n, m2) + (state.sgg === r.name ? ' sel' : ''), r.name + ', 이 지역 한정 사업 ' + n + '건',
        function () { choose(state.sido, r.name); }));
      if (r.far) {      // 땅 대부분이 지도 범위 밖인 섬 지역(옹진군·울릉군) — 지도 아래 버튼으로 고른다
        if (far.hidden) { far.hidden = false; far.appendChild(el('span', { 'class': 'far-name', text: '지도 밖 섬 지역' })); }
        far.appendChild(el('button', { type: 'button', 'class': 'chip', 'aria-pressed': String(state.sgg === r.name), text: r.name,
          onclick: function () { choose(state.sido, r.name); } }));
        return;
      }
      lab2.push({ n: n, name: r.name, t: svg('text', { x: r.c[0], y: r.c[1] + fs2 * 0.35, 'font-size': fs2, 'stroke-width': fs2 / 4 }, r.name) });
    });
    // 좁은 곳은 이름표가 겹친다 — 고른 곳·사업 많은 곳부터 놓고 겹치는 이름표는 숨긴다(누르면 위 '선택한 지역'에 이름이 뜬다)
    lab2.sort(function (a, b2) { return (b2.name === state.sgg) - (a.name === state.sgg) || b2.n - a.n; });
    var placed = [];
    lab2.forEach(function (x) {
      map.appendChild(x.t);
      var bb;
      try { bb = x.t.getBBox(); } catch (e) { return; }
      if (placed.some(function (o) { return overlap(bb, o); })) map.removeChild(x.t); else placed.push(bb);
    });
  }
  function renderRegion() {
    // 설명글 없이 지도만 보여 준다. 어느 단계인지는 상단바 제목(전국 = '지역 선택', 시도 안 = 시도 이름)으로 안다.
    $('#barTitle').textContent = state.sido ? sidoById[state.sido].name : TITLES.region;
    $('#barBack').hidden = !state.sido;          // 전국 지도가 맨 위 단계 — 더 올라갈 곳이 없다
    hint('');
    renderMap();
    $('#btnGoList').textContent = (state.sido ? sidoById[state.sido].name : '전국') + ' 전체 보기';
  }
  function hint(msg) { var h = $('#mapHint'); h.textContent = msg; h.hidden = !msg; }
  /* 시군구(또는 '전체')를 고르면 설명·확인 단계 없이 바로 사업 목록으로 간다. */
  function choose(sido, sgg) {
    if (sido && !sidoById[sido]) sido = '';
    if (!sido || sidoById[sido].sgg.indexOf(sgg) < 0) sgg = '';
    state.sido = sido; state.sgg = sgg; shown = 40;
    saveState(); go('list');
  }
  function pick(sido, sgg) {
    if (sido && !sidoById[sido]) sido = '';
    if (!sido || sidoById[sido].sgg.indexOf(sgg) < 0) sgg = '';
    state.sido = sido; state.sgg = sgg; shown = 40;
    saveState(); renderRegion();
  }

  // ── ② 목록 화면 ─────────────────────────────────────────────────────────
  function regionLabel(p) {
    if (!p['시도'].length) return '전국';
    var sg = p['시군구'], s = p['시도'].length > 3 ? p['시도'].length + '개 시도' : p['시도'].join('·');
    if (!sg.length) return s + ' 전체';
    return s + ' ' + (sg.length > 3 ? sg.slice(0, 3).join('·') + ' 외 ' + (sg.length - 3) : sg.join('·'));
  }
  function tagScope(p) { return !p['시도'].length ? 'nation' : p['시군구'].length ? 'sgg' : 'sido'; }
  function tags(it) {
    var p = it.p, out = [el('span', { 'class': 'tag scope-' + tagScope(p), text: regionLabel(p) }), el('span', { 'class': 'tag', text: p['분야6'] })];
    if (newIds[p['공고ID']]) out.unshift(el('span', { 'class': 'tag new', text: '새 사업' }));
    if (p['대상구분']) out.push(el('span', { 'class': 'tag warn', text: p['대상구분'] + ' 대상' }));
    if (p['시군구_미검증'] && p['시군구_미검증'].length && p['시군구근거'] === '제목')
      out.push(el('span', { 'class': 'tag warn', text: '지역 확인 필요' }));
    return out;
  }
  /* 목록 위 버튼 줄 = 분야(전체·자금·경영·창업·인력·기타). 여러 개를 함께 고를 수 있고 '전체'는 모두 해제. */
  function renderFieldChips() {
    var a = $('#fField');
    a.textContent = '';
    function chip(label, on, act) {
      a.appendChild(el('button', { type: 'button', 'class': 'chip', 'aria-pressed': String(on), text: label,
        onclick: function () { act(); shown = 40; saveState(); renderList(); window.scrollTo(0, 0); } }));
    }
    chip('전체', !state.fields.length, function () { state.fields = []; });
    FIELDS.forEach(function (name) {
      chip(name, state.fields.indexOf(name) >= 0, function () {
        var i = state.fields.indexOf(name);
        if (i >= 0) state.fields.splice(i, 1); else state.fields.push(name);
      });
    });
  }
  /* 목록 카드용 한 줄: '등록 05.08 · 마감 12.10(목) D-12'. 올해가 아닌 날짜만 연도를 붙인다. */
  function shortDate(s, week) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    if (!m) return s || '';
    return (+m[1] !== new Date().getFullYear() ? m[1] + '.' : '') + m[2] + '.' + m[3] +
           (week ? '(' + WEEK[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] + ')' : '');
  }
  function dateLine(it) {
    var p = it.p, end = p['신청종료'], soon = it.st === 'soon' ? ' soon' : '';
    var left = end && it.st !== 'upcoming' ? (it.left === 0 ? '오늘 마감' : 'D-' + it.left) : '';
    return el('p', { 'class': 'dateline' },
      el('span', { 'class': 'k', text: '등록' }), el('b', { text: shortDate(p['등록일']) || '-' }),
      el('span', { 'class': 'sep', text: '·' }),
      el('span', { 'class': 'k', text: '마감' }), el('b', { 'class': soon.trim() || null, text: end ? shortDate(end, true) : (p['기간원문'] || '공고문 확인') }),
      left ? el('b', { 'class': 'left' + soon, text: left }) : null);
  }
  /* 접수 상태는 따로 거르지 않고, 공고마다 등록일과 마감일을 나눠 보여 준다(11-28 사용자 지시). */
  function dateRows(it, withStart) {
    var p = it.p, end = p['신청종료'];
    var endText = end ? fullDate(end) : (p['기간원문'] || '공고문 확인');
    var left = end && it.st !== 'upcoming' ? (it.left === 0 ? '오늘 마감' : 'D-' + it.left) : '';
    return el('dl', { 'class': 'dates' },
      el('div', null, el('dt', { text: '등록' }), el('dd', { text: fullDate(p['등록일']) || '-' })),
      withStart && p['신청시작'] ? el('div', null, el('dt', { text: '접수 시작' }), el('dd', { text: fullDate(p['신청시작']) })) : null,
      el('div', { 'class': it.st === 'soon' ? 'soon' : null }, el('dt', { text: '마감' }),
        el('dd', null, endText, left ? el('span', { 'class': 'left', text: left }) : null)));
  }
  function renderList() {
    var r = compute(), names = scopeNames();
    $('#regionName').textContent = whereName();
    var lead = $('#listLead');
    lead.textContent = '';
    append(lead, [state.sido ? '받을 수 있는 사업 ' : '전국 지원사업 ', el('b', { text: r.all.length + '건' })]);
    $('#listBreak').textContent = ['sgg', 'sido', 'nation'].map(function (k, i) { return names[i] + ' ' + r.cnt[k]; }).join(' · ');
    renderFieldChips();
    if ($('#fQuery').value !== state.q) $('#fQuery').value = state.q;

    var list = $('#list');
    list.textContent = '';
    if (!r.all.length) {
      list.appendChild(el('div', { 'class': 'empty', text: '조건에 맞는 사업이 없어요. 필터를 줄이거나 지역을 넓혀 보세요.' }));
      return;
    }
    r.all.slice(0, shown).forEach(function (it) {
      var p = it.p;
      list.appendChild(el('button', { type: 'button', 'class': 'card', onclick: function () { go('detail=' + encodeURIComponent(p['공고ID'])); } },
        el('div', { 'class': 'card-top' }, tags(it), p['소관기관'] ? el('span', { 'class': 'org', text: p['소관기관'] }) : null),
        el('h3', { text: p['사업명'] }),
        dateLine(it)));
    });
    if (r.all.length > shown)
      list.appendChild(el('div', { 'class': 'more' }, el('button', { type: 'button', 'class': 'btn ghost',
        text: '더 보기 (' + (r.all.length - shown) + '건 남음)', onclick: function () { shown += 40; renderList(); } })));
  }

  // ── ③ 상세 화면 ─────────────────────────────────────────────────────────
  function sec(title, body, note) {
    if (!body) return null;
    return el('div', { 'class': 'd-sec' }, el('h3', { text: title }), el('p', { text: body }), note ? el('small', { text: note }) : null);
  }
  function renderDetail(it) {
    var p = it.p, v = $('#vDetail'), sum = p['요약'] || {}, rows = [], k;
    for (k in sum) rows.push(el('dt', { text: k }), el('dd', { text: sum[k] }));
    if (p['제약조건'] && p['제약조건'].length) rows.push(el('dt', { text: '미리 확인할 조건' }), el('dd', { text: p['제약조건'].join(', ') }));
    var site = safeUrl(p['신청사이트']), url = safeUrl(p['상세URL']);
    v.textContent = '';
    append(v, [
      el('div', { 'class': 'card-top' }, tags(it)),
      el('h2', { 'class': 'd-title', text: p['사업명'] }),
      el('div', { 'class': 'd-key' }, dateRows(it, true)),
      sec('사업 개요', p['개요'], p['개요'] ? '기관이 기업마당에 올린 글 그대로예요.' : ''),
      sec('신청 방법', p['신청방법']),
      sec('문의처', p['문의처']),
      sec('소관 · 수행기관', [p['소관기관'], p['수행기관']].filter(Boolean).join(' · ')),
      rows.length ? el('details', { 'class': 'auto', open: !p['개요'] },
        el('summary', { text: '공고문 자동 요약 (틀릴 수 있어요)' }),
        el('div', { 'class': 'in' }, p['지원규모'] ? el('p', { text: '지원 규모: ' + p['지원규모'] }) : null, el('dl', null, rows))) : null,
      el('p', { 'class': 'd-note', text: '자동으로 정리한 내용이에요. 실제 사업 내용은 원문 공고에서 확인한 뒤 신청하세요.' }),
      (url || site) ? el('div', { 'class': 'd-actions' },
        site && url ? el('a', { 'class': 'btn ghost', href: site, target: '_blank', rel: 'noopener noreferrer', text: '신청 사이트' }) : null,
        el('a', { 'class': 'btn primary grow', href: url || site, target: '_blank', rel: 'noopener noreferrer' }, '원문 공고 보기', icon('link'))) : null
    ]);
  }

  // ── 수집 점검 알림(관리자 기기에서만) ───────────────────────────────────
  /* 2026-12-09 사용자 지시: 공고 갱신이 10일 넘게 멈추거나 어느 지역 기관 사이트를 10일 넘게 못 읽으면 앱에서 알린다.
     고객 화면에는 보이지 않는다 — 주소 끝에 ?admin=1 을 한 번 붙여 열었거나 '내 정보' 제목을 5번 누른 기기에서만 보인다
     (끄기: ?admin=0 또는 다시 5번). 홈 화면에 추가한 앱은 저장소가 따로일 수 있어 '5번 누르기'를 함께 둔다.
     판단 자료는 data/status.json(비밀 아님): checked = PC 가 마지막으로 수집·확인한 때, newest = 기업마당 최신 등록일,
     bad = 마지막 수집에서 한 건도 못 읽은 출처와 그 전에 마지막으로 정상이던 날.
     며칠째인지는 여기서 오늘 날짜로 센다 — PC 가 꺼져 갱신 자체가 멈춘 경우도 잡으려고. */
  function isAdmin() { try { return localStorage.getItem(ADMIN_KEY) === '1'; } catch (e) { return false; } }
  function setAdmin(on) {
    try { if (on) localStorage.setItem(ADMIN_KEY, '1'); else localStorage.removeItem(ADMIN_KEY); } catch (e) { /* 무시 */ }
  }
  function daysSince(s) {
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(s || '');
    return m ? Math.round((Date.parse(today) - Date.parse(m[1])) / 86400000) : null;
  }
  function findAlerts(st) {
    var out = [], d = daysSince(st.checked);
    if (d !== null && d >= ALERT_DAYS) out.push('공고 갱신이 ' + d + '일째 멈췄어요 (마지막 ' + shortDate(String(st.checked).slice(0, 10)) + ')');
    d = daysSince(st.newest);
    if (d !== null && d >= ALERT_DAYS) out.push('기업마당 새 공고가 ' + d + '일째 없어요');
    (Array.isArray(st.bad) ? st.bad : []).forEach(function (b) {
      var n = daysSince(b && b.since);
      if (n !== null && n >= ALERT_DAYS) out.push(String(b.n || '').slice(0, 60) + ' 수집이 ' + n + '일째 안 돼요');
    });
    return out;
  }
  function renderAlert() {
    var box = $('#adminAlert');
    alerts = isAdmin() && statusInfo ? findAlerts(statusInfo) : [];
    box.textContent = '';
    box.hidden = !alerts.length;
    if (alerts.length) append(box, [el('strong', { text: '수집 점검이 필요해요' }),
      el('ul', null, alerts.map(function (t) { return el('li', { text: t }); }))]);
  }
  function tapAdmin() {          // '내 정보' 제목을 3초 안에 5번 누르면 관리자 표시를 켜고 끈다
    var t = Date.now();
    taps = taps.filter(function (x) { return t - x < 3000; });
    taps.push(t);
    if (taps.length < 5) return;
    taps = [];
    setAdmin(!isAdmin());
    renderAlert(); renderMe();
  }

  // ── 새 지원사업 알림(12-25) ──────────────────────────────────────────────
  /* 2026-12-25 사용자 지시: 사업자가 자기 계정으로 들어오면, 그 계정의 지역에 새로 올라온 지원사업을 팝업으로 알린다.
     기준 지역 = 계정에 정해 둔 기본 지역. 없으면(공개 화면) 이 기기에서 마지막으로 고른 지역. 지역이 없으면(전국) 알리지 않는다.
     알리는 범위는 목록의 '받을 수 있는 사업'과 같다: 그 시군구 한정 + 시도 전체 + 전국 공통(계정에 기본 분야가 있으면 그 분야만).
     '새 사업' = 이 기기에서 이 계정으로 마지막으로 확인한 뒤 처음 보이는 공고. 본 공고 ID 를 기기에 적어 둔다
     (서버가 없어 기기마다 따로 기억한다 — 휴대폰을 바꾸면 처음부터). 처음 들어온 기기는 적어 둔 것이 없으니 최근 NEW_DAYS 일 안에 등록된 공고만 알린다.
     팝업을 닫거나 사업을 눌러야 '확인함'으로 적는다 — 읽지 않고 앱을 끄면 다음에 다시 뜬다.
     앱이 꺼져 있을 때 휴대폰에 오는 알림(푸시)이 아니다 — 앱을 열 때만 뜬다. */
  function seenKey() { return SEEN_KEY + stateKey.slice(KEY.length); }          // 계정(ID 칸)마다 따로
  function readSeen() {
    try { var a = JSON.parse(localStorage.getItem(seenKey()) || 'null'); return Array.isArray(a) ? a : null; } catch (e) { return null; }
  }
  function canStore() {          // 기억해 둘 수 없는 환경(사생활 보호 모드 등)에서는 열 때마다 뜨므로 알리지 않는다
    try { localStorage.setItem(SEEN_KEY + '.t', '1'); localStorage.removeItem(SEEN_KEY + '.t'); return true; } catch (e) { return false; }
  }
  function markSeen() {          // 지금 피드의 공고를 모두 '확인함'으로. 수집이 하루 빠졌다 돌아온 공고가 다시 뜨지 않게 예전 ID 도 SEEN_MAX 개까지 남긴다
    var now = {}, ids = items.map(function (it) { now[it.p['공고ID']] = 1; return it.p['공고ID']; });
    var old = (readSeen() || []).filter(function (id) { return !now[id]; });
    try { localStorage.setItem(seenKey(), JSON.stringify(old.concat(ids).slice(-SEEN_MAX))); } catch (e) { /* 무시 */ }
  }
  function alertRegion() {
    var d = fromDefaults(session && session.defaults);
    if (d.sido) return { sido: d.sido, sgg: d.sgg, fields: d.fields };
    return state.sido ? { sido: state.sido, sgg: state.sgg, fields: [] } : null;
  }
  function regionRank(it, r) {   // 0 시군구 한정 · 1 시도 전체 · 2 전국 공통 · -1 이 지역 사업이 아님 (scopeOf 와 같은 기준)
    var sd = it.p['시도'], sg = it.p['시군구'];
    if (!sd.length) return 2;
    if (sd.indexOf(r.sido) < 0) return -1;
    if (!sg.length) return 1;
    return !r.sgg || sg.indexOf(r.sgg) >= 0 ? 0 : -1;
  }
  function findNew(r) {
    var seen = readSeen(), have = {}, since = ymd(new Date(Date.now() - NEW_DAYS * 86400000));
    (seen || []).forEach(function (id) { have[id] = 1; });
    var out = items.filter(function (it) {
      if (it.st === 'closed' || regionRank(it, r) < 0) return false;
      if (r.fields.length && r.fields.indexOf(it.p['분야6']) < 0) return false;
      return seen ? !have[it.p['공고ID']] : (it.p['등록일'] || '') >= since;
    });
    out.sort(function (a, b) { return regionRank(a, r) - regionRank(b, r) || (b.p['등록일'] || '').localeCompare(a.p['등록일'] || ''); });
    return { list: out, first: !seen };
  }
  function checkNew() {          // 들어올 때마다 한 번(start)
    newIds = {}; newFirst = false; popRegion = null;
    $('#newPop').hidden = true; document.body.classList.remove('pop-open');
    var r = alertRegion();
    if (!r || !canStore()) return;
    var f = findNew(r);
    if (!f.list.length) { markSeen(); return; }
    f.list.forEach(function (it) { newIds[it.p['공고ID']] = 1; });
    openNewPop(f.list, r, f.first);
  }
  function openNewPop(list, r, first) {
    var title = $('#newPopTitle'), box = $('#newPopList');
    title.textContent = '';
    append(title, ['새 지원사업 ', el('b', { text: list.length + '건' })]);
    $('#newPopSub').textContent = (r.sgg ? r.sido + ' ' + r.sgg : sidoById[r.sido].name) + ' · ' +
      (first ? '최근 ' + NEW_DAYS + '일 동안 올라온 사업이에요.' : '지난번에 확인한 뒤 새로 올라온 사업이에요.');
    box.textContent = '';
    list.slice(0, NEW_SHOW).forEach(function (it) {
      var p = it.p;
      box.appendChild(el('button', { type: 'button', 'class': 'card', onclick: function () { closeNewPop(); go('detail=' + encodeURIComponent(p['공고ID'])); } },
        el('div', { 'class': 'card-top' }, el('span', { 'class': 'tag scope-' + tagScope(p), text: regionLabel(p) }), el('span', { 'class': 'tag', text: p['분야6'] })),
        el('h3', { text: p['사업명'] }),
        dateLine(it)));
    });
    if (list.length > NEW_SHOW) box.appendChild(el('p', { 'class': 'pop-more', text: '외 ' + (list.length - NEW_SHOW) + '건은 목록에서 볼 수 있어요.' }));
    popRegion = r;
    $('#newPop').hidden = false;
    document.body.classList.add('pop-open');
    box.scrollTop = 0;
    $('#newPopGo').focus();
  }
  function closeNewPop() {
    if ($('#newPop').hidden) return;
    $('#newPop').hidden = true;
    document.body.classList.remove('pop-open');
    markSeen();
  }
  function goNewList() {         // 알림 지역의 목록으로 — 새 사업이 맨 위에 '새 사업' 꼬리표와 함께 보인다
    var r = popRegion;
    closeNewPop();
    if (!r) return;
    state.sido = r.sido; state.sgg = r.sgg; state.fields = r.fields.slice(); state.q = ''; newFirst = true; shown = 40;
    saveState();
    if (lastRoute === 'list') { renderList(); window.scrollTo(0, 0); } else go('list');
  }

  // ── ④ 내 정보 화면 ──────────────────────────────────────────────────────
  function meRow(k, v) { return el('div', { 'class': 'me-row' }, el('div', { 'class': 'k', text: k }), el('div', { 'class': 'v', text: v })); }
  function renderMe() {
    var v = $('#vMe'), d = (session && session.defaults) || {};
    var open = !!(session && OPEN && session.id === OPEN.id);       // 로그인 없이 들어온 공개 화면
    var link = isLinkId(session && session.id);                     // 고객 전용 링크로 들어온 화면 — 무작위 ID 는 보여 주지 않는다
    v.textContent = '';
    append(v, [
      el('h2', { 'class': 'lead', onclick: tapAdmin, text: open || link ? '우리 동네 지원사업' : session ? session.id + ' 님' : '개발용 화면(로그인 없음)' }),
      el('div', { 'class': 'me-list' },
        session && !open ? meRow('내 기본 지역', ((d.sido || '') + ' ' + (d.sgg || '')).trim() || '정해지지 않음(전국)') : null,
        session && d.fields && d.fields.length ? meRow('내 기본 분야', d.fields.join(' · ')) : null,
        meRow('공고가 바뀐 때', niceTime(window.FEED && FEED['수집시각']) || '-'),
        checkedAt ? meRow('마지막으로 확인한 때', niceTime(checkedAt)) : null,
        isAdmin() ? meRow('수집 점검(관리자)', !statusInfo ? '확인 중' : alerts.length ? '경고 ' + alerts.length + '건' : '정상') : null),
      el('div', { 'class': 'me-actions' },
        session ? el('button', { type: 'button', 'class': 'btn ghost block', text: open ? '지역·분야 선택 처음으로' : '내 기본 설정으로 되돌리기',
          onclick: function () { state = fromDefaults(session.defaults); shown = 40; saveState(); go(open ? 'region' : 'list'); } }) : null,
        session && !open && !link ? el('button', { type: 'button', 'class': 'btn ghost block', text: '로그아웃',
          onclick: function () { forget(); history.replaceState(null, '', location.pathname + location.search); location.reload(); } }) : null),
      el('div', { 'class': 'me-notes' },
        el('p', { text: '요약과 지원 규모는 공고문에서 자동으로 뽑은 것이라 틀릴 수 있어요. 실제 사업 내용은 원문 공고에서 확인한 뒤 신청하세요.' }),
        el('p', { text: '공고 출처: 기업마당(bizinfo.go.kr) 공개 API, 각 시도 지원기관 누리집.' }),
        el('p', { text: GEO.attribution }),
        el('p', { text: '아이콘: Lucide (ISC License).' }))
    ]);
  }

  // ── 화면 전환 ───────────────────────────────────────────────────────────
  var TITLES = { region: '지역 선택', list: '지원사업', detail: '사업 상세', me: '내 정보' };
  function parseRoute() {
    var h = location.hash.replace(/^#\/?/, ''), i = h.indexOf('=');
    return { name: i < 0 ? h : h.slice(0, i), arg: i < 0 ? '' : decodeURIComponent(h.slice(i + 1)) };
  }
  function go(h) { location.hash = '#/' + h; }
  function homeRoute() { return state.sido ? 'list' : 'region'; }
  function onRoute() {
    if (!started) return;
    var r = parseRoute(), it = null;
    if (!TITLES[r.name]) { location.replace('#/' + homeRoute()); return; }
    if (r.name === 'detail') { it = byId[r.arg]; if (!it) { location.replace('#/list'); return; } }
    if (lastRoute === 'list') listScroll = window.scrollY || 0;
    var listLike = r.name === 'list';
    $('#vRegion').hidden = r.name !== 'region';
    $('#vList').hidden = !listLike;
    $('#vDetail').hidden = r.name !== 'detail';
    $('#vMe').hidden = r.name !== 'me';
    $('#tabbar').hidden = r.name === 'detail';
    $('#barBack').hidden = !(r.name === 'detail' || r.name === 'list' || (r.name === 'region' && state.sido));
    $('#barTitle').textContent = TITLES[r.name];
    var tab = listLike || r.name === 'detail' ? 'list' : r.name;
    Array.prototype.forEach.call(document.querySelectorAll('#tabbar a'), function (a) {
      if (a.getAttribute('data-tab') === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (r.name === 'region') { renderRegion(); window.scrollTo(0, 0); }
    else if (r.name === 'list') {
      if (lastRoute === 'detail' && $('#list').childNodes.length) window.scrollTo(0, listScroll);   // 상세에서 돌아오면 보던 자리로
      else { renderList(); window.scrollTo(0, 0); }
    }
    else if (r.name === 'detail') { renderDetail(it); window.scrollTo(0, 0); }
    else if (r.name === 'me') { renderMe(); window.scrollTo(0, 0); }
    lastRoute = r.name;
  }

  function fatal(msg) {
    $('#login').hidden = true; $('#bar').hidden = true; $('#tabbar').hidden = true;
    var m = $('#view');
    m.hidden = false;
    m.textContent = '';
    m.appendChild(el('p', { 'class': 'fatal', text: msg }));
  }

  // ── 로그인 ──────────────────────────────────────────────────────────────
  function getBytes(path) {
    return fetch(path, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(path + ' ' + r.status);
      return r.arrayBuffer();
    }).then(function (b) { return new Uint8Array(b); });
  }
  function readSaved() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function forget() {
    try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { /* 무시 */ }
  }
  function remember(res, keep) {
    forget();
    try { (keep ? localStorage : sessionStorage).setItem(SESSION_KEY, JSON.stringify({ slot: res.slot, kek: res.kek, link: isLinkId(res.id) ? 1 : 0 })); } catch (e) { /* 무시 */ }
  }
  var LOGIN_MSG = {
    denied: '아이디 또는 비밀번호가 맞지 않아요.',
    network: '데이터를 불러오지 못했어요. 잠시 뒤 다시 시도해 주세요.',
    stale: '데이터가 갱신되는 중이에요. 잠시 뒤 다시 시도해 주세요.',
    format: '데이터 형식이 맞지 않아요. 관리자에게 알려 주세요.'
  };
  // ── 고객 전용 링크(12-18) ────────────────────────────────────────────────
  // 주소 끝 `#k=<24글자>` = 무작위 ID 8글자 + 비밀번호 16글자(`링크관리.py` 가 만든다). # 뒤는 서버로 전송되지 않는다.
  // 링크를 누르면 기억해 둔 로그인보다 먼저 쓰고, 항상 그 계정의 기본 지역으로 연다. 연 뒤에는 주소창에서 지운다.
  var LINK_DEAD = '이 링크는 더 이상 쓸 수 없어요. 담당 직원에게 새 링크를 요청해 주세요.';
  function isLinkId(id) { return /^k-/.test(id || ''); }
  function linkToken() { var m = /^#k=(.*)$/.exec(location.hash); return m ? m[1].trim().toLowerCase() : null; }
  function dropToken() { history.replaceState(null, '', location.pathname + location.search); }
  function linkEnter(tok) {
    $('#login').hidden = true; $('#view').hidden = true; $('#bar').hidden = true; $('#tabbar').hidden = true;
    started = false;
    if (!/^[a-z0-9]{24}$/.test(tok)) { dropToken(); showLogin(LINK_DEAD); return; }
    loading(true);
    Lock.login('k-' + tok.slice(0, 8), tok.slice(8), getBytes).then(function (res) {
      loading(false); dropToken();
      try { localStorage.removeItem(KEY + '.' + res.slot); } catch (e) { /* 무시 */ }
      entered(res, true);
    }, function (err) {
      var code = err && err.code;
      if (code === 'denied') { dropToken(); showLogin(LINK_DEAD); }
      else showLogin(LOGIN_MSG[code] || LOGIN_MSG.network);          // 주소를 남겨 두어 새로고침하면 다시 시도한다
    });
  }
  function loading(on) { var n = $('#loading'); if (n) n.hidden = !on; }
  // 공개용 계정으로 자동 입장. 한 번 들어오면 열쇠를 이 기기에 기억해 다음부터는 바로 열린다. 실패하면 로그인 화면으로(안내 문구와 함께).
  function openEnter() {
    loading(true);
    Lock.login(OPEN.id, OPEN.pw, getBytes).then(function (res) { loading(false); entered(res, true); },
      function (err) { loading(false); showLogin(LOGIN_MSG[err && err.code] || LOGIN_MSG.network); });
  }
  function showLogin(msg) {
    loading(false);
    $('#login').hidden = false;
    $('#view').hidden = true; $('#bar').hidden = true; $('#tabbar').hidden = true;
    $('#loginMsg').textContent = msg || '';
    // 공개 접속을 닫은 뒤에는 링크로 들어오는 것이 기본이다 — 아이디 칸은 관리자용으로 접어 둔다
    var byLink = !OPEN;
    $('#loginSub').textContent = byLink ? '담당 직원이 카톡으로 보내 드린 전용 링크를 눌러 주세요.' : '안내받은 아이디와 비밀번호를 입력해 주세요.';
    $('#loginFields').hidden = byLink;
    $('#loginById').hidden = !byLink;
  }
  function busy(on) {
    var btn = $('#loginBtn');
    btn.disabled = on;
    btn.querySelector('.spin').hidden = !on;
    btn.querySelector('.btn-label').textContent = on ? '확인하는 중…' : '들어가기';
  }
  function entered(res, keep) {
    session = { id: res.id, slot: res.slot, defaults: res.defaults };
    stateKey = KEY + '.' + res.slot;
    if (keep !== null) remember(res, keep);
    start(res.feed);
  }
  function wire() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-ic]'), function (n) { n.parentNode.replaceChild(icon(n.getAttribute('data-ic')), n); });
    $('#loginForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var id = $('#loginId').value, pw = $('#loginPw').value;
      if (!id.trim() || !pw.trim()) { $('#loginMsg').textContent = '아이디와 비밀번호를 입력해 주세요.'; return; }
      busy(true);
      $('#loginMsg').textContent = '';
      Lock.login(id, pw, getBytes).then(function (res) {
        $('#loginPw').value = '';
        entered(res, $('#loginKeep').checked);
      }, function (err) {
        $('#loginMsg').textContent = LOGIN_MSG[err && err.code] || LOGIN_MSG.network;
      }).then(function () { busy(false); });
    });
    $('#loginById').addEventListener('click', function () { $('#loginFields').hidden = false; $('#loginById').hidden = true; $('#loginId').focus(); });
    // 뒤로가기 화살표: 한 단계씩 위로 — 상세 → 목록 → 지역(시군구 지도) → 전국 지도
    $('#barBack').addEventListener('click', function () {
      if (lastRoute === 'detail') { if (history.length > 1) history.back(); else go('list'); }
      else if (lastRoute === 'list') go('region');
      else if (lastRoute === 'region' && state.sido) pick('', '');
    });
    $('#btnGoList').addEventListener('click', function () { choose(state.sido, ''); });
    $('#newPopClose').addEventListener('click', closeNewPop);
    $('#newPopGo').addEventListener('click', goNewList);
    $('#newPop').addEventListener('click', function (e) { if (e.target === e.currentTarget) closeNewPop(); });      // 바깥(어두운 곳)을 눌러도 닫힌다
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeNewPop(); });
    $('#btnRegion').addEventListener('click', function () { go('region'); });
    var timer;
    $('#fQuery').addEventListener('input', function (e) {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = e.target.value.trim(); shown = 40; saveState(); renderList(); }, 250);
    });
    window.addEventListener('hashchange', function () { var t = linkToken(); if (t !== null) linkEnter(t); else onRoute(); });
    var rt;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (started && lastRoute === 'region') renderMap(); }, 200); });
  }

  function start(feed) {
    window.FEED = feed;
    items = feed['공고'].map(prep);
    byId = {};
    items.forEach(function (it) { byId[it.p['공고ID']] = it; });
    state = loadState();
    if (state.sido && !sidoById[state.sido]) { state.sido = ''; state.sgg = ''; }
    if (state.sido && sidoById[state.sido].sgg.indexOf(state.sgg) < 0) state.sgg = '';
    if (session) getBytes('data/status.json').then(function (u) {
      statusInfo = JSON.parse(new TextDecoder().decode(u)) || {};
      checkedAt = statusInfo.checked || '';
      renderAlert();
      if (lastRoute === 'me') renderMe();
    }).catch(function () {});
    $('#login').hidden = true;
    $('#view').hidden = false; $('#bar').hidden = false; $('#tabbar').hidden = false;
    started = true; lastRoute = '';
    $('#list').textContent = '';
    checkNew();          // 새 지원사업 알림 — 목록을 그리기 전에(‘새 사업’ 꼬리표가 첫 화면부터 붙게)
    if (!TITLES[parseRoute().name]) location.replace('#/' + homeRoute());
    onRoute();
  }

  function boot() {
    if (!window.GEO) return fatal('지도 파일을 읽지 못했어요.');
    GEO.sido.forEach(function (s) { sidoById[s.id] = s; });
    var adm = /[?&]admin=([01])(?:&|$)/.exec(location.search);      // 관리자 표시 켜기(1)·끄기(0) — 이 기기에 기억한다
    if (adm) setAdmin(adm[1] === '1');
    wire();
    // 개발용 평문 모드: 이 PC(로컬 주소·파일 열기)에서 주소에 ?dev=1 을 붙였을 때만. 공개판에는 평문 파일이 없다.
    var local = location.protocol === 'file:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
    if (local && /[?&]dev=1/.test(location.search)) {
      loadScript('../dev/feed.js').then(function () { start(window.FEED); },
        function () { fatal('개발용 평문 피드(지도앱\\dev\\feed.js)가 없어요.'); });
      return;
    }
    if (!window.Lock || !window.crypto || !crypto.subtle || typeof DecompressionStream === 'undefined')
      return fatal('이 브라우저에서는 열 수 없어요. 최신 크롬·삼성 인터넷·사파리로 열어 주세요.');
    var tok = linkToken();
    if (tok !== null) return linkEnter(tok);
    var saved = readSaved();
    if (!saved) return OPEN ? openEnter() : showLogin('');
    loading(true);
    Lock.resume(saved, getBytes).then(function (res) { loading(false); entered(res, null); }, function (err) {
      if (err && err.code === 'denied') { forget(); if (OPEN) openEnter(); else showLogin(saved.link ? LINK_DEAD : ''); }
      else showLogin(LOGIN_MSG[err && err.code] || LOGIN_MSG.network);
    });
  }
  boot();
})();

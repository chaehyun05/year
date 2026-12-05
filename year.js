(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const DATA_KEY = 'myyear-data-v1';
const ROOM_KEY = 'myyear-room-name';
const NOW = new Date();
const THIS_YEAR = NOW.getFullYear();
const THIS_MONTH = NOW.getMonth() + 1;
const MONTHS = [1,2,3,4,5,6,7,8,9,10,11,12];
// 체크한 항목은 목록 맨 아래로 (안 한 것 먼저, 원래 순서 유지)
const doneLast = (arr) => [...arr.filter((x) => !x.done), ...arr.filter((x) => x.done)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------------- 데이터 ---------------- */
const BLOCK_COLORS = ['#2340E8', '#F06A2C', '#10A37F', '#E5487D', '#7A4FE0', '#E0A800', '#0EA5C6', '#6B7280'];
function blank() {
  return { kind: 'myyear', version: 1, years: [0,1,2,3,4].map((i) => THIS_YEAR + i), plans: {}, todos: [], mandals: [], blocks: [], money: { start: 0, sources: [] }, exams: [] };
}
/* 금액 */
const okWon = (n) => Number.isInteger(n) && n > 0 && n <= 1e12;
const parseWon = (v) => { const n = parseInt(String(v).replace(/[^\d]/g, ''), 10); return okWon(n) ? n : 0; };
const won = (n) => `${(n < 0 ? '−' : '')}${Math.abs(n).toLocaleString('ko-KR')}원`;
function wonShort(n) {
  const a = Math.abs(n), sg = n < 0 ? '−' : '';
  const r = (x) => String(Math.round(x * 10) / 10);
  if (a >= 1e8) return sg + r(a / 1e8) + '억';
  if (a >= 1e4) return sg + r(a / 1e4) + '만';
  return sg + a.toLocaleString('ko-KR') + '원';
}
const wonInput = (n) => (n ? n.toLocaleString('ko-KR') : '');
function validate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const years = Array.isArray(raw.years) ? [...new Set(raw.years.filter((y) => Number.isInteger(y) && y >= 1900 && y <= 2200))].sort((a, b) => a - b) : [];
  const plans = {};
  const src = raw.plans && typeof raw.plans === 'object' ? raw.plans : {};
  for (const [y, p] of Object.entries(src)) {
    if (!/^\d{4}$/.test(y) || !p || typeof p !== 'object') continue;
    const out = { goal: typeof p.goal === 'string' ? p.goal.slice(0, 2000) : '', months: {}, memos: {} };
    for (const m of MONTHS) {
      const list = Array.isArray(p.months?.[m]) ? p.months[m] : [];
      const items = list.filter((it) => it && typeof it.text === 'string').slice(0, 200)
        .map((it) => ({ id: typeof it.id === 'string' ? it.id : uid(), text: it.text.slice(0, 200), done: !!it.done, ...(typeof it.g === 'string' ? { g: it.g } : {}), ...(okWon(it.cost) ? { cost: it.cost } : {}) }));
      if (items.length) out.months[m] = items;
      const memo = p.memos?.[m];
      if (typeof memo === 'string' && memo) out.memos[m] = memo.slice(0, 2000);
    }
    plans[y] = out;
  }
  if (!years.length) return null;
  const todos = (Array.isArray(raw.todos) ? raw.todos : []).filter((t) => t && typeof t.text === 'string' && t.text.trim()).slice(0, 500)
    .map((t) => {
      const D = /^\d{4}-\d{2}-\d{2}$/, f = D.test(t.from) ? t.from : '', e = D.test(t.to) ? t.to : '';
      return { id: typeof t.id === 'string' ? t.id : uid(), text: t.text.slice(0, 300), done: !!t.done, ...(f ? { from: f } : {}), ...(e ? { to: f && e < f ? f : e } : {}) };
    });
  const mandals = (Array.isArray(raw.mandals) ? raw.mandals : []).slice(0, 20).map((md) => ({
    id: typeof md?.id === 'string' ? md.id : uid(),
    cells: Array.from({ length: 9 }, (_, b) => Array.from({ length: 9 }, (_, c) => { const v = md?.cells?.[b]?.[c]; return typeof v === 'string' ? v.slice(0, 100) : ''; })),
  }));
  const DRE = /^\d{4}-\d{2}-\d{2}$/;
  const blocks = (Array.isArray(raw.blocks) ? raw.blocks : []).filter((b) => b && typeof b.text === 'string' && DRE.test(b.from) && DRE.test(b.to)).slice(0, 500)
    .map((b) => ({ id: typeof b.id === 'string' ? b.id : uid(), text: b.text.slice(0, 60), from: b.from <= b.to ? b.from : b.to, to: b.from <= b.to ? b.to : b.from, color: BLOCK_COLORS.includes(b.color) ? b.color : BLOCK_COLORS[0], ...(okWon(b.cost) ? { cost: b.cost } : {}), ...(typeof b.memo === 'string' && b.memo.trim() ? { memo: b.memo.slice(0, 2000) } : {}) }));
  // 돈 계획: 지금 모아둔 돈 + 모으는 방법들
  const MRE = /^\d{4}-\d{2}$/, rm = raw.money && typeof raw.money === 'object' ? raw.money : {};
  const money = {
    start: okWon(rm.start) ? rm.start : 0,
    useLedger: rm.useLedger === true,
    sources: (Array.isArray(rm.sources) ? rm.sources : []).filter((x) => x && typeof x.name === 'string' && okWon(x.amount) && MRE.test(x.from)).slice(0, 100)
      .map((x) => ({ id: typeof x.id === 'string' ? x.id : uid(), name: x.name.slice(0, 60), kind: x.kind === 'once' ? 'once' : 'monthly', amount: x.amount, from: x.from, to: x.kind !== 'once' && MRE.test(x.to) && x.to >= x.from ? x.to : '' })),
  };
    // 시험
  const DK = /^\d{4}-\d{2}-\d{2}$/, dOk = (v) => (typeof v === 'string' && DK.test(v) ? v : '');
  const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const exams = (Array.isArray(raw.exams) ? raw.exams : []).filter((x) => x && typeof x.name === 'string' && x.name.trim()).slice(0, 100).map((x) => ({
    id: typeof x.id === 'string' ? x.id : uid(), name: x.name.slice(0, 80), done: !!x.done,
    studyFrom: dOk(x.studyFrom), studyTo: dOk(x.studyTo), studyAvg: str(x.studyAvg, 40), validFor: str(x.validFor, 30), passDate: dOk(x.passDate), late: x.late === true, needBy: /^\d{4}-\d{2}$/.test(x.needBy || '') ? x.needBy : '',
    fee: okWon(x.fee) ? x.fee : 0, academy: okWon(x.academy) ? x.academy : 0, etcCost: okWon(x.etcCost) ? x.etcCost : 0, academyNote: str(x.academyNote, 120),
    sessions: (Array.isArray(x.sessions) ? x.sessions : []).filter((v) => v && typeof v === 'object').slice(0, 30).map((v) => ({
      id: typeof v.id === 'string' ? v.id : uid(), label: str(v.label, 30), date: dOk(v.date), dateTo: dOk(v.dateTo), regFrom: dOk(v.regFrom), regTo: dOk(v.regTo), result: dOk(v.result), pick: !!v.pick })),
    extras: (Array.isArray(x.extras) ? x.extras : []).filter((v) => v && (typeof v.label === 'string' || typeof v.value === 'string')).slice(0, 30).map((v) => ({ label: str(v.label, 40), value: str(v.value, 300) })),
    memo: str(x.memo, 3000), cat: str(x.cat, 30).trim(),
  }));
    const penColors = {};
  if (raw.penColors && typeof raw.penColors === 'object') for (const [k, v] of Object.entries(raw.penColors)) if (typeof k === 'string' && k.length <= 200 && PENS.includes(v)) penColors[k] = v;
    const examCats = (Array.isArray(raw.examCats) ? raw.examCats : []).filter((c) => typeof c === 'string' && c.trim()).map((c) => c.trim().slice(0, 30)).filter((c, i, a) => a.indexOf(c) === i).slice(0, 30);
  const examYears = (Array.isArray(raw.examYears) ? raw.examYears : []).filter((y) => Number.isInteger(y) && y >= 2000 && y <= 2099).filter((y, i, a) => a.indexOf(y) === i).sort((a, b) => a - b).slice(0, 30);
  const MK = /^\d{4}-\d{2}$/;
  const examPlan = (Array.isArray(raw.examPlan) ? raw.examPlan : []).filter((p) => p && typeof p.text === 'string' && p.text.trim() && MK.test(p.from)).slice(0, 200)
    .map((p) => ({ id: typeof p.id === 'string' ? p.id : uid(), text: p.text.trim().slice(0, 60), from: p.from, to: MK.test(p.to) && p.to >= p.from ? p.to : p.from, color: EX_COLORS.includes(p.color) ? p.color : EX_COLORS[0] }));
  // 언어 공부 계획 (시험 없이 공부만) — 처음 한 번은 기본 계획으로 채움
  const langs = (Array.isArray(raw.langs) ? raw.langs : LANG_SEED()).filter((l) => l && typeof l.name === 'string' && l.name.trim()).slice(0, 30).map((l) => ({
    id: typeof l.id === 'string' ? l.id : uid(), name: l.name.trim().slice(0, 30), level: str(l.level, 60), goal: str(l.goal, 80), daily: str(l.daily, 40), how: str(l.how, 600), test: str(l.test, 120),
    steps: (Array.isArray(l.steps) ? l.steps : []).filter((v) => v && typeof v.text === 'string' && v.text.trim()).slice(0, 40).map((v) => ({ id: typeof v.id === 'string' ? v.id : uid(), when: str(v.when, 30), text: v.text.trim().slice(0, 200), done: !!v.done })) }));
  const out = { kind: 'myyear', version: 1, years, plans, todos, mandals, blocks, money, exams, penColors, examCats, examYears, examPlan, examManual: raw.examManual === true, langs };
  if (raw.__inner) return out;
  // 버전들 (보고 있는 버전은 위 years/plans/blocks, 나머지는 snap에 보관)
  const vers = [];
  for (const v of (Array.isArray(raw.vers) ? raw.vers : []).slice(0, 12)) {
    if (!v || typeof v.id !== 'string' || vers.some((x) => x.id === v.id)) continue;
    const name = (typeof v.name === 'string' && v.name.trim() ? v.name.trim() : '버전').slice(0, 30);
    if (v.id === raw.cur) { vers.push({ id: v.id, name, snap: null }); continue; }
    const d = v.snap && validate({ __inner: true, years: v.snap.years, plans: v.snap.plans, blocks: v.snap.blocks });
    if (d) vers.push({ id: v.id, name, snap: { years: d.years, plans: d.plans, blocks: d.blocks } });
  }
  if (vers.some((v) => !v.snap)) { out.vers = vers; out.cur = raw.cur; }
  return out;
}
let data = blank();
const plan = (y) => (data.plans[y] ||= { goal: '', months: {}, memos: {} });
const items = (y, m) => (plan(y).months[m] ||= []);
const yearCount = (y) => {
  const p = data.plans[y]; let total = 0, done = 0;
  if (p) for (const m of MONTHS) for (const it of p.months[m] || []) { total++; if (it.done) done++; }
  return { total, done };
};
function tidy() {
  ensurePens(true);
  for (const p of Object.values(data.plans)) for (const m of MONTHS) {
    if (p.months[m] && !p.months[m].length) delete p.months[m];
    if (p.memos[m] === '') delete p.memos[m];
  }
}

/* ---------------- 화면: 연도별 한눈에 (가로 = 1~12월, 세로 = 연도) ----------------
   같은 이름 계획이 이어지는 달이면 형광펜처럼 한 줄로 쭉 이어서 그림 */
const PENS = ['#FFE14D', '#7DEBB9', '#FFA8CB', '#9DD3FF', '#FFC27A', '#C9B6FF', '#B8EE6A', '#7FE3E8', '#FF9E9E', '#B5C7FF', '#E2C391'];
// 이름마다 색 하나 (처음 나온 순서대로 돌려 씀 → 가까운 계획끼리 색이 덜 겹침, 같은 이름은 어느 해든 같은 색)
let penMap = new Map();
const penOf = (t) => data.penColors?.[t] || penMap.get(t) || PENS[0];
/* 형광펜 색: 이름마다 하나씩 저장(data.penColors). 새 이름은 아직 안 쓰인 색 중에서 랜덤으로,
   다 쓰였으면 가장 적게 쓰인 색 중에서 랜덤으로. 예전 기록(색이 없던 것)은 나온 순서대로 고정 배정 */
function pickColor(palette, usedList, random = true) {
  const cnt = new Map(palette.map((c) => [c, 0]));
  for (const c of usedList) if (cnt.has(c)) cnt.set(c, cnt.get(c) + 1);
  const min = Math.min(...cnt.values());
  const cand = palette.filter((c) => cnt.get(c) === min);
  return random ? cand[Math.floor(Math.random() * cand.length)] : cand[0];
}
function planNames() {
  const out = [];
  for (const y of data.years) for (const m of MONTHS) for (const it of data.plans[y]?.months[m] || []) { const k = it.text.trim(); if (k && !out.includes(k)) out.push(k); }
  return out;
}
function ensurePens(random) {
  const pc = data.penColors || (data.penColors = {});
  const names = planNames(), live = new Set(names);
  for (const k of Object.keys(pc)) if (!live.has(k)) delete pc[k];   // 없어진 이름 정리
  for (const n of names) if (!pc[n]) pc[n] = pickColor(PENS, Object.values(pc), random);
}
function monthRuns(y) {
  const p = data.plans[y]; if (!p) return [];
  const byName = new Map();          // 이름 → 달별 [항목들]
  for (const m of MONTHS) for (const it of p.months[m] || []) {
    const k = it.text.trim(); if (!k) continue;
    if (!byName.has(k)) byName.set(k, {});
    (byName.get(k)[m] ||= []).push(it);
  }
  const runs = [];
  for (const [text, ms] of byName) {
    let m1 = null;
    for (let m = 1; m <= 13; m++) {
      if (ms[m] && m1 === null) m1 = m;
      if (!ms[m] && m1 !== null) {
        const its = []; for (let k = m1; k < m; k++) its.push(...ms[k]);
        runs.push({ kind: 'plan', text, m1, m2: m - 1, s: m1 - 1, e: m - 1, done: its.every((it) => it.done), cost: Math.max(0, ...its.map((it) => it.cost || 0)) });
        m1 = null;
      }
    }
  }
  return runs;
}
function yearBlocks(y) {
  const s = dkey(y, 1, 1), e = dkey(y, 12, 31);
  return (data.blocks || []).filter((b) => b.from <= e && b.to >= s).map((b) => {
    const a = b.from < s ? dparse(s) : dparse(b.from), z = b.to > e ? dparse(e) : dparse(b.to);
    const pos = (d, end) => d.getMonth() + (d.getDate() - (end ? 0 : 1)) / dim(y, d.getMonth() + 1);
    return { kind: 'block', b, s: pos(a, false), e: pos(z, true), cutL: b.from < s, cutR: b.to > e };
  });
}
let ovScrolled = false;
// 대충의 글자 폭(px, 12px 굵은 글씨 기준): 한글·전각은 넓게, 영문·숫자·공백은 좁게
const textPx = (t) => [...t].reduce((w, ch) => w + (/[\u1100-\uFFDC]/.test(ch) ? 12.5 : /\s/.test(ch) ? 3.5 : 7.2), 0);
let ovW = 0;
window.addEventListener('resize', () => { const w = $('overview').clientWidth; if (w && Math.abs(w - ovW) > 30) { ovW = w; renderOverview(); } });
function ganttHtml() {
  const ys = data.years;
  const today = new Date();
  // 한 달 칸의 실제 너비(px) — 글자 폭과 비교해서 막대 바깥에 이름을 쓸지 정함
  const narrow = window.innerWidth <= 640 || document.documentElement.classList.contains('m');
  const yw = narrow ? 50 : 76;
  const full = $('overview').clientWidth || Math.min(1180, window.innerWidth) - 120;
  const mpx = narrow ? Math.max(62, (full - yw) / 12) : Math.max(40, (full - yw) / 12);
  let html = '<div class="g-head" aria-hidden="true"><div class="g-corner"></div><div class="g-months">' +
    MONTHS.map((m) => `<span class="${m === THIS_MONTH ? 'now' : ''}">${m}<small>월</small></span>`).join('') + '</div></div>';
  for (const y of ys) {
    const c = yearCount(y);
    // 계획(달 단위)·기간 블록을 시작 순서대로 줄(lane)에 배치 — 겹치면 아래 줄로
    // 짧은 기간 블록은 이름을 막대 바깥(오른쪽, 끝이면 왼쪽)에 써서 글자가 안 잘리게 — 그 자리까지 비워 두고 줄 배치
    const segs = [...yearBlocks(y), ...monthRuns(y)];
    for (const g of segs) {
      g.vs = g.s; g.ve = g.e;
      if (g.kind !== 'block' || narrow) continue;   // 휴대폰은 그냥 막대 안에서 말줄임
      const tw = textPx(g.b.text), bar = (g.e - g.s) * mpx;
      if (tw + 12 <= bar) continue;
      const need = (tw + 8) / mpx;
      if (g.e + need <= 12) { g.out = 'r'; g.ve = g.e + need; } else { g.out = 'l'; g.vs = Math.max(0, g.s - need); }
    }
    segs.sort((a, b) => a.vs - b.vs || (b.ve - b.vs) - (a.ve - a.vs) || (a.kind === 'block' ? -1 : 1));
    const laneEnd = [];
    for (const g of segs) {
      let l = laneEnd.findIndex((end) => end <= g.vs + 1e-6);
      if (l < 0) { l = laneEnd.length; laneEnd.push(0); }
      laneEnd[l] = g.ve; g.lane = l;
    }
    const pct = (v) => (v / 12) * 100;
    // 각 줄(lane)을 격자 한 줄로: 글자가 길면 줄바꿈되고 그 줄 높이가 늘어남 (안 잘림)
    const place = (g) => {
      const a = Math.floor(g.s + 1e-6), z = Math.max(a + 1, Math.ceil(g.e - 1e-6)), n = z - a;
      const ml = ((g.s - a) / n) * 100, w = ((g.e - g.s) / n) * 100;
      return `grid-column:${a + 1} / ${z + 1};grid-row:${g.lane + 1};margin-left:${ml}%;width:${w}%`;
    };
    const bars = segs.map((g) => {
      const st = place(g);
      if (g.kind === 'block') {
        const b = g.b;
        return `<button type="button" class="g-bar g-block${g.cutL ? ' cut-l' : ''}${g.cutR ? ' cut-r' : ''}${g.out ? ' out-' + g.out : ''}" data-ov-bid="${esc(b.id)}" style="${st};--c:${b.color}" title="${esc(b.text)} · ${rangeLabel(b)}${b.memo ? '\n' + esc(b.memo) : ''}" aria-label="기간 블록 ${esc(b.text)} ${rangeLabel(b)}${b.memo ? ', 메모 있음' : ''}${b.cost ? ' ' + won(b.cost) : ''}, 편집"><span>${esc(b.text)}</span></button>`;
      }
      const span = g.m1 === g.m2 ? `${g.m1}월` : `${g.m1}~${g.m2}월`;
      return `<button type="button" class="g-bar g-pen${g.done ? ' done' : ''}" data-y="${y}" data-m1="${g.m1}" data-m2="${g.m2}" data-t="${esc(g.text)}" style="${st};--c:${penOf(g.text)}" title="${esc(g.text)} · ${span}" aria-label="${esc(g.text)} ${y}년 ${span}${g.cost ? ' ' + won(g.cost) : ''}${g.done ? ' 완료' : ''}, 편집"><span>${esc(g.text)}</span></button>`;
    }).join('');
    const memos = data.plans[y]?.memos || {};
    const hasMemo = MONTHS.some((m) => memos[m]);
    const cells = MONTHS.map((m) => {
      const n = (data.plans[y]?.months[m] || []).length;
      const now = y === THIS_YEAR && m === THIS_MONTH;
      return `<button type="button" class="cell${now ? ' now' : ''}" style="grid-column:${m}" data-y="${y}" data-m="${m}" aria-label="${y}년 ${m}월 계획 ${n}개, 편집">${memos[m] ? `<span class="g-memo" title="${esc(memos[m])}">✎ ${esc(memos[m].split('\n')[0])}</span>` : ''}</button>`;
    }).join('');
    const todayLine = y === today.getFullYear() ? `<i class="g-today" style="left:${pct(today.getMonth() + (today.getDate() - 0.5) / dim(y, today.getMonth() + 1))}%" title="오늘"></i>` : '';
    html += `<div class="g-row${y === THIS_YEAR ? ' now' : ''}${segs.length ? '' : ' empty'}" style="--lanes:${laneEnd.length};--memo:${hasMemo ? 1 : 0}">
      <div class="g-year"><button type="button" class="year-link" data-year="${y}" aria-label="${y}년 상세 보기">${y}${c.total ? `<span class="cnt">${c.done}/${c.total}</span>` : ''}</button></div>
      <div class="g-track" style="grid-template-rows:${laneEnd.length ? `repeat(${laneEnd.length}, auto) ` : ''}minmax(${hasMemo ? 22 : 8}px, 1fr)">${cells}${bars}${todayLine}</div>
    </div>`;
  }
  return html;
}
/* ---------------- 버전: 연간 계획(월 계획·메모·기간 블록·연도)을 통째로 복제해서 탭처럼 바꿔 보기 ---------------- */
const VER_KEYS = ['years', 'plans', 'blocks'];
function ensureVers() {
  if (!Array.isArray(data.vers) || !data.vers.length || !data.vers.some((v) => v.id === data.cur && !v.snap)) {
    data.vers = [{ id: uid(), name: '버전 1', snap: null }]; data.cur = data.vers[0].id;
  }
}
const curVer = () => data.vers.find((v) => v.id === data.cur);
function takeSnap() { return JSON.parse(JSON.stringify({ years: data.years, plans: data.plans, blocks: data.blocks })); }
function withVer(v, fn) {
  // 다른 버전 내용을 잠깐 data 자리에 넣고 그림 → 원래대로
  if (!v.snap) return fn();
  const keep = {}; for (const k of VER_KEYS) { keep[k] = data[k]; data[k] = v.snap[k]; }
  try { return fn(); } finally { for (const k of VER_KEYS) data[k] = keep[k]; }
}
function switchVer(id) {
  ensureVers();
  if (id === data.cur) return;
  const to = data.vers.find((v) => v.id === id); if (!to?.snap) return;
  curVer().snap = takeSnap();
  for (const k of VER_KEYS) data[k] = to.snap[k];
  to.snap = null; data.cur = id;
  if (!data.years.includes(curYear)) curYear = data.years.includes(THIS_YEAR) ? THIS_YEAR : data.years[0];
  commit(); renderAll();
}
function dupVer() {
  ensureVers();
  if (data.vers.length >= 12) return toast('버전은 12개까지 만들 수 있어요');
  const src = curVer(), i = data.vers.indexOf(src);
  const base = src.name.replace(/\s*복사본( \d+)?$/, '');
  let name = base + ' 복사본', n = 2;
  while (data.vers.some((v) => v.name === name)) name = `${base} 복사본 ${n++}`;
  const v = { id: uid(), name, snap: null };
  src.snap = takeSnap();
  // 새 버전은 지금 내용 그대로 → 바로 그 버전으로 넘어감 (원본은 그대로 보관)
  for (const k of VER_KEYS) data[k] = JSON.parse(JSON.stringify(src.snap[k]));
  data.vers.splice(i + 1, 0, v); data.cur = v.id;
  commit(); renderAll();
  toast(`"${src.name}"을(를) 복제해서 "${name}"을(를) 열었어요`);
}
function delVer(id) {
  ensureVers();
  if (data.vers.length <= 1) return;
  const i = data.vers.findIndex((v) => v.id === id); if (i < 0) return;
  const v = data.vers[i];
  if (id === data.cur) switchVer((data.vers[i + 1] || data.vers[i - 1]).id);
  const gone = data.vers.splice(i, 1)[0];
  commit(); renderAll();
  toast(`"${v.name}" 버전을 지웠어요`, '되돌리기', () => { data.vers.splice(Math.min(i, data.vers.length), 0, gone); commit(); renderAll(); });
}
function renameVer(id, name) {
  const v = data.vers.find((x) => x.id === id); name = name.trim().slice(0, 30);
  if (v && name && name !== v.name) { v.name = name; commit(); }
  renderAll();
}
let verAll = false;
try { verAll = localStorage.getItem('myyear-ver-all') === '1'; } catch {}
function renderVerBar() {
  const many = data.vers.length > 1;
  $('ver-bar').innerHTML = '<div class="ver-tabs" role="tablist" aria-label="버전">' + data.vers.map((v) => {
    const on = v.id === data.cur;
    return `<div class="ver-tab${on ? ' on' : ''}" data-ver="${esc(v.id)}"><button type="button" class="ver-name" role="tab" aria-selected="${on}" data-ver-go="${esc(v.id)}" title="${on ? '이름 바꾸려면 두 번 누르세요' : esc(v.name) + ' 열기'}">${esc(v.name)}</button>${on ? `<button type="button" class="ver-x" data-ver-ren="${esc(v.id)}" aria-label="${esc(v.name)} 이름 바꾸기" title="이름 바꾸기">✎</button>` : ''}${many ? `<button type="button" class="ver-x" data-ver-del="${esc(v.id)}" aria-label="${esc(v.name)} 버전 지우기" title="버전 지우기">×</button>` : ''}</div>`;
  }).join('') + '<button type="button" class="ver-plus" data-ver-dup aria-label="지금 버전 복제" title="지금 버전 그대로 복제">＋</button></div>' +
  (many ? `<button type="button" class="btn small ver-all" data-ver-all aria-pressed="${verAll}">${verAll ? '하나만 보기' : '모두 펼쳐 보기'}</button>` : '');
  $('ver-dup').textContent = `⧉ "${curVer().name}" 그대로 복제`;
}
function renderOverview() {
  ensureVers();
  // 이름별 색은 모든 버전을 통틀어 정함 (펼쳐 볼 때 같은 계획은 같은 색)
  penMap = new Map();
  ensurePens(false);
  const all = false;
  const list = all ? data.vers : [curVer()];
  const ov = $('overview');
  ov.innerHTML = list.map((v) => {
    const on = v.id === data.cur;
    const head = all ? `<div class="g-ver-head"><b>${esc(v.name)}</b>${on ? '<span class="g-ver-now">편집 중</span>' : `<button type="button" class="btn small" data-ver-go="${esc(v.id)}">이 버전 편집</button>`}</div>` : '';
    return `<section class="g-ver${on ? ' cur' : ''}" data-ver="${esc(v.id)}" aria-label="${esc(v.name)}">${head}${withVer(v, ganttHtml)}</section>`;
  }).join('');
  ov.classList.toggle('all', all);
  ovW = ov.clientWidth;
  // 휴대폰처럼 좁으면 처음 한 번 이번 달이 보이게 옆으로 넘겨 둠
  if (!ovScrolled && ov.parentElement.scrollWidth > ov.parentElement.clientWidth + 4 && ov.offsetParent) {
    ovScrolled = true;
    const cell = ov.querySelector(`.g-ver.cur .g-row .cell[data-m="${Math.max(1, THIS_MONTH - 1)}"]`);
    if (cell) ov.parentElement.scrollLeft = cell.offsetLeft - ov.querySelector('.g-year').offsetWidth;
  }
}

/* ---------------- 화면: 연도 상세 ---------------- */
let curYear = data.years.includes(THIS_YEAR) ? THIS_YEAR : data.years[0];
function itemHtml(it, y, m) {
  return `<li class="item${it.done ? ' done' : ''}" data-id="${esc(it.id)}" data-y="${y}" data-m="${m}">
    <input type="checkbox" ${it.done ? 'checked' : ''} aria-label="${esc(it.text)} 완료">
    <button type="button" class="pen-dot" style="background:${penOf(it.text.trim())}" aria-label="${esc(it.text)} 색 바꾸기" title="색 바꾸기"></button>
    <input type="text" class="txt" value="${esc(it.text)}" maxlength="200" aria-label="계획 내용">
    <input type="text" class="cost" inputmode="numeric" value="${wonInput(it.cost)}" placeholder="₩ 금액" aria-label="${esc(it.text)} 필요한 금액(원)">
    <button type="button" class="del" aria-label="${esc(it.text)} 삭제">×</button></li>`;
}
function renderYear() {
  const y = curYear, p = data.plans[y];
  $('year-num').textContent = y;
  const i = data.years.indexOf(y);
  $('year-prev').disabled = i <= 0;
  $('year-next').disabled = i >= data.years.length - 1;
  $('year-remove').disabled = data.years.length <= 1;
  if (document.activeElement !== $('year-goal-text')) $('year-goal-text').value = p?.goal || '';
  const c = yearCount(y);
  $('year-progress').innerHTML = c.total
    ? `<span>완료 ${c.done} / ${c.total}</span><span class="bar" aria-hidden="true"><i style="width:${Math.round(c.done / c.total * 100)}%"></i></span><span>${Math.round(c.done / c.total * 100)}%</span>`
    : '<span>각 달에 계획을 추가해 보세요.</span>';
  $('months').innerHTML = MONTHS.map((m) => {
    const list = p?.months[m] || [];
    const done = list.filter((it) => it.done).length;
    const now = y === THIS_YEAR && m === THIS_MONTH;
    return `<section class="month${now ? ' now' : ''}" aria-label="${m}월">
      <div class="month-head"><b>${m}</b><span>월</span>${list.length ? `<small>${done}/${list.length}</small>` : ''}</div>
      ${timelineHtml(y, m)}
      <ul class="items">${doneLast(list).map((it) => itemHtml(it, y, m)).join('')}</ul>
      <form class="item-add" data-y="${y}" data-m="${m}"><input type="text" maxlength="200" placeholder="계획 추가" aria-label="${m}월 계획 추가"><input type="text" class="cost-in" inputmode="numeric" placeholder="₩ 금액" aria-label="${m}월 계획 금액(선택)"><button class="btn" type="submit">추가</button></form>
      <textarea data-memo-y="${y}" data-memo-m="${m}" rows="2" placeholder="메모" aria-label="${m}월 메모">${esc(p?.memos[m] || '')}</textarea>
    </section>`;
  }).join('');
}

/* ---------------- 칸 편집 팝업 ---------------- */
let modal = null;
function openCell(y, m) {
  modal = { y, m, back: document.activeElement };
  $('cell-title').textContent = `${y}년 ${m}월`;
  renderCell();
  $('cell-memo').value = data.plans[y]?.memos[m] || '';
  $('cell-modal').hidden = false;
  setTimeout(() => $('cell-input').focus(), 30);
}
function renderCell() {
  if (!modal) return;
  const { y, m } = modal;
  $('cell-items').innerHTML = doneLast(data.plans[y]?.months[m] || []).map((it) => itemHtml(it, y, m)).join('');
  $('cell-blocks').innerHTML = timelineHtml(y, m);
}
function closeCell() {
  if (!modal) return;
  const back = modal.back; modal = null;
  $('cell-modal').hidden = true;
  renderAll();
  const again = back && back.dataset && document.querySelector(`.cell[data-y="${back.dataset.y}"][data-m="${back.dataset.m}"]`);
  (again || back)?.focus?.();
}

/* ---------------- 공통 편집 동작 ---------------- */
function findItem(li) {
  const list = data.plans[li.dataset.y]?.months[li.dataset.m] || [];
  return { list, idx: list.findIndex((it) => it.id === li.dataset.id) };
}
function bindItems(root, rerender) {
  root.addEventListener('change', (e) => {
    const li = e.target.closest('.item');
    if (!li) return;
    const { list, idx } = findItem(li);
    if (idx < 0) return;
    if (e.target.classList.contains('cost')) { setCost(list[idx], Number(li.dataset.y), parseWon(e.target.value)); commit(); rerender(); return; }
    if (e.target.type === 'checkbox') { list[idx].done = e.target.checked; li.classList.toggle('done', e.target.checked); commit(); rerender(); }
    else if (e.target.classList.contains('txt')) {
      const v = e.target.value.trim();
      if (!v) { list.splice(idx, 1); commit(); rerender(); }
      else { list[idx].text = v; commit(); }
    }
  });
  root.addEventListener('input', (e) => {
    if (!e.target.classList.contains('txt')) return;
    const li = e.target.closest('.item'); const { list, idx } = findItem(li);
    if (idx >= 0 && e.target.value.trim()) {
      const old = list[idx].text.trim(), nv = e.target.value.trim(), pc = data.penColors || {};
      if (pc[old] && !pc[nv]) pc[nv] = pc[old];
      list[idx].text = nv; commit();
    }
  });
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.target.classList.contains('txt') || e.target.classList.contains('cost'))) { e.preventDefault(); e.target.blur(); }
  });
  root.addEventListener('click', (e) => {
    // 색 바꾸기: 점을 누르면 그 줄 아래에 색 고르기가 열림
    const dot = e.target.closest('.pen-dot');
    if (dot) {
      const li = dot.closest('.item'), open = li.nextElementSibling?.classList.contains('pen-pick');
      root.querySelectorAll('.pen-pick').forEach((x) => x.remove());
      if (open) return;
      const { list, idx } = findItem(li); if (idx < 0) return;
      const name = list[idx].text.trim(), cur = penOf(name);
      const row = document.createElement('li'); row.className = 'pen-pick';
      row.innerHTML = `<span>“${esc(name)}” 색</span>` + PENS.map((c) => `<button type="button" class="swatch${c === cur ? ' on' : ''}" data-pen="${c}" style="background:${c}" aria-label="색 ${c}" aria-pressed="${c === cur}"></button>`).join('');
      row.dataset.name = name; li.after(row);
      return;
    }
    const sw = e.target.closest('.pen-pick [data-pen]');
    if (sw) { const name = sw.closest('.pen-pick').dataset.name; (data.penColors ||= {})[name] = sw.dataset.pen; commit(); rerender(); renderOverview(); toast(`"${name}" 색을 바꿨어요`); return; }
    const del = e.target.closest('.del');
    if (!del) return;
    const li = del.closest('.item'); const { list, idx } = findItem(li);
    if (idx < 0) return;
    const it = list[idx], y = Number(li.dataset.y), m = Number(li.dataset.m);
    const others = siblingsOf(it);
    if (others.length > 1) return askDelete(it, y, m, others, rerender);
    removeItems([{ y, m, id: it.id }]); rerender();
  });
}
/* 같이 넣은 계획 찾기: 여러 달에 한 번에 넣은 것(묶음)은 묶음으로, 예전에 넣은 것은 같은 이름으로 */
function allItems() {
  const out = [];
  for (const y of data.years) for (const m of MONTHS) for (const it of data.plans[y]?.months[m] || []) out.push({ y, m, it });
  return out;
}
function siblingsOf(it) {
  const all = allItems();
  return it.g ? all.filter((x) => x.it.g === it.g) : all.filter((x) => x.it.text === it.text);
}
/* 금액은 '한 계획'에 한 번: 여러 달에 같이 넣은 묶음, 아니면 같은 해의 같은 이름 계획끼리 공유 (돈 계획에서 한 번만 셈) */
const costKey = (it, y) => (it.g ? 'g:' + it.g : `t:${y}:${it.text.trim()}`);
function setCost(it, y, cost) {
  const k = costKey(it, y);
  for (const x of allItems()) if (costKey(x.it, x.y) === k) { if (cost) x.it.cost = cost; else delete x.it.cost; }
}
function groupCost(it, y) {
  const k = costKey(it, y); let c = 0;
  for (const x of allItems()) if (costKey(x.it, x.y) === k && x.it.cost > c) c = x.it.cost;
  return c;
}
// "2026년 1~4월, 6월 · 2027년 3월" 처럼 칸 목록을 짧게
function cellsText(cells) {
  const by = {};
  for (const c of cells) (by[c.y] ||= new Set()).add(c.m);
  return Object.keys(by).sort().map((y) => {
    const ms = [...by[y]].sort((a, b) => a - b), runs = [];
    for (const m of ms) { const r = runs[runs.length - 1]; if (r && m === r[1] + 1) r[1] = m; else runs.push([m, m]); }
    return `${y}년 ` + runs.map(([a, b]) => (a === b ? `${a}월` : `${a}~${b}월`)).join(', ');
  }).join(' · ');
}
let lastRemoved = null;
function removeItems(targets, label) {
  const removed = [];
  for (const t of targets) {
    const list = data.plans[t.y]?.months[t.m]; if (!list) continue;
    const idx = list.findIndex((x) => x.id === t.id); if (idx < 0) continue;
    removed.push({ y: t.y, m: t.m, idx, item: list.splice(idx, 1)[0] });
  }
  if (!removed.length) return;
  lastRemoved = removed;
  commit(); renderOverview(); if (!$('view-year').hidden) renderYear(); renderCell();
  toast(label || `"${removed[0].item.text}" 삭제됨`, '되돌리기', undoRemove);
}
function undoRemove() {
  if (!lastRemoved) return;
  const r = lastRemoved; lastRemoved = null;
  for (const x of [...r].reverse()) items(x.y, x.m).splice(Math.min(x.idx, items(x.y, x.m).length), 0, x.item);
  commit(); renderAll(); renderCell(); toast('되돌렸어요');
}
let pendingDel = null;
function askDelete(it, y, m, others, rerender) {
  pendingDel = { it, y, m, others, rerender, back: document.activeElement };
  $('del-text').textContent = `"${it.text}"`;
  $('del-range').textContent = cellsText(others.map((x) => ({ y: x.y, m: x.m })));
  $('del-all').textContent = `${others.length}칸 모두 지우기`;
  $('del-one').textContent = `${y}년 ${m}월만 지우기`;
  $('del-modal').hidden = false;
  setTimeout(() => $('del-all').focus(), 30);
}
function closeDel() { const b = pendingDel?.back; pendingDel = null; $('del-modal').hidden = true; if (b && document.body.contains(b)) b.focus?.(); }
$('del-one').addEventListener('click', () => { const p = pendingDel; if (!p) return; closeDel(); removeItems([{ y: p.y, m: p.m, id: p.it.id }]); });
$('del-all').addEventListener('click', () => { const p = pendingDel; if (!p) return; closeDel(); removeItems(p.others.map((x) => ({ y: x.y, m: x.m, id: x.it.id })), `"${p.it.text}" ${p.others.length}칸 삭제됨`); });
$('del-cancel').addEventListener('click', closeDel);
$('del-modal').addEventListener('click', (e) => { if (e.target === $('del-modal')) closeDel(); });
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && lastRemoved && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) { e.preventDefault(); undoRemove(); }
  if (e.key === 'Escape' && pendingDel) { closeDel(); return; }
  if (e.key === 'Escape' && modal) closeCell();
  if (e.key === 'Escape' && multi) closeMulti();
});

/* ---------------- 기간 블록 (예: 12.1~12.17 기말고사, 12.18~12.31 여행) ---------------- */
const p2 = (n) => String(n).padStart(2, '0');
const dkey = (y, m, d) => `${y}-${p2(m)}-${p2(d)}`;
const dim = (y, m) => new Date(y, m, 0).getDate();               // m: 1~12
const dparse = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const dshort = (k) => { const d = dparse(k); return `${d.getMonth() + 1}.${d.getDate()}`; };
const daysBetween = (a, b) => Math.round((dparse(b) - dparse(a)) / 86400000) + 1;
const blocksIn = (y, m) => {
  const s = dkey(y, m, 1), e = dkey(y, m, dim(y, m));
  return (data.blocks || []).filter((b) => b.from <= e && b.to >= s).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : 1));
};
// 겹치는 블록은 줄을 나눠서 그림
function lanesFor(y, m) {
  const last = dim(y, m), s = dkey(y, m, 1), e = dkey(y, m, last), lanes = [];
  for (const b of blocksIn(y, m)) {
    const d1 = b.from < s ? 1 : dparse(b.from).getDate(), d2 = b.to > e ? last : dparse(b.to).getDate();
    const seg = { b, d1, d2, cutL: b.from < s, cutR: b.to > e };
    let lane = lanes.find((l) => l[l.length - 1].d2 < d1);
    if (!lane) { lane = []; lanes.push(lane); }
    lane.push(seg);
  }
  return { lanes, last };
}
const rangeLabel = (b) => (b.from === b.to ? dshort(b.from) : `${dshort(b.from)} ~ ${dshort(b.to)}`);
function timelineHtml(y, m) {
  const { lanes, last } = lanesFor(y, m);
  const pct = (d) => ((d - 1) / last) * 100;
  const today = new Date(), isNow = today.getFullYear() === y && today.getMonth() + 1 === m;
  const bars = lanes.map((lane) => `<div class="tl-lane">${lane.map(({ b, d1, d2, cutL, cutR }) =>
    `<button type="button" class="tl-seg${cutL ? ' cut-l' : ''}${cutR ? ' cut-r' : ''}" data-bid="${esc(b.id)}" style="left:${pct(d1)}%;width:${((d2 - d1 + 1) / last) * 100}%;--c:${b.color}" title="${esc(b.text)} · ${rangeLabel(b)}" aria-label="${esc(b.text)} ${rangeLabel(b)}, 편집"><span>${esc(b.text)}</span></button>`).join('')}</div>`).join('');
  const ticks = [1, 10, 20, last].map((d) => `<span style="left:${pct(d)}%">${d}</span>`).join('');
  return `<div class="timeline" data-y="${y}" data-m="${m}">
    <div class="tl-head"><span class="memo-label">기간 블록</span><button type="button" class="tl-add" data-add-block data-y="${y}" data-m="${m}">＋ 기간 블록</button></div>
    ${lanes.length ? `<div class="tl-track">${bars}${isNow ? `<i class="tl-today" style="left:${((today.getDate() - 0.5) / last) * 100}%" title="오늘"></i>` : ''}</div><div class="tl-ticks" aria-hidden="true">${ticks}</div>
    <ul class="tl-list">${blocksIn(y, m).map((b) => `<li><button type="button" data-bid="${esc(b.id)}"><i style="background:${b.color}"></i><b>${esc(b.text)}</b><span>${rangeLabel(b)} · ${daysBetween(b.from, b.to)}일</span>${b.memo ? `<em class="tl-memo">✎ ${esc(b.memo)}</em>` : ''}</button></li>`).join('')}</ul>`
    : `<p class="tl-empty">날짜 구간으로 나눠 계획하려면 ＋ 기간 블록을 누르세요.</p>`}
  </div>`;
}
// 한눈에 보기 칸 안의 작은 막대
function blockMini(y, m) {
  const { lanes, last } = lanesFor(y, m);
  if (!lanes.length) return '';
  const bars = lanes.slice(0, 3).map((lane) => `<span class="mini-lane">${lane.map(({ b, d1, d2 }) => `<i style="left:${((d1 - 1) / last) * 100}%;width:${((d2 - d1 + 1) / last) * 100}%;background:${b.color}"></i>`).join('')}</span>`).join('');
  const labels = blocksIn(y, m).slice(0, 3).map((b) => {
    const s = dkey(y, m, 1), e = dkey(y, m, last);
    const d1 = b.from < s ? 1 : dparse(b.from).getDate(), d2 = b.to > e ? last : dparse(b.to).getDate();
    return `<span class="mini-label"><i style="background:${b.color}"></i>${d1 === 1 && d2 === last ? '' : `${d1}~${d2}일 `}${esc(b.text)}</span>`;
  }).join('');
  return `<span class="mini-tl">${bars}</span>${labels}`;
}

let blockEdit = null, blockColor = BLOCK_COLORS[0], lastBlock = null;
function openBlock(opts) {
  // opts: { id } 편집 · { y, m } 새로 (그 달 1일~말일) · { from, to } 새로
  const b = opts.id ? data.blocks.find((x) => x.id === opts.id) : null;
  blockEdit = { id: b ? b.id : null, back: document.activeElement };
  $('block-title').textContent = b ? '기간 블록 고치기' : '기간 블록 추가';
  $('block-text').value = b ? b.text : '';
  $('block-cost').value = b ? wonInput(b.cost) : '';
  $('block-memo').value = b?.memo || '';
  $('block-from').value = b ? b.from : opts.from || dkey(opts.y, opts.m, 1);
  $('block-to').value = b ? b.to : opts.to || dkey(opts.y, opts.m, dim(opts.y, opts.m));
  blockColor = b ? b.color : opts.color || BLOCK_COLORS[(data.blocks.length) % BLOCK_COLORS.length];
  $('block-delete').hidden = !b;
  $('block-error').textContent = '';
  blockPreview();
  $('block-modal').hidden = false;
  setTimeout(() => { $('block-text').focus(); $('block-text').select(); }, 30);
}
function blockPreview() {
  $('block-colors').innerHTML = BLOCK_COLORS.map((c) => `<button type="button" class="swatch" data-color="${c}" style="background:${c}" aria-label="색 ${c}" aria-pressed="${c === blockColor}"></button>`).join('');
  const f = $('block-from').value, t = $('block-to').value;
  $('block-len').textContent = f && t ? (t < f ? '끝 날짜가 시작보다 빨라요.' : `${dshort(f)} ~ ${dshort(t)} · ${daysBetween(f, t)}일`) : '';
}
function closeBlock() { const b = blockEdit?.back; blockEdit = null; $('block-modal').hidden = true; if (b && document.body.contains(b)) b.focus?.(); }
function saveBlock() {
  const text = $('block-text').value.trim(), from = $('block-from').value, to = $('block-to').value;
  if (!text) { $('block-error').textContent = '무엇을 하는지 적어 주세요.'; $('block-text').focus(); return null; }
  if (!from || !to) { $('block-error').textContent = '시작과 끝 날짜를 골라 주세요.'; return null; }
  if (to < from) { $('block-error').textContent = '끝 날짜가 시작보다 빨라요.'; $('block-to').focus(); return null; }
  if (daysBetween(from, to) > 366) { $('block-error').textContent = '한 블록은 1년(366일)까지예요.'; return null; }
  data.blocks ||= [];
  let b = blockEdit.id && data.blocks.find((x) => x.id === blockEdit.id);
  const cost = parseWon($('block-cost').value);
  const memo = $('block-memo').value.trim().slice(0, 2000);
  if (b) Object.assign(b, { text, from, to, color: blockColor });
  else { b = { id: uid(), text, from, to, color: blockColor }; data.blocks.push(b); }
  if (cost) b.cost = cost; else delete b.cost;
  if (memo) b.memo = memo; else delete b.memo;
  // 블록이 있는 연도가 표에 없으면 추가
  for (const yy of [dparse(from).getFullYear(), dparse(to).getFullYear()]) if (!data.years.includes(yy)) { data.years.push(yy); data.years.sort((a, c) => a - c); }
  commit(); renderAll(); renderCell();
  return b;
}
$('block-form').addEventListener('submit', (e) => { e.preventDefault(); if (saveBlock()) { closeBlock(); toast('기간 블록을 저장했어요'); } });
$('block-next').addEventListener('click', () => {
  const b = saveBlock(); if (!b) return;
  // 끝난 다음 날부터, 그 달 말일까지 (말일에 끝났으면 다음 달 말일까지)
  const n = dparse(b.to); n.setDate(n.getDate() + 1);
  const y = n.getFullYear(), m = n.getMonth() + 1;
  const nextColor = BLOCK_COLORS[(BLOCK_COLORS.indexOf(b.color) + 1) % BLOCK_COLORS.length];
  toast(`"${b.text}" 저장 · 다음 블록을 적어 주세요`);
  openBlock({ from: dkey(y, m, n.getDate()), to: dkey(y, m, dim(y, m)), color: nextColor });
});
$('block-delete').addEventListener('click', () => {
  const b = data.blocks.find((x) => x.id === blockEdit?.id); if (!b) return;
  const before = data.blocks.slice();
  data.blocks = data.blocks.filter((x) => x !== b);
  commit(); closeBlock(); renderAll(); renderCell();
  lastBlock = before;
  toast(`"${b.text}" 블록을 지웠어요`, '되돌리기', () => { if (!lastBlock) return; data.blocks = lastBlock; lastBlock = null; commit(); renderAll(); renderCell(); });
});
$('block-colors').addEventListener('click', (e) => { const s = e.target.closest('[data-color]'); if (!s) return; blockColor = s.dataset.color; blockPreview(); });
['block-from', 'block-to'].forEach((id) => $(id).addEventListener('input', () => {
  if (id === 'block-from' && $('block-to').value && $('block-to').value < $('block-from').value) $('block-to').value = $('block-from').value;
  blockPreview();
}));
$('block-close').addEventListener('click', closeBlock);
$('block-modal').addEventListener('click', (e) => { if (e.target === $('block-modal')) closeBlock(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('block-modal').hidden) closeBlock(); });
// 달 카드·칸 팝업 어디서든: 블록 누르면 편집, ＋ 누르면 추가
document.addEventListener('click', (e) => {
  const seg = e.target.closest('.timeline [data-bid]');
  if (seg) { e.preventDefault(); return openBlock({ id: seg.dataset.bid }); }
  const add = e.target.closest('[data-add-block]');
  if (add) { e.preventDefault(); openBlock({ y: Number(add.dataset.y), m: Number(add.dataset.m) }); }
});

/* ---------------- 언어 공부 탭 ---------------- */
function LANG_SEED() {
  const L = (name, level, goal, daily, how, test, steps) => ({ name, level, goal, daily, how, test, steps: steps.map(([when, text]) => ({ when, text, done: false })) });
  return [
    L('프랑스어', '시작 전', '상급 (프리토킹 → C1)', '20분', '듀오링고(습관) + 기초 강의 1개 → TV5MONDE 학습 사이트(무료) · 쉬운 팟캐스트 · 녹음해서 원어민과 비교', 'DELF (유효기간 없음)', [
      ['2026.12~2027.3', 'A1 생존 회화: 발음·인사·숫자·물건 사기·아프다·길 묻기 + 면접용 불어 자기소개'],
      ['2027.4~7', '카메룬에서 매일 쓰기 · 들은 표현 단어장 → A2'],
      ['2027.8~12', 'A2→B1 문법책 1권 + 섀도잉 10분 (선택: DELF A2)'],
      ['2028', '주 3회 30분, 팟캐스트·영상으로 듣기 유지 → B1'],
      ['2029', '유지 + DELF B1'],
      ['2030~', 'B2 → C1 도전']]),
    L('영어', '토익 300~400점대', '상급 (영어 면접·외국계)', '30분', '문법책 1권 + 단어장 1권만 · 섀도잉 녹음 비교 · 영어 README·발표로 실전 연습 (제출용 점수는 시험 탭의 토익·OPIc에서)', '토익 · 토익스피킹 · OPIc (2년, 2030 상반기에)', [
      ['2026.12~2027.2', '기초 문법책 1권 + 단어 앱 하루 30개 → 550~600 실력'],
      ['2027.4~7', '카메룬 현지 동료와 영어로 말하기 · 단어 30분 유지'],
      ['2027.8~12', 'LC 섀도잉 매일 10분 → 700 실력'],
      ['2028', 'Apple 개발 문서·WWDC 영상으로 공부 (개발 영어) → 800'],
      ['2029', '850 실력 + 혼잣말 녹음 5분으로 말하기'],
      ['2030 상', '토익 850 · OPIc IH~AL 제출용 응시 → 영어 면접 대비']]),
    L('일본어', '시작 전', '중급 (여행 + JLPT N2 수준)', '20분', '듀오링고 + 기초 문법책 1권 · 애니·예능을 일본어 자막으로 · 한자는 나중에 중국어에도 도움', 'JLPT (유효기간 없음)', [
      ['2028 하', '히라가나·가타카나 1~2주 → 기초 문법 (어순이 같아서 빠름) → N4 수준'],
      ['2029', '하루 20분 유지 → N3 수준'],
      ['2030', 'N2 수준 · 일본 여행 가서 써보기']]),
    L('스페인어', '시작 전', '중급 (여행 회화)', '15분', '듀오링고 + 기초 강의 · 프랑스어랑 겹치는 단어 노트', 'DELE (유효기간 없음)', [
      ['2030 하', '프랑스어 B1 이후 시작 · 발음 규칙 + 기초 회화'],
      ['2031', '프랑스어와 비교하며 문법 → A2~B1'],
      ['그다음', '여행 가서 써보기']]),
    L('중국어', '시작 전', '중급 (여행 회화 · HSK 4 수준)', '15분', '듀오링고 + 발음 강의 · 성조는 녹음해서 비교', 'HSK (성적 2년)', [
      ['2031~', '일본어 N3 이후 시작 · 첫 달은 성조·병음만'],
      ['그다음', '여행 회화 문장 위주 → HSK 3 → 4 수준']]),
    L('러시아어', '시작 전', '취미 (기초 회화)', '10분', '듀오링고로 가볍게', 'TORFL', [
      ['여유 있을 때', '키릴 문자 읽기 1~2주'],
      ['그다음', '인사·숫자·자기소개 기초 회화']]),
  ];
}
let langEdit = null;
function renderLangs() {
  const list = data.langs || [];
  $('lang-list').innerHTML = list.length ? list.map((l, i) => {
    const done = l.steps.filter((v) => v.done).length, tot = l.steps.length, pct = tot ? Math.round(done / tot * 100) : 0;
    if (langEdit === l.id) return `<article class="lang-card editing" data-lang="${esc(l.id)}">
      <div class="lang-form">
        <label>언어<input type="text" data-lf="name" maxlength="30" value="${esc(l.name)}"></label>
        <label>지금 수준<input type="text" data-lf="level" maxlength="60" value="${esc(l.level)}"></label>
        <label>목표<input type="text" data-lf="goal" maxlength="80" value="${esc(l.goal)}"></label>
        <label>하루 공부<input type="text" data-lf="daily" maxlength="40" value="${esc(l.daily)}" placeholder="예: 20분"></label>
        <label class="wide">공부 방법<textarea data-lf="how" rows="2" maxlength="600">${esc(l.how)}</textarea></label>
        <label class="wide">나중에 칠 시험<input type="text" data-lf="test" maxlength="120" value="${esc(l.test)}"></label>
        <label class="wide">단계 <small>한 줄에 하나 · "시기 | 할 것"</small><textarea data-lf="steps" rows="${Math.max(4, tot + 1)}">${esc(l.steps.map((v) => (v.when ? v.when + ' | ' : '') + v.text).join('\n'))}</textarea></label>
      </div>
      <div class="lang-actions"><button type="button" class="btn danger ghost" data-lang-del>지우기</button><span class="sp"></span><button type="button" class="btn" data-lang-cancel>취소</button><button type="button" class="btn primary" data-lang-save>저장</button></div>
    </article>`;
    return `<article class="lang-card${tot && done === tot ? ' all-done' : ''}" data-lang="${esc(l.id)}">
      <header class="lang-head">
        <h3>${esc(l.name)}</h3>
        <span class="lang-lv">${esc(l.level || '시작 전')} <b>→</b> ${esc(l.goal || '목표 적기')}</span>
        <span class="lang-btns">${i ? `<button type="button" class="btn small" data-lang-up aria-label="${esc(l.name)} 위로" title="위로">▲</button>` : ''}<button type="button" class="btn small" data-lang-edit>고치기</button></span>
      </header>
      <div class="lang-bar" title="${done}/${tot} 단계"><i style="width:${pct}%"></i></div>
      <ul class="lang-steps">${l.steps.map((v) => `<li class="${v.done ? 'done' : ''}"><label><input type="checkbox" data-lang-step="${esc(v.id)}"${v.done ? ' checked' : ''}><span class="ls-when">${esc(v.when)}</span><span class="ls-text">${esc(v.text)}</span></label></li>`).join('') || '<li class="empty">[고치기]에서 단계를 적어 보세요.</li>'}</ul>
      <p class="lang-meta">${l.daily ? `<span>⏱ 하루 ${esc(l.daily)}</span>` : ''}${l.how ? `<span>🛠 ${esc(l.how)}</span>` : ''}${l.test ? `<span>📝 나중에: ${esc(l.test)}</span>` : ''}</p>
    </article>`;
  }).join('') : '<p class="empty-note">공부하고 싶은 언어를 [＋ 언어 추가]로 넣어 보세요.</p>';
}
$('lang-list').addEventListener('click', (e) => {
  const card = e.target.closest('[data-lang]'); if (!card) return;
  const i = data.langs.findIndex((l) => l.id === card.dataset.lang); if (i < 0) return;
  const l = data.langs[i];
  if (e.target.closest('[data-lang-edit]')) { langEdit = l.id; renderLangs(); card.parentNode.querySelector('.editing input')?.focus(); return; }
  if (e.target.closest('[data-lang-cancel]')) { langEdit = null; renderLangs(); return; }
  if (e.target.closest('[data-lang-up]') && i > 0) { [data.langs[i - 1], data.langs[i]] = [data.langs[i], data.langs[i - 1]]; commit(); renderLangs(); return; }
  if (e.target.closest('[data-lang-del]')) {
    const gone = data.langs.splice(i, 1)[0]; langEdit = null; commit(); renderLangs();
    toast(`"${gone.name}"을(를) 지웠어요`, '되돌리기', () => { data.langs.splice(i, 0, gone); commit(); renderLangs(); }); return;
  }
  if (e.target.closest('[data-lang-save]')) {
    const v = (k) => card.querySelector(`[data-lf="${k}"]`).value.trim();
    const name = v('name'); if (!name) { card.querySelector('[data-lf="name"]').focus(); return; }
    const old = new Map(l.steps.map((s) => [s.when + '|' + s.text, s]));
    const steps = v('steps').split('\n').map((t) => t.trim()).filter(Boolean).slice(0, 40).map((t) => {
      const k = t.indexOf('|'); const when = k >= 0 ? t.slice(0, k).trim().slice(0, 30) : ''; const text = (k >= 0 ? t.slice(k + 1) : t).trim().slice(0, 200);
      const prev = old.get(when + '|' + text); return { id: prev?.id || uid(), when, text, done: !!prev?.done };
    }).filter((s) => s.text);
    data.langs[i] = { ...l, name: name.slice(0, 30), level: v('level').slice(0, 60), goal: v('goal').slice(0, 80), daily: v('daily').slice(0, 40), how: v('how').slice(0, 600), test: v('test').slice(0, 120), steps };
    langEdit = null; commit(); renderLangs(); toast('저장했어요'); return;
  }
});
$('lang-list').addEventListener('change', (e) => {
  const cb = e.target.closest('[data-lang-step]'); if (!cb) return;
  for (const l of data.langs || []) { const s = l.steps.find((v) => v.id === cb.dataset.langStep); if (s) { s.done = cb.checked; commit(); renderLangs(); return; } }
});
$('lang-add').addEventListener('click', () => {
  const l = { id: uid(), name: '새 언어', level: '시작 전', goal: '', daily: '', how: '', test: '', steps: [] };
  (data.langs ||= []).push(l); langEdit = l.id; commit(); renderLangs();
  const inp = document.querySelector('#lang-list .editing [data-lf="name"]'); if (inp) { inp.focus(); inp.select(); }
});

/* ---------------- 화면 전환 ---------------- */
const VIEWS = ['all', 'year', 'money', 'exam', 'todo', 'lang'];
let curView = 'all';
function show(view, year) {
  if (!VIEWS.includes(view)) view = 'all';
  curView = view;
  if (year && data.years.includes(year)) curYear = year;
  if (!data.years.includes(curYear)) curYear = data.years.includes(THIS_YEAR) ? THIS_YEAR : data.years[0];
  for (const v of VIEWS) { $('view-' + v).hidden = v !== view; $('tab-' + v).setAttribute('aria-selected', String(v === view)); }
  $('tab-year').innerHTML = view === 'year' ? `<span class="tl">${curYear}년 </span>상세` : '<span class="tl">연도 </span>상세';
  const hash = view === 'year' ? '#y' + curYear : '#' + view;
  if (location.hash !== hash) history.replaceState(null, '', hash);
  renderAll();
}
function route() {
  const m = /^#y(\d{4})$/.exec(location.hash);
  if (m) show('year', Number(m[1])); else show(location.hash.slice(1) || 'all');
}
function renderAll() { renderOverview(); if (curView === 'year') renderYear(); if (curView === 'money') renderMoney(); if (curView === 'exam') renderExams(); if (curView === 'todo') renderTodos(); if (curView === 'lang') renderLangs(); if (curView === 'mandal') renderMandals(); }
function goYear(y) { history.pushState(null, '', '#y' + y); show('year', y); window.scrollTo({ top: 0, behavior: 'smooth' }); }

/* ---------------- 저장 (이 기기 + 클라우드) ---------------- */
// 바꿀 때마다: 이 기기에 저장(오프라인 대비) → 잠시 뒤 클라우드 저장
/* ---------------- 되돌리기 (Ctrl+Z) / 다시 하기 (Ctrl+Shift+Z, Ctrl+Y) ----------------
   바뀔 때마다 바뀌기 전 상태를 쌓아 둠. 글자를 연달아 칠 때는 0.8초 안의 변경을 한 번으로 묶음 */
const HIST_MAX = 100;
let undoStack = [], redoStack = [], histLast = null, histAt = 0;
function resetHistory() { undoStack = []; redoStack = []; histLast = JSON.stringify(data); histAt = 0; updateUndoBtns(); }
function recordHistory(json) {
  if (histLast === null) { histLast = json; return; }
  if (json === histLast) return;
  const now = Date.now();
  if (now - histAt > 800 || !undoStack.length) { undoStack.push(histLast); if (undoStack.length > HIST_MAX) undoStack.shift(); }
  histAt = now; histLast = json; redoStack = [];
  updateUndoBtns();
}
function updateUndoBtns() {
  const u = document.getElementById('undo-btn'), r = document.getElementById('redo-btn');
  if (u) u.disabled = !undoStack.length; if (r) r.disabled = !redoStack.length;
}
function applyHistory(from, to, label) {
  if (!from.length) { toast(label === '되돌렸어요' ? '더 되돌릴 게 없어요' : '다시 할 게 없어요'); return; }
  to.push(JSON.stringify(data));
  const d = validate(JSON.parse(from.pop())); if (!d) return;
  data = d; histLast = JSON.stringify(data); histAt = 0;
  saveData();
  renderAll();
  if (!$('cell-modal').hidden) renderCell();
  updateUndoBtns();
  toast(label);
}
const undo = () => applyHistory(undoStack, redoStack, '되돌렸어요');
const redo = () => applyHistory(redoStack, undoStack, '다시 했어요');
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k !== 'z' && k !== 'y') return;
  const t = e.target;
  // 글자 칸 안에서는 브라우저의 글자 되돌리기를 그대로 씀
  if (t.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=button]), textarea, select, [contenteditable="true"]')) return;
  if ($('app').hidden) return;
  e.preventDefault();
  if (k === 'y' || e.shiftKey) redo(); else undo();
});
function saveData() {
  const json = JSON.stringify(data);
  try { localStorage.setItem(DATA_KEY, json); const k = cloud.cacheKey(); if (k) localStorage.setItem(k, json); } catch {}
  cloud.queue();
}
function commit() {
  tidy();
  const json = JSON.stringify(data);
  recordHistory(json);
  try { localStorage.setItem(DATA_KEY, json); const k = cloud.cacheKey(); if (k) localStorage.setItem(k, json); } catch {}
  cloud.queue();
}

const cloud = (() => {
  const cfg = window.MYPLAN_CONFIG || {};
  let key = null, revision = 0, dirty = false, saving = false, blocked = false, timer = null, loaded = false;
  let mode = localStorage.getItem('myyear-cloud-mode') === 'alt' ? 'alt' : 'main';
  const status = (t) => { $('cloud-status').textContent = t; };
  async function rpc(name, args) {
    const c = new AbortController(), to = setTimeout(() => c.abort(), 15000);
    try {
      const r = await fetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: cfg.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: c.signal });
      const text = await r.text(); let d = null;
      try { d = text ? JSON.parse(text) : null; } catch { throw Error('서버 응답 오류 (HTTP ' + r.status + ')'); }
      if (!r.ok) throw Error((d?.code || r.status) + ': ' + (d?.message || text));
      return d;
    } catch (e) {
      if (e.name === 'AbortError') throw Error('서버 응답이 15초 이상 지연됐어요.');
      if (/Failed to fetch|Load failed/.test(e.message)) throw Error('서버에 연결하지 못했어요. 인터넷 연결을 확인하세요.');
      throw e;
    } finally { clearTimeout(to); }
  }
  async function hash(s) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('myplan-year-v1:' + s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // 주간 플래너와 같은 저장 함수를 쓰되, 이름 앞에 다른 값을 붙여 별도 칸에 저장 (주간 플래너 기록과 섞이지 않음)
  function pack() {
    const json = JSON.stringify(data);
    const base = { 'myplan-data-v2': null, 'myplan-meals-v1': null, 'myplan-habits-v1': null };
    return mode === 'alt' ? { ...base, 'myplan-data-v2': json } : { ...base, 'myplan-year-v1': json };
  }
  function unpack(payload) {
    if (!payload) return null;
    for (const k of ['myplan-year-v1', 'myplan-data-v2']) {
      const v = payload[k];
      if (typeof v !== 'string') continue;
      try { const d = JSON.parse(v); if (d?.kind === 'myyear') { if (k === 'myplan-data-v2') { mode = 'alt'; } return validate(d); } } catch {}
    }
    return null;
  }
  async function save() {
    if (!dirty || !loaded || blocked || saving) return;
    saving = true; status('클라우드 저장 중…');
    const snapshot = JSON.stringify(data);
    try {
      let rev;
      try { rev = await rpc('save_shared_planner', { p_key: key, p_payload: pack(), p_expected: revision }); }
      catch (e) {
        if (e.message.includes('CONFLICT') || mode === 'alt') throw e;
        mode = 'alt'; localStorage.setItem('myyear-cloud-mode', 'alt');
        rev = await rpc('save_shared_planner', { p_key: key, p_payload: pack(), p_expected: revision });
      }
      revision = rev;
      dirty = snapshot !== JSON.stringify(data);
      status(dirty ? '추가 변경 저장 대기 중…' : '클라우드 저장 완료');
      if (dirty) timer = setTimeout(save, 800);
    } catch (e) {
      if (e.message.includes('CONFLICT')) { blocked = true; $('cloud-reload').hidden = false; status('다른 기기에서 먼저 바뀌었어요. 최신 기록을 불러오세요.'); }
      else status('저장 실패: ' + e.message + ' · 백업 파일을 저장해 두세요.');
    } finally { saving = false; }
  }
  function queue() { if (!loaded) return; dirty = true; status('저장 대기 중…'); clearTimeout(timer); timer = setTimeout(save, 700); }
  async function read() {
    const d = await rpc('read_shared_planner', { p_key: key });
    return { revision: d ? d.revision : 0, data: d ? unpack(d.payload) : null };
  }
  async function open(name) {
    name = name.normalize('NFC').trim();
    if (name.length < 2 || name.length > 80) { $('login-status').textContent = '기록방 이름은 2~80자로 입력하세요.'; return; }
    if (!cfg.url || !cfg.key) { $('login-status').textContent = 'supabase-config.js 설정이 없어요.'; return; }
    const btn = $('room-form').querySelector('button'); btn.disabled = true;
    $('login-status').textContent = '기록방 불러오는 중…';
    if (loaded) status('기록방 바꾸는 중…');
    try {
      await flush();
      const k = await hash(name);
      const r0 = await rpc('read_shared_planner', { p_key: k });
      // 여기서부터 새 기록방으로 전환
      clearTimeout(timer); dirty = false; blocked = false; loaded = false; $('cloud-reload').hidden = true;
      key = k;
      const r = { revision: r0 ? r0.revision : 0, data: r0 ? unpack(r0.payload) : null };
      revision = r.revision;
      let local = null;
      try { local = validate(JSON.parse(localStorage.getItem('myyear-cache-' + key) || 'null')); } catch {}
      data = r.data || local || blank();
      ensurePens(false);
      resetHistory();
      if (!r.data && local) dirty = true;
      localStorage.setItem(ROOM_KEY, name);
      $('title-room').textContent = name; $('title-room').title = '기록방: ' + name; $('title-room').hidden = false;
      $('login').hidden = true; $('app').hidden = false; $('more-tools').hidden = false;
      loaded = true;
      status(name.length < 8 ? '연결됨 · 이름이 짧아 남이 짐작하기 쉬워요.' : '클라우드 연결됨');
      window.MyRooms?.remember(name);
      RoomTabs.add(name);
      route();
      if (dirty) save();
      runLinkImport();
    } catch (e) {
      $('login-status').textContent = '열지 못했어요: ' + e.message;
      if (loaded) { status('기록방을 열지 못했어요: ' + e.message); RoomTabs.render(); }
    } finally { btn.disabled = false; }
  }
  async function refresh(force) {
    if (!loaded || saving || (dirty && !force)) return;
    try {
      const r = await read();
      if (force || r.revision > revision) {
        revision = r.revision; data = r.data || blank(); ensurePens(false); blocked = false; dirty = false; resetHistory();
        $('cloud-reload').hidden = true; try { localStorage.setItem(DATA_KEY, JSON.stringify(data)); } catch {}
        renderAll(); renderCell(); status(force ? '최신 기록을 불러왔어요' : '다른 기기의 변경을 반영했어요');
      }
    } catch (e) { if (force) status('불러오기 실패: ' + e.message); }
  }
  // 바꾸기 전에 저장 안 된 변경을 마저 저장
  async function flush() {
    if (!loaded) return;
    clearTimeout(timer);
    for (let i = 0; i < 40 && saving; i++) await new Promise((r) => setTimeout(r, 100));
    if (dirty && !blocked) await save();
  }
  // 지금 기록방 전체(연도 계획·할 일·만다라트)를 새 이름의 기록방으로 복사
  async function copyTo(name) {
    name = name.normalize('NFC').trim();
    if (name.length < 2 || name.length > 80) throw Error('기록방 이름은 2~80자로 입력하세요.');
    await flush();
    const k = await hash(name);
    if (k === key) throw Error('지금 기록방과 같은 이름이에요.');
    const ex = await rpc('read_shared_planner', { p_key: k });
    if (ex && unpack(ex.payload)) throw Error('이미 있는 기록방 이름이에요. 다른 이름을 써 주세요.');
    const payload = pack();
    try { await rpc('save_shared_planner', { p_key: k, p_payload: payload, p_expected: ex ? ex.revision : 0 }); }
    catch (e) {
      if (e.message.includes('CONFLICT') || mode === 'alt') throw e;
      mode = 'alt'; localStorage.setItem('myyear-cloud-mode', 'alt');
      await rpc('save_shared_planner', { p_key: k, p_payload: pack(), p_expected: ex ? ex.revision : 0 });
    }
    try { localStorage.setItem('myyear-cache-' + k, JSON.stringify(data)); } catch {}
    return name;
  }
  const cacheKey = () => key && 'myyear-cache-' + key;
  async function remove(password) {
    if (!loaded) throw Error('기록방이 열려 있지 않아요.');
    clearTimeout(timer);
    if (dirty && !blocked) await save();
    await rpc('delete_shared_planner', { p_key: key, p_password: password, p_expected: revision });
    dirty = false; loaded = false;
    try { localStorage.removeItem(cacheKey()); } catch {}
  }
  // 같은 이름의 PLAN 기록방에서 가계부 읽기 (읽기만)
  async function readPlanLedger(name) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('myplan-room-v1:' + name));
    const k = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const r = await rpc('read_shared_planner', { p_key: k });
    if (!r || !r.payload || !Object.values(r.payload).some((v) => v != null)) return null;
    let led = null; try { led = JSON.parse(r.payload['myplan-ledger-v1'] || 'null'); } catch {}
    const entries = (Array.isArray(led?.entries) ? led.entries : []).filter((e) => e && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && Number.isFinite(e.amount) && e.amount > 0);
    return { entries, hasLedger: !!led };
  }
  return { open, queue, refresh, cacheKey, remove, flush, copyTo, readPlanLedger, get loaded() { return loaded; } };
})();


/* ---------------- 기록방 탭: 연 기록방들을 브라우저 탭처럼 ---------------- */
const RoomTabs = (() => {
  const KEY = 'myyear-open-tabs';
  const get = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, 20) : []; } catch { return []; } };
  const set = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch {} };
  const active = () => ($('title-room').hidden ? '' : $('title-room').textContent);
  function add(name) { const a = get(); if (!a.includes(name)) { a.push(name); set(a); } render(); }
  function drop(name) { set(get().filter((x) => x !== name)); render(); }
  function rename(a, b) { const l = get().map((x) => (x === a ? b : x)).filter((x, i, arr) => arr.indexOf(x) === i); set(l); }
  function render() {
    const a = get(), cur = active();
    if (cur && !a.includes(cur)) a.push(cur);
    $('room-tabs').hidden = !cur;
    $('room-tabs').innerHTML = '<div class="rt-list" role="tablist" aria-label="열어 둔 기록방">' + a.map((n) => {
      const on = n === cur;
      return `<div class="rt-tab${on ? ' on' : ''}"><button type="button" class="rt-name" role="tab" aria-selected="${on}" data-rt-go="${esc(n)}" title="${esc(n)}">${esc(n)}</button><button type="button" class="rt-x" data-rt-close="${esc(n)}" aria-label="${esc(n)} 탭 닫기" title="탭 닫기 (기록은 그대로)">×</button></div>`;
    }).join('') + '<button type="button" class="rt-plus" data-rt-new aria-label="다른 기록방 열기" title="다른 기록방 열기">＋</button></div>' +
      '<button type="button" class="btn small rt-dup" data-rt-dup aria-label="기록방 복제">⧉ <span class="rt-dup-txt">기록방 </span>복제</button>';
    // 지금 탭이 안 보이면 옆으로 넘겨서 보이게
    const list = $('room-tabs').querySelector('.rt-list'), on = list?.querySelector('.rt-tab.on');
    if (on && (on.offsetLeft + on.offsetWidth > list.scrollLeft + list.clientWidth || on.offsetLeft < list.scrollLeft)) list.scrollLeft = on.offsetLeft - 8;
  }
  function showLogin(back) {
    $('app').hidden = true; $('login').hidden = false;
    $('login-back').hidden = !back; $('room-name').value = ''; $('login-status').textContent = '';
    window.MyRooms?.render?.();
    setTimeout(() => $('room-name').focus(), 30);
  }
  $('room-tabs').addEventListener('click', async (e) => {
    const go = e.target.closest('[data-rt-go]');
    if (go) { if (go.dataset.rtGo !== active()) cloud.open(go.dataset.rtGo); else { $('login').hidden = true; $('app').hidden = false; } return; }
    const x = e.target.closest('[data-rt-close]');
    if (x) {
      const n = x.dataset.rtClose, a = get(), i = a.indexOf(n);
      if (n !== active()) return drop(n);
      const next = a[i + 1] || a[i - 1];
      if (!next) return toast('마지막 탭은 닫을 수 없어요. 나가려면 [기록방 나가기]를 누르세요');
      await cloud.open(next);
      if (active() === next) drop(n);
      return;
    }
    if (e.target.closest('[data-rt-new]')) { await cloud.flush(); return showLogin(true); }
    if (e.target.closest('[data-rt-dup]')) return openDup();
  });
  $('login-back').addEventListener('click', () => { $('login').hidden = true; $('app').hidden = false; });
  return { add, drop, render, get, rename };
})();

function openDup() {
  const src = $('title-room').textContent;
  $('room-dup-src').textContent = src;
  let name = src + ' 복사본', n = 2;
  while (RoomTabs.get().includes(name)) name = `${src} 복사본 ${n++}`;
  $('room-dup-name').value = name; $('room-dup-error').textContent = '';
  $('room-dup-modal').hidden = false;
  setTimeout(() => { $('room-dup-name').focus(); $('room-dup-name').select(); }, 30);
}
const closeDup = () => { $('room-dup-modal').hidden = true; };
$('room-dup-cancel').addEventListener('click', closeDup);
$('room-dup-modal').addEventListener('click', (e) => { if (e.target === $('room-dup-modal')) closeDup(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('room-dup-modal').hidden) closeDup(); });
$('room-dup-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('room-dup-submit').disabled = true; $('room-dup-error').textContent = '';
  try {
    const name = await cloud.copyTo($('room-dup-name').value);
    closeDup();
    await cloud.open(name);
    toast(`"${name}" 기록방으로 복제했어요`);
  } catch (err) { $('room-dup-error').textContent = '복제하지 못했어요: ' + err.message; }
  finally { $('room-dup-submit').disabled = false; }
});

/* ---------------- 돈 계획: 필요한 돈과 모으는 방법 ---------------- */
const NOW_MK = THIS_YEAR * 12 + THIS_MONTH - 1;
const mkOf = (y, m) => y * 12 + m - 1;
const mkStr = (k) => `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')}`;
const mkLabel = (k) => `${Math.floor(k / 12)}.${(k % 12) + 1}`;
const strMk = (s) => { const [y, m] = s.split('-').map(Number); return mkOf(y, m); };
function needs() {
  const map = new Map();
  for (const y of data.years) for (const m of MONTHS) for (const it of data.plans[y]?.months[m] || []) {
    const k = costKey(it, y);
    let n = map.get(k);
    if (!n) map.set(k, n = { key: k, text: it.text.trim(), y, m, mk: mkOf(y, m), cost: 0, done: true, cells: 0 });
    n.cost = Math.max(n.cost, it.cost || 0); n.done = n.done && it.done; n.cells++;
  }
  const out = [...map.values()].filter((n) => n.cost > 0);
  for (const b of data.blocks || []) if (b.cost) {
    const d = dparse(b.from);
    out.push({ key: 'b:' + b.id, bid: b.id, text: b.text, y: d.getFullYear(), m: d.getMonth() + 1, mk: mkOf(d.getFullYear(), d.getMonth() + 1), cost: b.cost, done: false, block: true });
  }
  // 시험 비용: 학원비는 공부 시작 달, 응시료·기타는 응시할(없으면 다음) 회차의 접수 달
  for (const x of data.exams || []) {
    const ses = examNext(x);
    const at = (k) => { const d = dparse(k); return { y: d.getFullYear(), m: d.getMonth() + 1, mk: mkOf(d.getFullYear(), d.getMonth() + 1) }; };
    const base = x.studyFrom || ses?.date || todayKey();
    let studyStart = x.studyFrom;
    if (!studyStart && ses?.date && studyDays(x.studyAvg)) { const d = dparse(ses.date); d.setDate(d.getDate() - studyDays(x.studyAvg)); studyStart = dkey(d.getFullYear(), d.getMonth() + 1, d.getDate()); if (studyStart < todayKey()) studyStart = todayKey(); }
    if (x.academy) out.push({ key: 'xa:' + x.id, exam: x.id, text: `${x.name} 학원비`, ...at(studyStart || base), cost: x.academy, done: x.done });
    const fe = (x.fee || 0) + (x.etcCost || 0);
    if (fe) out.push({ key: 'xf:' + x.id, exam: x.id, text: `${x.name} ${x.fee && x.etcCost ? '응시료·기타' : x.fee ? '응시료' : '기타 비용'}`, ...at(ses?.regFrom || ses?.date || base), cost: fe, done: x.done });
  }
  for (const n of out) n.state = n.done ? 'done' : n.mk < NOW_MK ? 'past' : 'todo';
  return out.sort((a, b) => a.mk - b.mk || a.text.localeCompare(b.text));
}
function incomeAt(k) {
  let s = 0;
  for (const x of data.money.sources) {
    const f = strMk(x.from);
    if (x.kind === 'once') { if (k === f) s += x.amount; }
    else if (k >= f && (!x.to || k <= strMk(x.to))) s += x.amount;
  }
  return s;
}
function moneyFlow(ns) {
  const todo = ns.filter((n) => n.state === 'todo');
  let end = NOW_MK + 11;
  for (const n of todo) end = Math.max(end, n.mk);
  end = Math.min(end, NOW_MK + 119);
  const rows = []; let cum = effStart(), extra = 0;
  for (let k = NOW_MK, i = 0; k <= end; k++, i++) {
    const inc = incomeAt(k), outs = todo.filter((n) => n.mk === k), out = outs.reduce((a, n) => a + n.cost, 0);
    cum += inc - out;
    if (cum < 0) extra = Math.max(extra, -cum / (i + 1));
    rows.push({ k, inc, out, outs, cum });
  }
  return { rows, extra: Math.ceil(extra / 1000) * 1000, todo };
}
let ledger = { room: null, at: 0, state: 'idle', info: null };
function ledgerStats(entries) {
  const sum = (arr, t) => arr.filter((e) => e.type === t).reduce((a, e) => a + Math.round(e.amount), 0);
  const ym = mkStr(NOW_MK);
  const cur = entries.filter((e) => e.date.slice(0, 7) === ym);
  // 지난 3달(이번 달 빼고) 평균 저축 = 수입 − 지출
  const prev = [1, 2, 3].map((d) => mkStr(NOW_MK - d)).filter((m) => entries.some((e) => e.date.slice(0, 7) === m));
  const avg = prev.length ? Math.round(prev.reduce((a, m) => { const l = entries.filter((e) => e.date.slice(0, 7) === m); return a + sum(l, 'in') - sum(l, 'out'); }, 0) / prev.length) : null;
  return { balance: sum(entries, 'in') - sum(entries, 'out'), inNow: sum(cur, 'in'), outNow: sum(cur, 'out'), avg, avgMonths: prev.length };
}
function loadLedger(force) {
  const room = $('title-room').hidden ? '' : $('title-room').textContent;
  if (!room) return;
  if (!force && ledger.room === room && (ledger.state === 'loading' || Date.now() - ledger.at < 60000)) return;
  ledger = { room, at: Date.now(), state: 'loading', info: null };
  cloud.readPlanLedger(room).then((info) => {
    if (ledger.room !== room) return;
    ledger = { room, at: Date.now(), state: info ? 'ok' : 'none', info: info ? { ...info, ...ledgerStats(info.entries) } : null };
    if (curView === 'money') renderMoney();
  }).catch((e) => { if (ledger.room === room) { ledger = { room, at: Date.now(), state: 'err', info: null, err: e.message }; if (curView === 'money') renderMoney(); } });
}
const effStart = () => (data.money.useLedger && ledger.state === 'ok' ? Math.max(0, ledger.info.balance) : data.money.start);
function renderLedgerLink() {
  const L = ledger, room = esc(L.room || '');
  let h;
  if (L.state === 'loading' || L.state === 'idle') h = `<p class="ll-msg">PLAN의 "${room}" 가계부를 확인하는 중…</p>`;
  else if (L.state === 'err') h = `<p class="ll-msg">PLAN 가계부를 불러오지 못했어요: ${esc(L.err)} <button type="button" class="btn small" data-ll-refresh>다시 시도</button></p>`;
  else if (L.state === 'none') h = `<p class="ll-msg">같은 이름(<b>${room}</b>)의 PLAN 기록방이 없어요. PLAN에서 같은 이름으로 기록방을 열고 가계부를 쓰면 여기와 자동으로 연결돼요.</p>`;
  else {
    const i = L.info;
    h = `<div class="ll-head"><b>PLAN 가계부 연결됨</b><span>"${room}"</span><button type="button" class="btn small" data-ll-refresh aria-label="가계부 새로 불러오기">↻</button></div>
      ${i.entries.length ? `<div class="ll-stats">
        <div><span>가계부 잔액</span><b class="${i.balance < 0 ? 'neg' : ''}">${won(i.balance)}</b><small>전체 수입 − 지출</small></div>
        <div><span>이번 달</span><b>+${wonShort(i.inNow)} / −${wonShort(i.outNow)}</b><small>수입 / 지출</small></div>
        <div><span>평균 저축</span><b class="${(i.avg || 0) < 0 ? 'neg' : ''}">${i.avg == null ? '—' : `월 ${won(i.avg)}`}</b><small>${i.avgMonths ? `지난 ${i.avgMonths}달 기준` : '지난달 기록 없음'}</small></div>
      </div>
      <label class="ll-check"><input type="checkbox" id="ll-use" ${data.money.useLedger ? 'checked' : ''}> 가계부 잔액을 <b>지금 모아둔 돈</b>으로 쓰기</label>
      ${i.avg > 0 ? `<button type="button" class="btn small" data-ll-avg>평균 저축 월 ${wonShort(i.avg)}을 '매달 모으기'에 추가</button>` : ''}`
      : '<p class="ll-msg">가계부에 아직 내역이 없어요. PLAN 가계부에 수입·지출을 적으면 여기 잔액과 평균 저축이 보여요.</p>'}`;
  }
  $('ledger-link').innerHTML = h;
  $('ledger-link').className = 'ledger-link ' + L.state;
}
function renderMoney() {
  data.money ||= { start: 0, sources: [] };
  const ns = needs(), { rows, extra, todo } = moneyFlow(ns);
  const need = todo.reduce((a, n) => a + n.cost, 0);
  const lastK = rows[rows.length - 1].k;
  const gather = rows.reduce((a, r) => a + r.inc, 0);
  const left = effStart() + gather - need;
  const low = rows.reduce((m, r) => (r.cum < m.cum ? r : m), rows[0]);
  loadLedger(false); renderLedgerLink();
  const linked = data.money.useLedger && ledger.state === 'ok';
  $('money-start').disabled = linked;
  if (document.activeElement !== $('money-start')) $('money-start').value = wonInput(effStart());
  // 한눈에 결론
  const have = effStart() + gather;
  const W = (n) => `${wonShort(n)}${/[만억]$/.test(wonShort(n)) ? ' 원' : ''}`;
  let hero;
  if (!todo.length) hero = `<div class="mh-main"><p class="mh-title">아직 돈이 드는 계획이 없어요</p><p class="mh-sub">계획·기간 블록·시험에 금액을 넣으면 여기서 언제 얼마가 필요한지, 모을 수 있는지 알려 줘요.</p></div>`;
  else {
    // 모은 돈은 한꺼번에 쓸 수 있다고 보고, 가까운 계획부터 차례로 뺌
    const ok = have >= need, short = need - have;
    const firstShort = (() => { let left = have; for (const n of todo) { left -= n.cost; if (left < 0) return n; } return null; })();
    const months = Math.max(1, lastK - NOW_MK + 1), perMonth = Math.ceil(short / months / 1000) * 1000;
    const pct = Math.min(100, Math.round((have / Math.max(1, need)) * 100));
    hero = `<div class="mh-main ${ok ? 'ok' : 'bad'}">
      <p class="mh-title">${ok ? '✓ 모을 돈으로 다 낼 수 있어요' : `⚠ ${W(short)}이 모자라요`}</p>
      <p class="mh-sub">${ok ? `가까운 계획부터 다 빼고도 <b>${W(have - need)}</b>이 남아요.` : `가까운 계획부터 빼면 <b>${esc(firstShort?.text || '')}</b>부터 모자라요. ${mkLabel(lastK)}까지 매달 <b>${W(perMonth)}</b>씩 더 모으면 돼요.`}</p>
    </div>
    <div class="mh-eq">
      <div><span>필요한 돈</span><b>${W(need)}</b><small>${todo.length}개 · ~${mkLabel(lastK)}</small></div>
      <div class="mh-vs">${have >= need ? '≤' : '>'}</div>
      <div><span>모을 수 있는 돈</span><b>${W(have)}</b><small>지금 ${W(effStart())} + 앞으로 ${W(gather)}</small></div>
    </div>
    <div class="mh-bar" aria-hidden="true"><i class="${have >= need ? 'ok' : 'bad'}" style="width:${pct}%"></i></div>`;
  }
  $('money-hero').innerHTML = hero;
  $('money-hero').className = 'money-hero' + (todo.length ? '' : ' empty');
  // 달마다 모인 돈 막대
  $('money-chart-box').hidden = !todo.length && !data.money.sources.length;
  // 그 달에 들어오고 나간 돈만 (다음 달로 이어지지 않음)
  for (const r of rows) r.net = r.inc - r.out;
  const hi = Math.max(0, ...rows.map((r) => r.net)), lo = Math.min(0, ...rows.map((r) => r.net)), span = Math.max(1, hi - lo);
  const z = (-lo / span) * 100;
  $('money-chart').style.setProperty('--z', z + '%');
  $('money-chart').innerHTML = rows.map((r, i) => {
    const h = (Math.abs(r.net) / span) * 100, m = (r.k % 12) + 1, y = Math.floor(r.k / 12);
    const showY = i === 0 || m === 1;
    return `<button type="button" class="mc-col${r.net < 0 ? ' neg' : ''}${r.out ? ' out' : ''}" data-i="${i}" title="${mkLabel(r.k)}${r.inc ? ` · 들어옴 ${won(r.inc)}` : ''}${r.out ? ` · 나감 ${won(r.out)} (${esc(r.outs.map((n) => n.text).join(', '))})` : ''}" aria-label="${y}년 ${m}월${r.inc ? ` 들어옴 ${won(r.inc)}` : ''}${r.out ? `, 나감 ${won(r.out)}` : ''}">
      <span class="mc-area"><i style="${r.net >= 0 ? `bottom:${z}%` : `bottom:${z - h}%`};height:${Math.max(h, r.net ? 1.5 : 0)}%"></i>${r.net ? `<em class="mc-flag${r.net > 0 ? ' plus' : ''}" style="bottom:calc(${r.net >= 0 ? z + h : z}% + 4px)">${r.net > 0 ? '+' : '−'}${wonShort(Math.abs(r.net))}</em>` : ''}</span>
      <span class="mc-m">${m}월${showY ? `<small>${y}</small>` : ''}</span></button>`;
  }).join('');
  const showDetail = (i) => {
    const r = rows[i]; if (!r) return;
    $('money-chart-detail').innerHTML = `<b>${Math.floor(r.k / 12)}년 ${(r.k % 12) + 1}월</b> · 들어옴 <span class="in">+${won(r.inc)}</span> · 나감 <span class="out">−${won(r.out)}</span>${r.outs.length ? ` (${esc(r.outs.map((n) => n.text).join(', '))})` : ''} · 이 달 합계 <b class="${r.net < 0 ? 'out' : ''}">${r.net > 0 ? '+' : ''}${won(r.net)}</b>`;
  };
  $('money-chart').onclick = (e) => { const c = e.target.closest('.mc-col'); if (c) { $('money-chart').querySelectorAll('.mc-col.on').forEach((x) => x.classList.remove('on')); c.classList.add('on'); showDetail(Number(c.dataset.i)); } };
  const firstNeg = rows.findIndex((r) => r.net < 0);
  showDetail(firstNeg >= 0 ? firstNeg : rows.findIndex((r) => r.out) >= 0 ? rows.findIndex((r) => r.out) : 0);
  // 필요한 돈 목록
  const tag = { todo: '', past: '<em class="n-tag">지난 계획</em>', done: '<em class="n-tag">완료</em>' };
  // 모을 수 있는 돈에서 가까운 계획부터 차례로 빼기
  let pool = have;
  for (const n of ns) if (n.state === 'todo') { pool -= n.cost; n.after = pool; }
  const ordered = [...ns.filter((n) => n.state === 'todo'), ...ns.filter((n) => n.state !== 'todo')];
  $('need-list').innerHTML = (todo.length ? `<li class="need pool"><div class="pool-row"><span class="n-when"></span><span class="n-name">모을 수 있는 돈 <small>지금 ${W(effStart())} + 앞으로 ${W(gather)}</small></span><b class="n-cost plus">${won(have)}</b></div></li>` : '') + ordered.map((n) => `<li class="need ${n.state}${n.state === 'todo' && n.after < 0 ? ' short' : ''}"><button type="button" class="need-btn" ${n.exam ? `data-need-exam="${esc(n.exam)}"` : n.block ? `data-need-bid="${esc(n.bid)}"` : `data-need-y="${n.y}" data-need-m="${n.m}"`}>
      <span class="n-when">${n.y}.${n.m}</span><span class="n-name">${n.exam ? '<em class="n-tag exam">시험</em>' : ''}${n.block ? '<i class="n-blk" aria-hidden="true"></i>' : ''}${esc(n.text)}${tag[n.state]}</span><span class="n-amts"><b class="n-cost">${n.state === 'todo' ? '−' : ''}${won(n.cost)}</b>${n.state === 'todo' ? `<small class="n-left${n.after < 0 ? ' neg' : ''}">${n.after < 0 ? `${won(-n.after)} 모자람` : `남은 돈 ${won(n.after)}`}</small>` : ''}</span></button></li>`).join('');
  $('need-empty').hidden = ns.length > 0;
  // 모으는 방법
  const srcs = data.money.sources;
  $('src-list').innerHTML = srcs.map((x) => `<li class="src"><div><b>${esc(x.name)}</b><small>${x.kind === 'once' ? `${mkLabel(strMk(x.from))} 한 번` : `매달 · ${mkLabel(strMk(x.from))} ~ ${x.to ? mkLabel(strMk(x.to)) : '계속'}`}</small></div><span class="src-amt">${x.kind === 'once' ? '' : '월 '}${won(x.amount)}</span><button type="button" class="del" data-src-del="${esc(x.id)}" aria-label="${esc(x.name)} 지우기">×</button></li>`).join('');
  $('src-empty').hidden = srcs.length > 0;
  // 달별 흐름
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.inc - r.out)));
  $('money-flow').innerHTML = `<div class="flow-row flow-head"><span>달</span><span>들어옴</span><span>나감</span><span>이 달 합계</span></div>` + rows.map((r) => `<div class="flow-row${r.inc - r.out < 0 ? ' neg' : ''}${r.out ? ' has-out' : ''}">
      <span class="f-when">${mkLabel(r.k)}</span><span class="f-in">${r.inc ? '+' + wonShort(r.inc) : ''}</span><span class="f-out">${r.out ? '−' + wonShort(r.out) : ''}${r.outs.length ? `<small>${esc(r.outs.map((n) => n.text).join(', '))}</small>` : ''}</span>
      <span class="f-cum"><i style="width:${Math.min(100, (Math.abs(r.inc - r.out) / max) * 100)}%"></i><b>${r.inc - r.out > 0 ? '+' : ''}${wonShort(r.inc - r.out)}</b></span></div>`).join('');
  if (!$('src-from').value) $('src-from').value = mkStr(NOW_MK);
}
$('ledger-link').addEventListener('click', (e) => {
  if (e.target.closest('[data-ll-refresh]')) { loadLedger(true); renderMoney(); return; }
  if (e.target.closest('[data-ll-avg]') && ledger.info?.avg > 0) {
    data.money.sources.push({ id: uid(), name: 'PLAN 가계부 평균 저축', kind: 'monthly', amount: ledger.info.avg, from: mkStr(NOW_MK + 1), to: '' });
    commit(); renderMoney(); toast(`매달 ${won(ledger.info.avg)}씩 모으는 걸로 추가했어요 (다음 달부터)`);
  }
});
$('ledger-link').addEventListener('change', (e) => {
  if (e.target.id !== 'll-use') return;
  if (e.target.checked && !data.money.useLedger) data.money.start = data.money.start || 0;
  data.money.useLedger = e.target.checked; commit(); renderMoney();
});
$('money-start').addEventListener('change', (e) => { data.money.start = parseWon(e.target.value); commit(); renderMoney(); });
$('money-start').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
$('src-open').addEventListener('click', () => { $('src-add').hidden = false; $('src-open').hidden = true; $('src-name').focus(); });
$('src-cancel').addEventListener('click', () => { $('src-add').hidden = true; $('src-open').hidden = false; });
$('src-kind').addEventListener('change', () => { $('src-to-wrap').hidden = $('src-kind').value === 'once'; });
$('src-add').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('src-name').value.trim(), amount = parseWon($('src-amount').value), kind = $('src-kind').value, from = $('src-from').value, to = $('src-to').value;
  if (!name) return $('src-name').focus();
  if (!amount) return $('src-amount').focus();
  if (!/^\d{4}-\d{2}$/.test(from)) return $('src-from').focus();
  if (kind !== 'once' && to && to < from) { toast('끝나는 달이 시작보다 빨라요'); return $('src-to').focus(); }
  data.money.sources.push({ id: uid(), name: name.slice(0, 60), kind, amount, from, to: kind === 'once' ? '' : to || '' });
  commit(); $('src-name').value = ''; $('src-amount').value = ''; $('src-to').value = '';
  $('src-add').hidden = true; $('src-open').hidden = false;
  renderMoney(); $('src-name').focus();
});
$('src-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-src-del]'); if (!b) return;
  const i = data.money.sources.findIndex((x) => x.id === b.dataset.srcDel); if (i < 0) return;
  const gone = data.money.sources.splice(i, 1)[0]; commit(); renderMoney();
  toast(`"${gone.name}" 지웠어요`, '되돌리기', () => { data.money.sources.splice(i, 0, gone); commit(); renderMoney(); });
});
$('need-list').addEventListener('click', (e) => {
  const b = e.target.closest('.need-btn'); if (!b) return;
  if (b.dataset.needExam) return openExam(b.dataset.needExam);
  if (b.dataset.needBid) openBlock({ id: b.dataset.needBid }); else openCell(Number(b.dataset.needY), Number(b.dataset.needM));
});
// 금액 칸: 치는 대로 1,000 단위 쉼표
document.addEventListener('input', (e) => {
  const t = e.target; if (!t.matches?.('.cost, .cost-in, .won-in, #cell-cost, #multi-cost, #block-cost, #money-start, #src-amount')) return;
  const n = parseInt(t.value.replace(/[^\d]/g, ''), 10);
  const v = Number.isFinite(n) ? Math.min(n, 1e12).toLocaleString('ko-KR') : '';
  if (v !== t.value) { const atEnd = t.selectionStart === t.value.length; t.value = v; if (atEnd) t.setSelectionRange(v.length, v.length); }
});

/* ---------------- 시험 ---------------- */
// 자주 치는 시험 일정 묶음 (누르면 회차가 한 번에 들어감) — 2027년 공고 기준, 접수 전 공식 사이트에서 꼭 확인
const EXAM_PRESETS = [
  { id: 'gisa27', name: '기사·산업기사 (2027)', note: '필기·실기 1~3회 · 시험일은 기간 중 하루(CBT) · 큐넷에서 확인', sessions: [
    ['필기 1회', '2027-02-12', '2027-03-02', '2027-01-18', '2027-01-21', '2027-03-10'],
    ['실기 1회', '2027-04-17', '2027-05-04', '2027-03-22', '2027-03-25', '2027-06-04'],
    ['필기 2회', '2027-05-07', '2027-05-26', '2027-04-12', '2027-04-15', '2027-06-02'],
    ['실기 2회', '2027-07-10', '2027-07-28', '2027-06-15', '2027-06-18', '2027-09-03'],
    ['필기 3회', '2027-08-13', '2027-09-01', '2027-07-20', '2027-07-23', '2027-09-08'],
    ['실기 3회', '2027-10-30', '2027-11-19', '2027-09-21', '2027-09-24', '2027-12-24'],
  ] },
  { id: 'hanguksa27', name: '한국사능력검정 (2027)', note: '제82~86회 · 국사편찬위원회에서 확인', sessions: [
    ['제82회', '2027-02-13', '', '2027-01-12', '2027-01-19', '2027-02-26'],
    ['제83회', '2027-05-23', '', '2027-04-20', '2027-04-27', '2027-06-04'],
    ['제84회', '2027-08-07', '', '2027-07-06', '2027-07-13', '2027-08-20'],
    ['제85회', '2027-10-16', '', '2027-09-06', '2027-09-13', '2027-10-29'],
    ['제86회', '2027-11-27', '', '2027-11-02', '2027-11-09', '2027-12-10'],
  ] },
];
const sesEnd = (v) => v.dateTo && v.dateTo > v.date ? v.dateTo : v.date;
const sesRange = (v) => (v.date ? (sesEnd(v) !== v.date ? `${shortD(v.date)}~${shortD(sesEnd(v))}` : shortD(v.date)) : '날짜 미정');
// 다른 시험과 시험 날짜가 겹치는 회차 찾기 (친 시험·지난 회차는 빼고)
// 겹치는 시험 이름만 (중복 없이)
function sesClashNames(examId, v, pool) {
  if (!v.date) return [];
  const a = v.date, b = sesEnd(v), out = [];
  for (const x of pool) {
    if (x.id === examId || x.done || out.includes(x.name)) continue;
    if (x.sessions.some((w) => w.date && w.date <= b && sesEnd(w) >= a && sesEnd(w) >= todayKey())) out.push(x.name);
  }
  return out;
}
// 겹침 상자: 회차만 보이고, ▸ 누르면 어떤 시험과 겹치는지
function clashBox(x, clash) {
  const rows = clash.map(([v]) => [v, sesClashNames(x.id, v, data.exams)]).filter(([, n]) => n.length);
  if (!rows.length) return '';
  return `<details class="ex-clash" data-clash-of="${esc(x.id)}"${exClashDetail.has(x.id) ? ' open' : ''}>
    <summary><b>⚠ 날짜 겹침</b> <span>${rows.map(([v]) => esc(v.label || '회차')).join(' · ')}</span></summary>
    <ul>${rows.map(([v, n]) => `<li><b>${esc(v.label || '회차')}</b> <small>${mdRange(v.date, v.dateTo)}</small> ↔ ${n.map(esc).join(', ')}</li>`).join('')}</ul>
  </details>`;
}
function sesClashes(examId, v, pool) {
  if (!v.date) return [];
  const a = v.date, b = sesEnd(v), out = [];
  for (const x of pool) {
    if (x.id === examId || x.done) continue;
    for (const w of x.sessions) if (w.date && w.date <= b && sesEnd(w) >= a && sesEnd(w) >= todayKey()) out.push(`${x.name} ${w.label || ''}`.trim() + ` (${sesRange(w)})`);
  }
  return out;
}
// 다음(가장 가까운) 회차: 응시로 고른 회차 > 오늘 이후 회차
function examNext(x) {
  const ss = x.sessions.filter((v) => v.date).sort((a, b) => a.date.localeCompare(b.date));
  const today = todayKey();
  return ss.find((v) => v.pick && sesEnd(v) >= today) || ss.find((v) => sesEnd(v) >= today) || ss.find((v) => v.pick) || null;
}
const dLabel = (k) => { const n = dayDiff(todayKey(), k); return n === 0 ? 'D-day' : n > 0 ? `D-${n}` : `D+${-n}`; };
// "3개월", "2~3개월", "6주", "45일", "1.5달" → 날짜 수 (범위면 큰 쪽)
// 유효기간: '2년', '6개월', '평생' → 합격일(없으면 친 시험의 마지막 발표일/시험일)부터 계산
function examPassBase(x) {
  if (x.passDate) return x.passDate;
  if (!x.done) return '';
  const past = x.sessions.filter((v) => v.date && v.date <= todayKey()).sort((a, b) => (b.result || b.date).localeCompare(a.result || a.date))[0];
  return past ? (past.result || sesEnd(past)) : '';
}
function examExpiry(x) {
  const t = x.validFor || '';
  if (!t || /평생|영구|무기한|없음/.test(t)) return null;
  const n = Math.max(...((t.match(/\d+(?:\.\d+)?/g) || ['0']).map(Number))); if (!n) return null;
  const base = examPassBase(x); if (!base) return { base: '', until: '' };
  const d = dparse(base);
  if (/년/.test(t)) d.setFullYear(d.getFullYear() + Math.floor(n), d.getMonth() + Math.round((n % 1) * 12));
  else if (/개월|달|월/.test(t)) d.setMonth(d.getMonth() + Math.round(n));
  else if (/주/.test(t)) d.setDate(d.getDate() + Math.round(n * 7));
  else d.setDate(d.getDate() + Math.round(n));
  d.setDate(d.getDate() - 1);
  return { base, until: dkey(d.getFullYear(), d.getMonth() + 1, d.getDate()) };
}
function validInfo(x) {   // 카드에 보일 유효기간 글
  const t = x.validFor || ''; if (!t) return null;
  if (/평생|영구|무기한|없음/.test(t)) return { text: '평생 인정', cls: '', tag: x.done ? '평생 유효' : '' };
  const e = examExpiry(x); if (!e) return { text: esc(t), cls: '', tag: '' };
  if (!e.until) return { text: `${esc(t)} <small>· 합격하면 언제까지인지 알려 줘요</small>`, cls: '', tag: '' };
  const left = dayDiff(todayKey(), e.until);
  const cls = left < 0 ? 'gone' : left <= 90 ? 'soon' : '';
  const tail = left < 0 ? '<em class="v-badge gone">만료됨</em>' : left <= 90 ? `<em class="v-badge soon">D-${left}</em>` : `<em class="v-badge">${left >= 365 ? `${Math.floor(left / 365)}년 ${Math.floor((left % 365) / 30)}개월 남음` : `${Math.floor(left / 30)}개월 남음`}</em>`;
  return { text: `${esc(t)} · <b>${shortD(e.until)}까지</b> ${tail}`, cls, tag: left < 0 ? '유효 만료' : left <= 90 ? `유효 만료 D-${left}` : `유효 ~${shortD(e.until)}` };
}
// 늦게 따기: 필요한 때(needBy)에서 유효기간만큼 거꾸로 → 이때 이후에 보면 필요할 때까지 유효
function validMonths(t) {
  if (!t || /평생|영구|무기한|없음/.test(t)) return 0;
  const n = Math.max(...((t.match(/\d+(?:\.\d+)?/g) || ['0']).map(Number)));
  return /년/.test(t) ? Math.round(n * 12) : /개월|달|월/.test(t) ? Math.round(n) : 0;
}
function lateFrom(x) {
  const m = validMonths(x.validFor); if (!x.needBy || !m) return '';
  const [y, mo] = x.needBy.split('-').map(Number), k = y * 12 + mo - 1 - m;
  return `${Math.floor(k / 12)}.${(k % 12) + 1}`;
}
function lateTip(x) {
  const lf = lateFrom(x), nb = x.needBy ? x.needBy.replace('-', '.').replace(/\.0/, '.') : '';
  return lf ? `${lf} 이후에 보면 ${nb}까지 유효` : nb ? `${nb}에 필요` : '유효기간이 짧아서 필요할 때쯤 따기';
}
// 일정이 없는 이유를 짧게: 상시 시험 / 지난 일정만 / 발표 전
function noSesLabel(x) {
  if (/상시/.test(x.memo || '')) return '상시 시험 · 원하는 날 접수';
  if (x.sessions.length) return '남은 일정 없음';
  return '일정 발표 전 · 나오면 고치기에서 추가';
}
function studyDays(t) {
  if (!t) return 0;
  const nums = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number); if (!nums.length) return 0;
  const n = Math.max(...nums);
  if (/주/.test(t)) return Math.round(n * 7);
  if (/일/.test(t) && !/개월|달|월/.test(t)) return Math.round(n);
  if (/년/.test(t)) return Math.round(n * 365);
  return Math.round(n * 30.4);
}
function examCard(x) {
  const nx = examNext(x), today = todayKey();
  const cost = (x.fee || 0) + (x.academy || 0) + (x.etcCost || 0);
  const study = '';
  // 평균 공부 기간 → 다음 시험까지 거꾸로 세서 언제 시작하면 되는지
  const avgDays = studyDays(x.studyAvg);
  let startHint = '';
  if (avgDays && nx?.date && !x.done) {
    const d = dparse(nx.date); d.setDate(d.getDate() - avgDays);
    const k = dkey(d.getFullYear(), d.getMonth() + 1, d.getDate());
    startHint = k <= today ? '<em class="sh late">지금 시작해야 해요</em>' : `<em class="sh">${shortD(k)}쯤 시작 (${dLabel(k)})</em>`;
  }
  let studyPct = null;
  if (x.studyFrom && x.studyTo && !x.done) { const all = dayDiff(x.studyFrom, x.studyTo) + 1; studyPct = Math.min(100, Math.max(0, Math.round(((dayDiff(x.studyFrom, today) + 1) / all) * 100))); }
  const ses = x.sessions.slice().sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const regOpen = !x.done && x.sessions.find((v) => v.regFrom && v.regTo && v.regFrom <= today && today <= v.regTo);
  const regSoon = !x.done && !regOpen && x.sessions.filter((v) => v.regFrom && v.regFrom > today).sort((a, b) => a.regFrom.localeCompare(b.regFrom))[0];
  const clash = x.done ? [] : ses.filter((v) => sesEnd(v) >= today).map((v) => [v, sesClashes(x.id, v, data.exams)]).filter(([, c]) => c.length);
  const open = exOpen.has(x.id);
  const vInfo = validInfo(x);
  if (!open) {
    // 접힌 카드: 한 줄로 짧게
    const dd = !x.done && nx ? (nx.date <= today ? '시험 기간' : dLabel(nx.date)) : '';
    return `<article class="exam mini${x.done ? ' done' : ''}" draggable="true" data-exam="${esc(x.id)}" title="두 번 누르면 일정이 펼쳐져요">
      <input type="checkbox" class="mini-chk" data-ex-done ${x.done ? 'checked' : ''} aria-label="${esc(x.name)} 친 시험" title="친 시험이면 체크">
      <b class="mini-name">${esc(x.name)}</b>${x.cat && !exTab ? `<span class="ex-cat">${esc(x.cat)}</span>` : ''}
      <span class="mini-next">${nx ? `${esc(nx.label || '')} ${sesRange(nx)}` : `<span class="na">${noSesLabel(x)}</span>`}</span>
      ${regOpen ? '<em class="mini-tag open">접수 중</em>' : regSoon ? `<em class="mini-tag">접수 ${md(regSoon.regFrom)}~</em>` : ''}
      ${x.late && !x.done ? `<em class="mini-tag late" title="${esc(lateTip(x))}">⏳ 늦게 따기${lateFrom(x) ? ` · ${lateFrom(x)}~` : ''}</em>` : ''}
      ${vInfo && vInfo.tag ? `<em class="mini-tag valid ${vInfo.cls}" title="유효기간 ${esc(x.validFor)}">${vInfo.tag}</em>` : ''}
      ${x.studyAvg && !x.done ? `<em class="mini-tag study" title="평균 공부 기간">📚 ${esc(x.studyAvg)}</em>` : ''}
      ${clash.length ? `<button type="button" class="mini-tag warn" data-ex-clash aria-expanded="${exClashOpen.has(x.id)}" title="누르면 어떤 시험과 겹치는지 보여요">⚠ 날짜 겹침</button>` : ''}
      ${dd ? `<b class="ex-d ${dayDiff(today, nx.date) <= 14 ? 'soon' : ''}">${dd}</b>` : ''}
      <span class="mini-btns"><button type="button" class="btn small" data-ex-toggle aria-expanded="false" aria-label="${esc(x.name)} 일정 보기">▾</button><button type="button" class="btn small" data-ex-open>고치기</button></span>
      ${clash.length && exClashOpen.has(x.id) ? clashBox(x, clash).replace('class="ex-clash"', 'class="ex-clash mini-clash"') : ''}
    </article>`;
  }
  return `<article class="exam${x.done ? ' done' : ''}${open ? ' open' : ''}" draggable="true" data-exam="${esc(x.id)}" title="${open ? '' : '두 번 누르면 일정이 펼쳐져요'}">
    <div class="ex-top">
      <label class="ex-done" title="친 시험이면 체크"><input type="checkbox" data-ex-done ${x.done ? 'checked' : ''} aria-label="${esc(x.name)} 친 시험"><span>${x.done ? '친 시험' : '준비 중'}</span></label>
      ${!x.done && nx ? `<b class="ex-d ${dayDiff(today, nx.date) <= 14 ? 'soon' : ''}">${nx.date <= today ? '시험 기간' : dLabel(nx.date)}</b>` : ''}
      <span class="mini-btns ex-topbtns"><button type="button" class="btn small" data-ex-toggle aria-expanded="true" aria-label="${esc(x.name)} 접기" title="접기">▴</button><button type="button" class="btn small" data-ex-open>고치기</button></span>
    </div>
    <h3 class="ex-name">${esc(x.name)}${x.cat && !exTab ? `<span class="ex-cat">📁 ${esc(x.cat)}</span>` : ''}</h3>
    ${nx ? `<p class="ex-next">${x.done ? '시험일' : '다음 시험'} <b>${esc(nx.label || '')} ${sesRange(nx)}</b></p>` : ''}
    ${regOpen ? `<p class="ex-alert open">접수 중 · ${esc(regOpen.label || '')} ${shortD(regOpen.regTo)}까지</p>` : regSoon ? `<p class="ex-alert">${esc(regSoon.label || '')} 접수 ${shortD(regSoon.regFrom)}~${regSoon.regTo ? shortD(regSoon.regTo) : ''}</p>` : ''}
    ${open ? `<div class="ex-more">
    <dl class="ex-facts">
      ${vInfo ? `<div><dt>유효기간</dt><dd>${vInfo.text}</dd></div>` : ''}
      ${x.late && !x.done ? `<div><dt>⏳ 늦게 따기</dt><dd>${esc(lateTip(x))}</dd></div>` : ''}
      ${x.studyAvg ? `<div><dt>공부 기간</dt><dd>평균 ${esc(x.studyAvg)}${startHint}</dd></div>` : ''}
      ${study ? `<div><dt>공부 기간</dt><dd>${study}${studyPct != null ? `<i class="t-bar"><i style="width:${studyPct}%"></i></i>` : ''}</dd></div>` : ''}
      ${cost ? `<div><dt>드는 돈</dt><dd>${won(cost)}<small>${[x.fee ? `응시료 ${wonShort(x.fee)}` : '', x.academy ? `학원 ${wonShort(x.academy)}` : '', x.etcCost ? `기타 ${wonShort(x.etcCost)}` : ''].filter(Boolean).join(' · ')}</small></dd></div>` : ''}
    </dl>
    ${ses.length ? sesTable(x, ses) : '<p class="money-empty">아직 일정이 없어요. [고치기]에서 회차를 넣어 주세요.</p>'}
    ${x.extras.filter((e) => e.label || e.value).length ? `<ul class="ex-extra">${x.extras.filter((e) => e.label || e.value).map((e) => `<li><span>${esc(e.label)}</span>${esc(e.value)}</li>`).join('')}</ul>` : ''}
    ${x.memo ? `<p class="ex-memo">${esc(x.memo)}</p>` : ''}
    </div>` : ''}
    ${clash.length ? clashBox(x, clash) : ''}
  </article>`;
}
/* 회차 일정 표: 회차 | 접수 | 시험 | 발표 — 지난 회차는 흐리게, 다음 회차는 강조 */
const md = (k) => { const [, m, d] = k.split('-').map(Number); return `${m}.${d}`; };
const mdRange = (a, b) => (!a ? '' : b && b !== a ? `${md(a)}~${md(b)}` : md(a));
const mdShort = (a, b) => {   // 1.18~21 처럼 같은 달이면 뒤 달 생략
  if (!a) return ''; if (!b || b === a) return md(a);
  const [, m1] = a.split('-').map(Number), [, m2, d2] = b.split('-').map(Number);
  return m1 === m2 ? `${md(a)}~${d2}` : `${md(a)}~${md(b)}`;
};
// 회차 묶기: "필기 1회"·"실기 1회" → 1회 한 줄 (필기 | 실기). 필기/실기가 없으면 회차 하나씩
function examRounds(ses) {
  const map = new Map();
  for (const v of ses) {
    const lab = v.label || '';
    const kind = /필기/.test(lab) ? 'w' : /실기/.test(lab) ? 'p' : 'o';
    const num = (lab.match(/(\d+)\s*회/) || [])[1];
    const key = kind === 'o' ? 'o:' + v.id : 'n:' + (num || lab.replace(/필기|실기/g, '').trim());
    if (!map.has(key)) map.set(key, { key, name: kind === 'o' ? lab || '회차' : (num ? `${num}회` : lab.replace(/필기|실기/g, '').trim() || '회차'), w: null, p: null, o: null });
    map.get(key)[kind] = v;
  }
  const rounds = [...map.values()];
  const first = (r) => [r.w, r.p, r.o].filter(Boolean).map((v) => v.regFrom || v.date || '9999').sort()[0];
  const last = (r) => [r.w, r.p, r.o].filter(Boolean).map((v) => v.result || sesEnd(v) || v.date || '').sort().pop() || '';
  rounds.sort((a, b) => first(a).localeCompare(first(b)));
  for (const r of rounds) { r.first = first(r); r.last = last(r); r.pick = [r.w, r.p, r.o].some((v) => v?.pick); }
  return rounds;
}
const exShowAll = new Set(), exOpen = new Set();
function sesTable(x, ses) {
  const today = todayKey(), rounds = examRounds(ses);
  if (!rounds.length) return '';
  const wp = rounds.some((r) => r.w || r.p);
  // 가장 가까운(아직 안 끝난) 회차 하나만 기본으로 — 응시 고른 회차가 있으면 그것
  const cur = (!x.done && (rounds.find((r) => r.pick && r.last >= today) || rounds.find((r) => r.last >= today))) || null;
  const all = true;
  const list = all ? rounds : [cur];
  const cell = (v, k) => {
    if (!v) return '<td class="na">–</td>';
    const val = k === 'reg' ? mdShort(v.regFrom, v.regTo) : k === 'date' ? mdShort(v.date, sesEnd(v)) : v.result ? md(v.result) : '';
    const open = k === 'reg' && v.regFrom && v.regTo && v.regFrom <= today && today <= v.regTo;
    const past = k === 'reg' ? v.regTo && v.regTo < today : k === 'date' ? v.date && sesEnd(v) < today : v.result && v.result < today;
    return `<td class="${k === 'date' ? 'exam-day' : ''}${open ? ' open' : ''}${past ? ' gone' : ''}">${val || '<span class="na">–</span>'}${open ? '<em class="tag open">접수 중</em>' : ''}</td>`;
  };
  const rowHtml = (r) => `<tr class="${r.last && r.last < today ? 'past' : ''}${r === cur ? ' next' : ''}">
      <th scope="row">${esc(r.name)}${r.pick ? '<em class="tag pick">응시</em>' : r === cur ? '<em class="tag">다음</em>' : ''}</th>
      ${wp ? cell(r.w, 'reg') + cell(r.w, 'date') + cell(r.w, 'res') + cell(r.p, 'reg') + cell(r.p, 'date') + cell(r.p, 'res') : cell(r.o, 'reg') + cell(r.o, 'date') + cell(r.o, 'res')}</tr>`;
  const head = wp
    ? `<tr class="grp"><th rowspan="2" scope="col">회차</th><th colspan="3" scope="colgroup" class="g-w">필기</th><th colspan="3" scope="colgroup" class="g-p">실기</th></tr><tr><th scope="col" class="g-w">접수</th><th scope="col">시험</th><th scope="col">발표</th><th scope="col" class="g-p">접수</th><th scope="col">시험</th><th scope="col">발표</th></tr>`
    : `<tr><th scope="col">회차</th><th scope="col">접수</th><th scope="col">시험</th><th scope="col">발표</th></tr>`;
  const years = [...new Set(ses.filter((v) => v.date).map((v) => v.date.slice(0, 4)))];
  return `<div class="ses-table-wrap"><table class="ses-table${wp ? ' wp' : ''}"><caption>${years.length === 1 ? years[0] + '년 ' : ''}시험 일정</caption>
    <thead>${head}</thead><tbody>${list.map(rowHtml).join('')}</tbody></table>
</div>`;
}
// 다가오는 일정: 모든 시험의 접수 시작·마감, 시험, 발표를 날짜순으로
function examAgenda() {
  const today = todayKey(), ev = [];
  for (const x of examsInTab()) {
    if (x.done) continue;
    for (const v of x.sessions) {
      const nm = `${x.name} ${v.label || ''}`.trim();
      if (v.regFrom || v.regTo) ev.push({ d: v.regFrom || v.regTo, d2: v.regTo && v.regTo !== v.regFrom ? v.regTo : '', t: '접수', nm, kind: 'reg', e: x.id });
      if (v.date) ev.push({ d: v.date, d2: sesEnd(v), t: '시험', nm, kind: 'exam', e: x.id, pick: v.pick });
      if (v.result) ev.push({ d: v.result, t: '발표', nm, kind: 'result', e: x.id });
    }
  }
  // 같은 시험은 가장 가까운 접수 하나, 시험 하나만
  const seen = new Set();
  const up = ev.filter((v) => (v.d2 || v.d) >= today).sort((a, b) => a.d.localeCompare(b.d) || a.nm.localeCompare(b.nm)).filter((v) => v.kind !== 'result' && !seen.has(v.e + v.kind) && seen.add(v.e + v.kind));
  if (!up.length) return '<p class="money-empty" style="padding:0 16px 12px">다가오는 시험 일정이 없어요.</p>';
  const shown = up.slice(0, 8);
  return `<section class="agenda" aria-label="다가오는 시험 일정"><ol>${shown.map((v) => {
    const n = dayDiff(today, v.d), dl = v.d <= today ? (v.d2 ? (v.kind === 'reg' ? '접수 중' : '진행 중') : '오늘') : `D-${n}`;
    return `<li class="k-${v.kind}${n <= 7 ? ' soon' : ''}"><button type="button" data-ex-go="${esc(v.e)}"><span class="ag-date">${shortD(v.d)}${v.d2 && v.d2 !== v.d ? `~${v.d2.slice(5, 7) === v.d.slice(5, 7) ? Number(v.d2.slice(8)) : md(v.d2)}` : ''}</span><b class="ag-d">${dl}</b><span class="ag-kind">${v.t}</span><span class="ag-name">${esc(v.nm)}${v.pick ? ' · 응시' : ''}</span></button></li>`;
  }).join('')}</ol>${up.length > shown.length ? `<p class="ag-more">그 뒤로 ${up.length - shown.length}개 더 있어요</p>` : ''}</section>`;
}
/* 시험 달력: ▶ 누르면 펼쳐지고 다시 누르면 접힘 */
let ecMonth = NOW_MK, ecPick = null;
function examEvents() {
  const ev = [];
  for (const x of examsInTab()) {
    const vi = x.done ? examExpiry(x) : null;
    if (vi && vi.until) ev.push({ a: vi.until, b: vi.until, kind: 'valid', t: '만료', nm: `${x.name} 유효기간`, x });
    if (x.done) continue;
    for (const v of x.sessions) {
      const nm = `${x.name} ${v.label || ''}`.trim();
      if (v.regFrom || v.regTo) ev.push({ a: v.regFrom || v.regTo, b: v.regTo || v.regFrom, kind: 'reg', t: '접수', nm, x });
      if (v.date) ev.push({ a: v.date, b: sesEnd(v), kind: 'exam', t: '시험', nm, x, pick: v.pick });
      if (v.result) ev.push({ a: v.result, b: v.result, kind: 'result', t: '발표', nm, x });
    }
  }
  return ev;
}
function renderExamCal() {
  if (!$('exam-cal').open) return;
  const y = Math.floor(ecMonth / 12), m = (ecMonth % 12) + 1, days = dim(y, m);
  $('ec-title').textContent = `${y}년 ${m}월`;
  const first = new Date(y, m - 1, 1).getDay(), today = todayKey(), ev = examEvents();
  const order = { exam: 0, reg: 1, result: 2 };
  let cells = ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => `<div class="ec-dow${i === 0 ? ' sun' : i === 6 ? ' sat' : ''}">${d}</div>`).join('');
  for (let i = 0; i < first; i++) cells += '<div class="ec-cell blank"></div>';
  for (let d = 1; d <= days; d++) {
    const k = dkey(y, m, d), wd = (first + d - 1) % 7;
    const es = ev.filter((e) => e.a <= k && k <= e.b).sort((p, q) => order[p.kind] - order[q.kind]);
    const chips = es.slice(0, 3).map((e) => `<span class="ec-chip k-${e.kind}${e.a === k ? ' start' : ''}" title="${esc(e.t + ' · ' + e.nm)}"><i></i>${e.a === k || d === 1 || wd === 0 ? esc(e.x.name) : ''}</span>`).join('');
    cells += `<button type="button" class="ec-cell${k === today ? ' today' : ''}${ecPick === k ? ' on' : ''}${wd === 0 ? ' sun' : wd === 6 ? ' sat' : ''}${es.length ? ' has' : ''}" data-ec="${k}" aria-label="${m}월 ${d}일${es.length ? ', 일정 ' + es.length + '개' : ''}"><span class="ec-n">${d}</span>${chips}${es.length > 3 ? `<span class="ec-moreN">+${es.length - 3}</span>` : ''}</button>`;
  }
  $('ec-grid').innerHTML = cells;
  const pk = ecPick && ecPick.slice(0, 7) === mkStr(ecMonth) ? ecPick : null;
  if (pk) {
    const es = ev.filter((e) => e.a <= pk && pk <= e.b).sort((p, q) => order[p.kind] - order[q.kind]);
    $('ec-day').innerHTML = `<b>${shortD(pk)}</b>` + (es.length ? `<ul>${es.map((e) => `<li class="k-${e.kind}"><em>${e.t}</em>${esc(e.nm)}${e.pick ? ' · 응시' : ''}<small>${e.a === e.b ? shortD(e.a) : `${shortD(e.a)} ~ ${shortD(e.b)}`}</small></li>`).join('')}</ul>` : '<p>이 날은 시험 일정이 없어요.</p>');
  } else $('ec-day').innerHTML = '';
  // 이 달의 일정 (다가오는 일정처럼 한 줄씩)
  const mStart = dkey(y, m, 1), mEnd = dkey(y, m, days);
  const inMonth = ev.filter((e) => e.a <= mEnd && e.b >= mStart).sort((p, q) => p.a.localeCompare(q.a) || order[p.kind] - order[q.kind]);
  $('ec-list').innerHTML = inMonth.length ? `<h4>${m}월 일정</h4><ol class="agenda-list">${inMonth.map((e) => {
    const n = dayDiff(today, e.a), dl = e.b < today ? '지남' : e.a <= today ? (e.kind === 'reg' ? '접수 중' : '진행 중') : `D-${n}`;
    const rng = e.a === e.b ? shortD(e.a) : `${shortD(e.a)}~${e.b.slice(5, 7) === e.a.slice(5, 7) ? Number(e.b.slice(8)) : md(e.b)}`;
    return `<li class="k-${e.kind}${e.b < today ? ' gone' : ''}"><button type="button" data-ex-go="${esc(e.x.id)}"><span class="ag-date">${rng}</span><b class="ag-d">${dl}</b><span class="ag-kind">${e.t}</span><span class="ag-name">${esc(e.nm)}${e.pick ? ' · 응시' : ''}</span></button></li>`;
  }).join('')}</ol>` : `<p class="ec-hint">${m}월에는 시험 일정이 없어요.</p>`;
}
try { $('exam-cal').open = localStorage.getItem('myyear-exam-cal') === '1'; } catch {}
$('exam-cal').addEventListener('toggle', () => { try { localStorage.setItem('myyear-exam-cal', $('exam-cal').open ? '1' : '0'); } catch {} renderExamCal(); });
$('ec-prev').addEventListener('click', () => { ecMonth--; renderExamCal(); });
$('ec-next').addEventListener('click', () => { ecMonth++; renderExamCal(); });
$('ec-today').addEventListener('click', () => { ecMonth = NOW_MK; ecPick = todayKey(); renderExamCal(); });
$('ec-list').addEventListener('click', (e) => { const b = e.target.closest('[data-ex-go]'); if (!b) return; exOpen.add(b.dataset.exGo); renderExams(); document.querySelector(`[data-exam="${CSS.escape(b.dataset.exGo)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
$('ec-grid').addEventListener('click', (e) => { const c = e.target.closest('[data-ec]'); if (!c) return; ecPick = c.dataset.ec; renderExamCal(); });
/* 시험 분류 탭: 파일 폴더처럼 모아 보기 */
const exClashOpen = new Set(), exClashDetail = new Set();
let exGroupBy = 'cat'; try { exGroupBy = localStorage.getItem('myyear-exam-groupby') === 'valid' ? 'valid' : 'cat'; } catch {}
let exGFold = new Set(); try { exGFold = new Set(JSON.parse(localStorage.getItem('myyear-exam-gfold') || '[]')); } catch {}
let exTab = ''; try { exTab = localStorage.getItem('myyear-exam-tab') || ''; } catch {}
const UNCAT = '\u0000미분류';
function examCats() {
  const cats = [...(data.examCats || [])];
  for (const x of data.exams || []) if (x.cat && !cats.includes(x.cat)) cats.push(x.cat);
  return cats;
}
function examsInTab() {
  const list = data.exams || [];
  if (!exTab) return list;
  if (exTab === UNCAT) return list.filter((x) => !x.cat);
  return list.filter((x) => x.cat === exTab);
}
function setExTab(t) { exTab = t; try { localStorage.setItem('myyear-exam-tab', t); } catch {} renderExams(); }
function renderExamTabs() {
  const cats = examCats(), all = data.exams || [];
  if (exTab && exTab !== UNCAT && !cats.includes(exTab)) exTab = '';
  const unc = all.filter((x) => !x.cat).length;
  if (exTab === UNCAT && !unc) exTab = '';
  const tab = (key, label, n, edit) => `<div class="xt${exTab === key ? ' on' : ''}" data-xt="${esc(key)}"><button type="button" class="xt-name" role="tab" aria-selected="${exTab === key}" data-xt-go="${esc(key)}">${key && key !== UNCAT ? '<span class="xt-ico" aria-hidden="true">📁</span>' : ''}${esc(label)}<small>${n}</small></button>${edit && exTab === key ? `<button type="button" class="xt-x" data-xt-ren aria-label="${esc(label)} 이름 바꾸기" title="이름 바꾸기">✎</button><button type="button" class="xt-x" data-xt-del aria-label="${esc(label)} 분류 지우기" title="분류 지우기">×</button>` : ''}</div>`;
  $('exam-tabs').innerHTML = `<div class="xt-list" role="tablist" aria-label="시험 분류">${tab('', '전체', all.length)}${cats.map((c) => tab(c, c, all.filter((x) => x.cat === c).length, true)).join('')}${unc && cats.length ? tab(UNCAT, '미분류', unc) : ''}<button type="button" class="xt-add" data-xt-add title="분류 추가">＋ 분류</button></div>`;
}
/* 연도별 시험 한눈에: 가로 1~12월 · 세로 연도, 시험 날짜를 막대로 */
const EX_COLORS = ['#2340E8', '#E5487D', '#10A37F', '#F06A2C', '#7A4FE0', '#0EA5C6', '#C08A00', '#6B7280'];
// 내가 직접 넣는 '언제 어떤 시험을 볼지' 계획 (달 단위)
function examYearsShown() {
  const ys = new Set(data.examYears || []);
  ys.add(THIS_YEAR);
  for (const p of data.examPlan || []) for (let y = +p.from.slice(0, 4); y <= +p.to.slice(0, 4); y++) ys.add(y);
  return [...ys].sort((a, b) => a - b);
}
let xyPick = null;
function renderExamYears() {
  if (!$('exam-years-box').open) return;
  const plan = data.examPlan || [], ys = examYearsShown();
  let html = '<div class="xy-head" aria-hidden="true"><span></span><div class="xy-months">' + MONTHS.map((m) => `<span class="${m === THIS_MONTH ? 'now' : ''}">${m}<small>월</small></span>`).join('') + '</div></div>';
  const tw = ($('exam-years').clientWidth || 1000) - 58, mw = Math.max(30, Math.max(680, tw) / 12);
  for (const y of ys) {
    const segs = [];
    for (const p of plan) {
      const ya = +p.from.slice(0, 4), yb = +p.to.slice(0, 4); if (y < ya || y > yb) continue;
      const s0 = ya < y ? 0 : +p.from.slice(5) - 1, e0 = yb > y ? 12 : +p.to.slice(5);
      segs.push({ p, s: s0, e: e0 });
    }
    for (const g of segs) { const need = (textPx(g.p.text) * 1.1 + 16) / mw; g.inside = need <= g.e - g.s; g.vs = g.s; g.ve = g.inside ? g.e : Math.min(12.5, g.e + need); }
    segs.sort((p, q) => p.vs - q.vs);
    const lanes = [];
    for (const g of segs) { let l = lanes.findIndex((end) => end <= g.vs + 0.02); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = g.ve; g.lane = l; }
    const bars = segs.map((g) => `<button type="button" class="xp-bar${g.inside ? ' in' : ''}${xyPick === g.p.id ? ' on' : ''}" data-xp="${esc(g.p.id)}" style="left:${(g.s / 12) * 100}%;width:${((g.e - g.s) / 12) * 100}%;top:${6 + g.lane * 28}px;--c:${g.p.color}" title="${esc(g.p.text)} · ${mkLabel(strMk(g.p.from))}${g.p.to !== g.p.from ? '~' + mkLabel(strMk(g.p.to)) : ''}"><span>${esc(g.p.text)}</span></button>`).join('');
    const isNow = y === THIS_YEAR;
    html += `<div class="xy-row${isNow ? ' now' : ''}"><div class="xy-year"><b>${y}</b>${!segs.length && (data.examYears || []).includes(y) ? `<button type="button" class="xy-del" data-xy-del="${y}" aria-label="${y}년 줄 빼기" title="줄 빼기">×</button>` : ''}</div>
      <div class="xy-track" style="height:${Math.max(40, 12 + lanes.length * 28)}px">${MONTHS.map((m) => `<span class="xy-cell${isNow && m === THIS_MONTH ? ' now' : ''}" style="left:${((m - 1) / 12) * 100}%"></span>`).join('')}${bars}${segs.length ? '' : '<span class="xy-empty">위에서 볼 시험을 넣어 보세요</span>'}</div></div>`;
  }
  $('exam-years').innerHTML = html;
  const p = plan.find((v) => v.id === xyPick);
  const ex = p && (data.exams || []).find((x) => x.name === p.text);
  $('xp-sel').innerHTML = p ? `<i style="background:${p.color}"></i><b>${esc(p.text)}</b><span>${mkLabel(strMk(p.from))}${p.to !== p.from ? ' ~ ' + mkLabel(strMk(p.to)) : ''}</span>${ex ? `<button type="button" class="btn small" data-xp-card="${esc(ex.id)}">시험 카드 보기</button>` : ''}<button type="button" class="btn small danger ghost" data-xp-del="${esc(p.id)}">지우기</button>` : '';
  $('xp-sel').hidden = !p;
  $('xp-names').innerHTML = (data.exams || []).map((x) => `<option value="${esc(x.name)}"></option>`).join('');
}
$('exam-years-box').addEventListener('toggle', () => { try { localStorage.setItem('myyear-exam-years', $('exam-years-box').open ? '1' : '0'); } catch {} renderExamYears(); });
try { const v = localStorage.getItem('myyear-exam-years'); if (v !== null) $('exam-years-box').open = v === '1'; } catch {}
/* 연도별 시험 한눈에: 막대를 마우스로 끌어서 다른 달·연도로 옮기기 */
let xdrag = null, xSuppress = false;
function xyPoint(x, y) {
  const row = document.elementsFromPoint(x, y).map((el) => el.closest?.('.xy-row')).find(Boolean); if (!row) return null;
  const tr = row.querySelector('.xy-track').getBoundingClientRect();
  const m = Math.min(12, Math.max(1, Math.floor(((x - tr.left) / tr.width) * 12) + 1));
  return { y: Number(row.querySelector('.xy-year b').textContent), m };
}
$('exam-years').addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' || e.button !== 0) return;
  const bar = e.target.closest('.xp-bar'); if (!bar) return;
  const a = xyPoint(e.clientX, e.clientY); if (!a) return;
  e.preventDefault(); xdrag = { id: bar.dataset.xp, a, b: a, el: bar, x0: e.clientX };
});
document.addEventListener('pointermove', (e) => {
  if (!xdrag || e.pointerType === 'touch') return;
  const b = xyPoint(e.clientX, e.clientY); if (b) xdrag.b = b;
  if (Math.abs(e.clientX - xdrag.x0) > 4 || (b && b.y !== xdrag.a.y)) xdrag.moved = true;
  const dm = (xdrag.b.y - xdrag.a.y) * 12 + (xdrag.b.m - xdrag.a.m), p = (data.examPlan || []).find((v) => v.id === xdrag.id);
  xdrag.el.classList.toggle('dragging', !!xdrag.moved);
  xdrag.el.style.transform = `translateX(${e.clientX - xdrag.x0}px)`;
  if (p && dm) { const f = mkAdd(+p.from.slice(0, 4), +p.from.slice(5), dm), t = mkAdd(+p.to.slice(0, 4), +p.to.slice(5), dm); xdrag.el.title = `→ ${f.y}.${f.m}${p.to !== p.from ? ` ~ ${t.y}.${t.m}` : ''}`; }
});
document.addEventListener('pointerup', (e) => {
  if (!xdrag || e.pointerType === 'touch') return;
  const d = xdrag; xdrag = null; d.el.style.transform = ''; d.el.classList.remove('dragging');
  if (!d.moved) return;
  xSuppress = true; setTimeout(() => { xSuppress = false; }, 400);
  const dm = (d.b.y - d.a.y) * 12 + (d.b.m - d.a.m), p = (data.examPlan || []).find((v) => v.id === d.id);
  if (!p || !dm) { renderExams(); return; }
  const old = { from: p.from, to: p.to }, mk = (k) => { const t = mkAdd(+k.slice(0, 4), +k.slice(5), dm); return `${t.y}-${String(t.m).padStart(2, '0')}`; };
  p.from = mk(p.from); p.to = mk(p.to); commit(); renderExams();
  toast(`"${p.text}"을(를) ${p.from.replace('-', '.')}로 옮겼어요`, '되돌리기', () => { p.from = old.from; p.to = old.to; commit(); renderExams(); });
});
$('exam-years-box').addEventListener('click', (e) => { if (xSuppress && e.target.closest('.xp-bar')) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
$('exam-years-box').addEventListener('click', (e) => {
  const bar = e.target.closest('[data-xp]'); if (bar) { xyPick = xyPick === bar.dataset.xp ? null : bar.dataset.xp; renderExamYears(); return; }
  const card = e.target.closest('[data-xp-card]');
  if (card) { exOpen.add(card.dataset.xpCard); renderExams(); document.querySelector(`[data-exam="${CSS.escape(card.dataset.xpCard)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const del = e.target.closest('[data-xp-del]');
  if (del) { const i = data.examPlan.findIndex((v) => v.id === del.dataset.xpDel); if (i < 0) return; const gone = data.examPlan.splice(i, 1)[0]; xyPick = null; commit(); renderExams(); toast(`"${gone.text}"을(를) 지웠어요`, '되돌리기', () => { data.examPlan.splice(i, 0, gone); commit(); renderExams(); }); return; }
  const yd = e.target.closest('[data-xy-del]');
  if (yd) { data.examYears = (data.examYears || []).filter((y) => y !== Number(yd.dataset.xyDel)); commit(); renderExams(); return; }
  if (e.target.closest('#xy-add')) { const ys = examYearsShown(); const ny = ys[ys.length - 1] + 1; (data.examYears ||= []).push(ny); data.examYears.sort((a, b) => a - b); commit(); renderExams(); toast(`${ny}년 줄을 추가했어요`); }
});
$('xp-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('xp-text').value.trim().slice(0, 60), from = $('xp-from').value, to = $('xp-to').value || from;
  if (!text) { toast('시험 이름을 적어 주세요'); return $('xp-text').focus(); }
  if (!/^\d{4}-\d{2}$/.test(from)) { toast('언제 볼지 2027.03처럼 적어 주세요'); return $('xp-from-t').focus(); }
  if (to < from) { toast('끝이 시작보다 빨라요'); return $('xp-to-t').focus(); }
  const used = (data.examPlan || []).map((p) => p.color), same = (data.examPlan || []).find((p) => p.text === text);
  (data.examPlan ||= []).push({ id: uid(), text, from, to, color: same ? same.color : pickColor(EX_COLORS, used) });
  commit(); $('xp-text').value = ''; renderExams(); $('xp-text').focus();
});
function renderExams() {
  renderExamTabs();
  renderExamYears();
  renderExamCal();
  const list = examsInTab(); data.exams ||= [];
  const key = (x) => examNext(x)?.date || x.studyTo || '9999';
  // 유효기간 긴 것(평생) 먼저 → 3년 → 2년 → 1년 (짧을수록 나중에 따니까 아래로), 같은 유효기간 안에서는 다음 일정 순
  const vrank = (x) => { const t = x.validFor || ''; if (!t) return -1; if (/평생|영구|무기한|없음/.test(t)) return 1e6; return validMonths(t) || 0; };
  const sorted = data.examManual ? [...list] : [...list.filter((x) => !x.done).sort((a, b) => vrank(b) - vrank(a) || key(a).localeCompare(key(b))), ...list.filter((x) => x.done)];
  const cats = examCats();
  const grpHtml = (key, label, g, opt = {}) => {
    const folded = exGFold.has(key), left = g.filter((x) => !x.done).length;
    return `<section class="ex-group${folded ? ' folded' : ''}${opt.valid ? ' vgroup' : ''}" data-gk="${esc(key)}"${opt.cat != null ? ` data-xg="${esc(opt.cat)}"` : ''}>
        <div class="ex-gh"><button type="button" class="ex-gfold" data-xg-fold aria-expanded="${!folded}" aria-label="${esc(label)} ${folded ? '펼치기' : '접기'}">${folded ? '▸' : '▾'}</button>
        ${opt.cat != null ? `<button type="button" class="ex-gname" data-xg-go title="이 분류 탭으로 가기">${opt.cat === UNCAT ? '' : '📁 '}${esc(label)}</button>` : `<span class="ex-gname">${opt.icon || ''}${esc(label)}</span>`}
        <small>${g.length}개${left < g.length ? ` · 친 시험 ${g.length - left}` : ''}</small></div>
        ${folded ? '' : `<div class="ex-gbody">${g.map(examCard).join('')}</div>`}
      </section>`;
  };
  if (exGroupBy === 'valid' && list.length) {
    // 유효기간별로 묶어 보기: 평생(없음) · … · 3년 · 2년 · 1년 · 안 적음
    const vkey = (x) => { const t = x.validFor || ''; if (!t) return 99999; if (/평생|영구|무기한|없음/.test(t)) return 9999; const m = validMonths(t); return m || 99998; };
    const vlabel = (k, g) => k === 99999 ? '유효기간 안 적음' : k === 9999 ? '평생 (없음)' : k === 99998 ? '기타' : k % 12 === 0 ? `${k / 12}년` : `${k}개월`;
    // 평생이 맨 위, 그다음 긴 것부터 (3년 → 2년 → 1년), 기타·안 적음은 맨 아래
    const vord = (k) => (k === 9999 ? -1e9 : k === 99998 ? 1e9 : k === 99999 ? 2e9 : -k);
    const keys = [...new Set(sorted.map(vkey))].sort((a, b) => vord(a) - vord(b));
    $('exam-list').innerHTML = keys.map((k) => { const g = sorted.filter((x) => vkey(x) === k); return grpHtml('v:' + k, vlabel(k, g), g, { valid: true, icon: k === 99999 ? '' : k === 9999 ? '♾️ ' : '⏳ ' }); }).join('');
  } else if (!exTab && cats.length) {
    // 전체 탭: 분류별로 나눠서 보기
    const groups = [...cats.map((c) => [c, sorted.filter((x) => x.cat === c)]), [UNCAT, sorted.filter((x) => !x.cat)]].filter(([, g]) => g.length);
    $('exam-list').innerHTML = groups.map(([c, g]) => grpHtml(c, c === UNCAT ? '미분류' : c, g, { cat: c })).join('');
  } else $('exam-list').innerHTML = sorted.map(examCard).join('');
  $('exam-agenda').innerHTML = examAgenda();
  $('exam-empty').hidden = list.length > 0;
  $('exam-empty').textContent = (data.exams || []).length ? '이 분류에는 아직 시험이 없어요. [＋ 시험 추가]로 넣거나, 시험 카드를 이 탭으로 끌어다 놓으세요.' : '치고 싶은 시험을 추가해 보세요. 회차별 시험일·접수 기간, 공부 기간, 응시료·학원비, 그 밖에 필요한 내용을 적어 둘 수 있어요.';
  const left = list.filter((x) => !x.done), cost = left.reduce((a, x) => a + (x.fee || 0) + (x.academy || 0) + (x.etcCost || 0), 0);
  $('exam-sum').textContent = list.length ? `준비 중 ${left.length}개 · 친 시험 ${list.length - left.length}개${cost ? ` · 앞으로 드는 돈 ${won(cost)}` : ''}` : '';
}
// 편집 창: 고치는 동안은 사본(draft)에 적고 [저장]할 때 반영
let exDraft = null;
const EX_EXTRA_HINTS = ['목표 점수', '시험 장소', '준비물', '접수 사이트', '교재', '합격 기준'];
function openExam(id) {
  const x = id && data.exams.find((v) => v.id === id);
  exDraft = x ? JSON.parse(JSON.stringify(x)) : { id: uid(), name: '', done: false, studyFrom: '', studyTo: '', studyAvg: '', validFor: '', passDate: '', late: false, needBy: '', fee: 0, academy: 0, etcCost: 0, academyNote: '', sessions: [], extras: [], memo: '', _new: true };
  $('exam-title').textContent = x ? '시험 고치기' : '시험 추가';
  $('ex-name').value = exDraft.name; $('ex-donechk').checked = exDraft.done;
  $('ex-savg').value = exDraft.studyAvg || '';
  $('ex-valid').value = exDraft.validFor || ''; $('ex-pass').value = exDraft.passDate || '';
  $('ex-late').checked = !!exDraft.late; $('ex-needby').value = exDraft.needBy || ''; lateHint();
  if (exDraft._new && exTab && exTab !== UNCAT) exDraft.cat = exTab;
  $('ex-cat').value = exDraft.cat || '';
  $('ex-cat-list').innerHTML = examCats().map((c) => `<option value="${esc(c)}"></option>`).join('');
  $('ex-fee').value = wonInput(exDraft.fee); $('ex-academy').value = wonInput(exDraft.academy); $('ex-etc').value = wonInput(exDraft.etcCost);
  $('ex-anote').value = exDraft.academyNote; $('ex-memo').value = exDraft.memo;
  $('ex-delete').hidden = !x; $('exam-error').textContent = '';
  renderPresets(); renderExSes(); renderExExtra(); exTotal();
  $('exam-modal').hidden = false;
  setTimeout(() => { if (!x) $('ex-name').focus(); }, 30);
}
function renderPresets() {
  const others = data.exams.filter((v) => v.id !== exDraft.id && v.sessions.some((w) => w.date));
  $('ex-presets').innerHTML = EXAM_PRESETS.map((p) => `<button type="button" class="preset" data-preset="${p.id}"><b>${esc(p.name)}</b><small>${esc(p.note)}</small></button>`).join('') +
    (others.length ? `<label class="preset-copy"><span>내 다른 시험에서 일정 가져오기</span><select id="ex-copyfrom" class="pw-input"><option value="">고르세요</option>${others.map((v) => `<option value="${esc(v.id)}">${esc(v.name)} (${v.sessions.length}회차)</option>`).join('')}</select></label>` : '');
}
function addPresetSessions(list) {
  if (exDraft.sessions.length && !confirm(`지금 있는 회차 ${exDraft.sessions.length}개를 지우고 새 일정으로 바꿀까요?\n[취소]를 누르면 지금 회차 뒤에 덧붙여요.`)) {
    exDraft.sessions.push(...list);
  } else exDraft.sessions = list;
  renderExSes(); toast(`회차 ${list.length}개를 넣었어요. 접수 전에 공식 일정을 꼭 확인하세요`);
}
$('ex-presets').addEventListener('click', (e) => {
  const b = e.target.closest('[data-preset]'); if (!b) return;
  const p = EXAM_PRESETS.find((v) => v.id === b.dataset.preset); if (!p) return;
  addPresetSessions(p.sessions.map(([label, date, dateTo, regFrom, regTo, result]) => ({ id: uid(), label, date, dateTo, regFrom, regTo, result, pick: false })));
});
$('ex-presets').addEventListener('change', (e) => {
  if (e.target.id !== 'ex-copyfrom' || !e.target.value) return;
  const src = data.exams.find((v) => v.id === e.target.value); e.target.value = '';
  if (src) addPresetSessions(src.sessions.map((v) => ({ ...v, id: uid(), pick: false })));
});
function renderExSes() {
  const pool = data.exams.filter((v) => v.id !== exDraft.id);
  $('ex-ses').innerHTML = exDraft.sessions.map((v, i) => {
    const c = sesClashes(exDraft.id, v, pool);
    return `<li class="ses-row" data-i="${i}">
    <div class="ses-head"><input type="text" class="pw-input ses-label" value="${esc(v.label)}" maxlength="30" placeholder="${i + 1}회차" aria-label="회차 이름">
      <label class="ses-pick"><input type="checkbox" class="ses-pickchk" ${v.pick ? 'checked' : ''}> 이 회차 응시</label>
      <button type="button" class="ses-del" data-ses-del aria-label="${esc(v.label || i + 1 + '회차')} 지우기">×</button></div>
    <div class="ses-dates">
      <label><span>시험일</span><input type="date" class="pw-input" data-f="date" value="${v.date}"></label>
      <label><span>시험 기간 끝 <small>(여러 날이면)</small></span><input type="date" class="pw-input" data-f="dateTo" value="${v.dateTo || ''}"></label>
      <label><span>접수 시작</span><input type="date" class="pw-input" data-f="regFrom" value="${v.regFrom}"></label>
      <label><span>접수 마감</span><input type="date" class="pw-input" data-f="regTo" value="${v.regTo}"></label>
      <label><span>결과 발표</span><input type="date" class="pw-input" data-f="result" value="${v.result}"></label>
    </div>
    <p class="ses-clash" ${c.length ? '' : 'hidden'}>⚠ 날짜가 겹쳐요: ${c.map(esc).join(', ')}</p></li>`;
  }).join('');
  $('ex-ses-empty').hidden = exDraft.sessions.length > 0;
}
function updateClash(row) {
  const v = exDraft.sessions[row.dataset.i], c = sesClashes(exDraft.id, v, data.exams.filter((x) => x.id !== exDraft.id));
  const p = row.querySelector('.ses-clash'); p.hidden = !c.length; p.textContent = c.length ? `⚠ 날짜가 겹쳐요: ${c.join(', ')}` : '';
}
function renderExExtra() {
  $('ex-extra').innerHTML = exDraft.extras.map((v, i) => `<li class="extra-row" data-i="${i}"><input type="text" class="pw-input ext-label" value="${esc(v.label)}" maxlength="40" placeholder="항목" aria-label="항목 이름"><input type="text" class="pw-input ext-value" value="${esc(v.value)}" maxlength="300" placeholder="내용" aria-label="${esc(v.label || '항목')} 내용"><button type="button" class="ses-del" data-ext-del aria-label="항목 지우기">×</button></li>`).join('');
  const used = new Set(exDraft.extras.map((v) => v.label));
  $('ex-hints').innerHTML = EX_EXTRA_HINTS.filter((h) => !used.has(h)).map((h) => `<button type="button" class="chip-btn" data-ext-hint="${esc(h)}">＋ ${esc(h)}</button>`).join('') + '<button type="button" class="chip-btn" data-ext-hint="">＋ 직접 입력</button>';
}
function exTotal() {
  const t = parseWon($('ex-fee').value) + parseWon($('ex-academy').value) + parseWon($('ex-etc').value);
  $('ex-total').textContent = t ? `합계 ${won(t)} · 돈 계획 탭에 자동으로 들어가요` : '';
}
const closeExam = () => { $('exam-modal').hidden = true; exDraft = null; };
$('exam-add').addEventListener('click', () => openExam(null));
function syncGroupBy() { document.querySelectorAll('[data-groupby]').forEach((b) => { const on = b.dataset.groupby === exGroupBy; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
document.querySelectorAll('[data-groupby]').forEach((b) => b.addEventListener('click', () => { exGroupBy = b.dataset.groupby; try { localStorage.setItem('myyear-exam-groupby', exGroupBy); } catch {} syncGroupBy(); renderExams(); }));
syncGroupBy();
function lateHint() {
  const m = validMonths($('ex-valid').value), on = $('ex-late').checked;
  $('ex-late-wrap').classList.toggle('suggest', !!m && m <= 24 && !on);
  $('ex-needby-row').hidden = !on;
  const tmp = { validFor: $('ex-valid').value, needBy: $('ex-needby').value };
  $('ex-late-tip').textContent = on ? (lateFrom(tmp) ? `→ ${lateTip(tmp)}` : '필요한 때를 넣으면 언제부터 보면 되는지 알려 줘요') : m && m <= 24 ? `유효기간이 짧아요(${$('ex-valid').value}). 필요할 때쯤 따는 게 좋아요.` : '';
}
document.querySelectorAll('[data-valid]').forEach((b) => b.addEventListener('click', () => { $('ex-valid').value = b.dataset.valid; lateHint(); }));
['ex-valid', 'ex-late', 'ex-needby'].forEach((id) => $(id).addEventListener('input', lateHint));
$('ex-late').addEventListener('change', lateHint);
document.querySelectorAll('[data-savg]').forEach((b) => b.addEventListener('click', () => { $('ex-savg').value = b.dataset.savg; }));
$('exam-close').addEventListener('click', closeExam);
$('ex-cancel').addEventListener('click', closeExam);
$('exam-modal').addEventListener('mousedown', (e) => { if (e.target === $('exam-modal')) closeExam(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('exam-modal').hidden) closeExam(); });
['ex-fee', 'ex-academy', 'ex-etc'].forEach((id) => $(id).addEventListener('input', exTotal));
$('ex-ses-add').addEventListener('click', () => {
  const n = exDraft.sessions.length + 1;
  exDraft.sessions.push({ id: uid(), label: `${n}회차`, date: '', dateTo: '', regFrom: '', regTo: '', result: '', pick: false });
  renderExSes(); $('ex-ses').lastElementChild?.querySelector('[data-f="date"]')?.focus();
});
$('ex-ses').addEventListener('input', (e) => {
  const row = e.target.closest('.ses-row'); if (!row) return; const v = exDraft.sessions[row.dataset.i];
  if (e.target.classList.contains('ses-label')) v.label = e.target.value;
  else if (e.target.dataset.f) { v[e.target.dataset.f] = e.target.value; updateClash(row); }
});
$('ex-ses').addEventListener('change', (e) => {
  const row = e.target.closest('.ses-row'); if (!row) return; const v = exDraft.sessions[row.dataset.i];
  if (e.target.classList.contains('ses-pickchk')) v.pick = e.target.checked;
  else if (e.target.dataset.f) { v[e.target.dataset.f] = e.target.value; updateClash(row); }
});
$('ex-ses').addEventListener('click', (e) => { const b = e.target.closest('[data-ses-del]'); if (!b) return; exDraft.sessions.splice(Number(b.closest('.ses-row').dataset.i), 1); renderExSes(); });
$('ex-extra').addEventListener('input', (e) => {
  const row = e.target.closest('.extra-row'); if (!row) return; const v = exDraft.extras[row.dataset.i];
  if (e.target.classList.contains('ext-label')) v.label = e.target.value; else v.value = e.target.value;
});
$('ex-extra').addEventListener('click', (e) => { const b = e.target.closest('[data-ext-del]'); if (!b) return; exDraft.extras.splice(Number(b.closest('.extra-row').dataset.i), 1); renderExExtra(); });
$('ex-hints').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ext-hint]'); if (!b) return;
  exDraft.extras.push({ label: b.dataset.extHint, value: '' }); renderExExtra();
  const last = $('ex-extra').lastElementChild; (b.dataset.extHint ? last.querySelector('.ext-value') : last.querySelector('.ext-label')).focus();
});
$('exam-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('ex-name').value.trim();
  if (!name) { $('exam-error').textContent = '시험 이름을 적어 주세요.'; return $('ex-name').focus(); }
  const sf = exDraft.studyFrom || '', st = exDraft.studyTo || '';
  const bad = exDraft.sessions.find((v) => v.regFrom && v.regTo && v.regTo < v.regFrom);
  if (bad) { $('exam-error').textContent = `${bad.label || '회차'}: 접수 마감이 접수 시작보다 빨라요.`; return; }
  const x = { ...exDraft, name: name.slice(0, 80), done: $('ex-donechk').checked, cat: $('ex-cat').value.trim().slice(0, 30), studyFrom: sf, studyTo: st, studyAvg: $('ex-savg').value.trim().slice(0, 40), validFor: $('ex-valid').value.trim().slice(0, 30), late: $('ex-late').checked, needBy: /^\d{4}-\d{2}$/.test($('ex-needby').value) ? $('ex-needby').value : '', passDate: /^\d{4}-\d{2}-\d{2}$/.test($('ex-pass').value) ? $('ex-pass').value : '',
    fee: parseWon($('ex-fee').value), academy: parseWon($('ex-academy').value), etcCost: parseWon($('ex-etc').value),
    academyNote: $('ex-anote').value.trim().slice(0, 120), memo: $('ex-memo').value.slice(0, 3000),
    sessions: exDraft.sessions.map((v, i) => ({ ...v, label: (v.label || '').trim() || `${i + 1}회차`, dateTo: v.dateTo && v.date && v.dateTo > v.date ? v.dateTo : '' })),
    extras: exDraft.extras.map((v) => ({ label: v.label.trim(), value: v.value.trim() })).filter((v) => v.label || v.value) };
  const isNew = x._new; delete x._new;
  const i = data.exams.findIndex((v) => v.id === x.id);
  if (i >= 0) data.exams[i] = x; else data.exams.push(x);
  if (x.cat && !(data.examCats ||= []).includes(x.cat)) data.examCats.push(x.cat);
  commit(); closeExam(); renderAll();
  toast(isNew ? `"${x.name}" 시험을 추가했어요` : '저장했어요');
});
$('ex-delete').addEventListener('click', () => {
  const i = data.exams.findIndex((v) => v.id === exDraft?.id); if (i < 0) return;
  const gone = data.exams.splice(i, 1)[0]; commit(); closeExam(); renderAll();
  toast(`"${gone.name}" 시험을 지웠어요`, '되돌리기', () => { data.exams.splice(i, 0, gone); commit(); renderAll(); });
});
$('exam-agenda').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ex-go]'); if (!b) return;
  exOpen.add(b.dataset.exGo); renderExams();
  document.querySelector(`[data-exam="${CSS.escape(b.dataset.exGo)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('exam-list').addEventListener('click', (e) => {
  const card = e.target.closest('[data-exam]'); if (!card) return;
  if (e.target.closest('[data-ex-clash]')) { const id = card.dataset.exam; if (exClashOpen.has(id)) exClashOpen.delete(id); else exClashOpen.add(id); return renderExams(); }
  if (e.target.closest('[data-ex-toggle]')) return exToggle(card.dataset.exam);
  if (e.target.closest('[data-ex-open]')) openExam(card.dataset.exam);
});
$('exam-tabs').addEventListener('click', (e) => {
  const go = e.target.closest('[data-xt-go]'); if (go) return setExTab(go.dataset.xtGo);
  if (e.target.closest('[data-xt-add]')) return xtEdit(null);
  if (e.target.closest('[data-xt-ren]')) return xtEdit(exTab);
  if (e.target.closest('[data-xt-del]')) {
    const c = exTab, n = data.exams.filter((x) => x.cat === c).length;
    if (n && !confirm(`"${c}" 분류를 지울까요?\n안에 있던 시험 ${n}개는 '미분류'로 옮겨져요. (시험은 그대로)`)) return;
    data.exams.forEach((x) => { if (x.cat === c) x.cat = ''; });
    data.examCats = (data.examCats || []).filter((v) => v !== c);
    commit(); setExTab(''); return;
  }
});
$('exam-tabs').addEventListener('dblclick', (e) => { const t = e.target.closest('.xt.on[data-xt]'); if (t && t.dataset.xt && t.dataset.xt !== UNCAT) xtEdit(t.dataset.xt); });
// 분류 만들기·이름 바꾸기 (탭 자리에서 바로 적기)
function xtEdit(old) {
  const holder = old === null ? $('exam-tabs').querySelector('[data-xt-add]') : $('exam-tabs').querySelector(`.xt[data-xt="${CSS.escape(old)}"]`);
  if (!holder) return;
  const inp = document.createElement('input'); inp.className = 'xt-input'; inp.maxLength = 30; inp.placeholder = '분류 이름 (예: 자격증)'; inp.value = old || '';
  inp.setAttribute('aria-label', '분류 이름');
  holder.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const fin = (ok) => {
    if (done) return; done = true;
    const v = inp.value.trim().slice(0, 30);
    if (ok && v && v !== old) {
      if (examCats().includes(v) && old === null) { setExTab(v); return; }
      data.examCats ||= [];
      if (old === null) data.examCats.push(v);
      else { data.examCats = data.examCats.map((c) => (c === old ? v : c)); if (!data.examCats.includes(v)) data.examCats.push(v); data.exams.forEach((x) => { if (x.cat === old) x.cat = v; }); }
      commit(); setExTab(v); return;
    }
    renderExams();
  };
  inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); fin(true); } if (ev.key === 'Escape') fin(false); });
  inp.addEventListener('blur', () => fin(true));
}
// 시험 카드를 탭으로 끌어다 놓으면 그 분류로 옮김 (PC)
// 겹침 상자 펼침 상태 기억 (다시 그려도 유지)
$('exam-list').addEventListener('toggle', (e) => { const d = e.target; if (!d.matches?.('details[data-clash-of]')) return; const id = d.dataset.clashOf; if (d.open) exClashDetail.add(id); else exClashDetail.delete(id); }, true);
// 전체 탭의 분류 묶음: 접기/탭으로 가기, 묶음에 끌어다 놓기
$('exam-list').addEventListener('click', (e) => {
  const g = e.target.closest('.ex-group'); if (!g || !e.target.closest('.ex-gh')) return;
  const c = g.dataset.gk;
  if (e.target.closest('[data-xg-go]')) return setExTab(g.dataset.xg);
  if (e.target.closest('[data-xg-fold]')) { if (exGFold.has(c)) exGFold.delete(c); else exGFold.add(c); try { localStorage.setItem('myyear-exam-gfold', JSON.stringify([...exGFold])); } catch {} renderExams(); }
});
// 끌어서 순서 바꾸기 (카드 위/아래에 놓기) · 묶음 제목에 놓으면 분류만 바꾸기
let exDragId = '';
$('exam-list').addEventListener('dragstart', (e) => { exDragId = e.target.closest?.('[data-exam]')?.dataset.exam || ''; });
const clearDrop = () => $('exam-list').querySelectorAll('.drop,.drop-before,.drop-after').forEach((x) => x.classList.remove('drop', 'drop-before', 'drop-after'));
function dropSpot(e) {
  const card = e.target.closest('[data-exam]');
  if (card && card.dataset.exam !== exDragId) { const r = card.getBoundingClientRect(); return { card, after: e.clientY > r.top + r.height / 2 }; }
  const g = e.target.closest('.ex-group'); return g ? { group: g } : null;
}
$('exam-list').addEventListener('dragover', (e) => {
  if (!e.dataTransfer.types.includes('text/x-exam')) return;
  const sp = dropSpot(e); clearDrop(); if (!sp) return; e.preventDefault();
  if (sp.card) sp.card.classList.add(sp.after ? 'drop-after' : 'drop-before'); else sp.group.classList.add('drop');
  // 화면 끝에 가까우면 자동 스크롤
  if (e.clientY < 70) scrollBy(0, -18); else if (e.clientY > innerHeight - 70) scrollBy(0, 18);
});
$('exam-list').addEventListener('dragleave', (e) => { if (!$('exam-list').contains(e.relatedTarget)) clearDrop(); });
$('exam-list').addEventListener('drop', (e) => {
  const id = e.dataTransfer.getData('text/x-exam'); const sp = dropSpot(e); clearDrop(); if (!id || !sp) return;
  e.preventDefault(); const x = data.exams.find((v) => v.id === id); if (!x) return;
  if (sp.card) {
    // 지금 보이는 순서를 그대로 저장한 뒤 옮기기
    const shown = [...$('exam-list').querySelectorAll('[data-exam]')].map((c) => c.dataset.exam);
    const rest = data.exams.filter((v) => !shown.includes(v.id));
    let ord = shown.filter((v) => v !== id);
    const at = ord.indexOf(sp.card.dataset.exam) + (sp.after ? 1 : 0); ord.splice(at, 0, id);
    data.exams = [...ord.map((k) => data.exams.find((v) => v.id === k)), ...rest];
    const tgt = data.exams.find((v) => v.id === sp.card.dataset.exam);
    const grouped = !!sp.card.closest('.ex-group[data-xg]');
    if (grouped && (tgt.cat || '') !== (x.cat || '')) { x.cat = tgt.cat || ''; toast(`"${x.name}"을(를) ${x.cat || '미분류'}(으)로 옮겼어요`); }
    data.examManual = true; commit(); renderExams(); return;
  }
  if (sp.group.dataset.xg == null) return renderExams();
  const cat = sp.group.dataset.xg === UNCAT ? '' : sp.group.dataset.xg;
  if ((x.cat || '') === cat) return renderExams();
  x.cat = cat; commit(); renderExams(); toast(`"${x.name}"을(를) ${cat || '미분류'}(으)로 옮겼어요`);
});
$('exam-list').addEventListener('dragstart', (e) => { const c = e.target.closest?.('[data-exam]'); if (!c) return; e.dataTransfer.setData('text/x-exam', c.dataset.exam); e.dataTransfer.effectAllowed = 'move'; c.classList.add('dragging'); });
$('exam-list').addEventListener('dragend', (e) => { e.target.closest?.('[data-exam]')?.classList.remove('dragging'); $('exam-tabs').querySelectorAll('.drop').forEach((t) => t.classList.remove('drop')); });
$('exam-tabs').addEventListener('dragover', (e) => { const t = e.target.closest('.xt[data-xt]'); if (!t || !e.dataTransfer.types.includes('text/x-exam')) return; e.preventDefault(); $('exam-tabs').querySelectorAll('.drop').forEach((x) => x !== t && x.classList.remove('drop')); t.classList.add('drop'); });
$('exam-tabs').addEventListener('dragleave', (e) => { const t = e.target.closest('.xt[data-xt]'); if (t && !t.contains(e.relatedTarget)) t.classList.remove('drop'); });
$('exam-tabs').addEventListener('drop', (e) => {
  const t = e.target.closest('.xt[data-xt]'); const id = e.dataTransfer.getData('text/x-exam'); if (!t || !id) return;
  e.preventDefault(); const x = data.exams.find((v) => v.id === id); if (!x) return;
  const key = t.dataset.xt, cat = key === UNCAT ? '' : key;
  if (!key) return renderExams();   // '전체'에 놓으면 그대로
  x.cat = cat; commit(); renderExams(); toast(`"${x.name}"을(를) ${cat || '미분류'}(으)로 옮겼어요`);
});
try { const v = localStorage.getItem('myyear-agenda-fold'); if (v !== null) $('agenda-fold').open = v === '1'; } catch {}
$('agenda-fold').addEventListener('toggle', () => { try { localStorage.setItem('myyear-agenda-fold', $('agenda-fold').open ? '1' : '0'); } catch {} });
function exToggle(id) { if (exOpen.has(id)) exOpen.delete(id); else exOpen.add(id); renderExams(); }
// 시험 카드를 두 번 누르면 일정 펼치기/접기 (고치기는 버튼으로)
$('exam-list').addEventListener('dblclick', (e) => {
  const card = e.target.closest('[data-exam]'); if (!card || e.target.closest('button, input, label, a')) return;
  window.getSelection?.().removeAllRanges(); exToggle(card.dataset.exam);
});
$('exam-list').addEventListener('change', (e) => {
  if (!e.target.matches('[data-ex-done]')) return;
  const x = data.exams.find((v) => v.id === e.target.closest('[data-exam]').dataset.exam); if (!x) return;
  x.done = e.target.checked; commit(); renderAll();
});

/* ---------------- 기록방 이름 바꾸기 ---------------- */
function openRename() {
  $('more-tools').open = false;
  $('room-ren-old').textContent = $('title-room').textContent;
  $('room-ren-name').value = $('title-room').textContent; $('room-ren-error').textContent = '';
  $('room-ren-modal').hidden = false;
  setTimeout(() => { $('room-ren-name').focus(); $('room-ren-name').select(); }, 30);
}
const closeRename = () => { $('room-ren-modal').hidden = true; };
$('room-rename').addEventListener('click', openRename);
$('room-rename2').addEventListener('click', openRename);
$('room-ren-cancel').addEventListener('click', closeRename);
$('room-ren-modal').addEventListener('click', (e) => { if (e.target === $('room-ren-modal')) closeRename(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('room-ren-modal').hidden) closeRename(); });
$('room-ren-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const R = window.MyRooms, oldN = $('title-room').textContent;
  const newN = $('room-ren-name').value.normalize('NFC').trim();
  const err = (t) => { $('room-ren-error').textContent = t; };
  if (newN.length < 2 || newN.length > 80) return err('기록방 이름은 2~80자로 입력하세요.');
  if (newN === oldN) return closeRename();
  if (!R?.moveRoom) return err('잠시 후 다시 시도해 주세요.');
  $('room-ren-submit').disabled = true; err('');
  try {
    await cloud.flush();
    const also = $('room-ren-also').checked && (await R.roomExists('plan', oldN));
    // 옮기기 전에 새 이름이 비어 있는지 먼저 다 확인
    if (!(await R.nameFree('year', newN))) throw Error(`"${newN}"은(는) 이미 있는 YEAR 기록방 이름이에요.`);
    if (also && !(await R.nameFree('plan', newN))) throw Error(`"${newN}"은(는) 이미 있는 PLAN 기록방 이름이에요. PLAN은 빼고 바꾸려면 체크를 끄세요.`);
    await R.moveRoom('year', oldN, newN);
    let planMsg = '';
    if (also) { try { await R.moveRoom('plan', oldN, newN); planMsg = ' (PLAN도 같이)'; } catch (x) { planMsg = ' — PLAN은 못 바꿨어요: ' + x.message; } }
    try { localStorage.removeItem(cloud.cacheKey()); } catch {}
    RoomTabs.rename(oldN, newN);
    R.rename(oldN, newN);
    if (also) { try { if (localStorage.getItem('myplan-room-name') === oldN) localStorage.setItem('myplan-room-name', newN); } catch {} }
    closeRename();
    await cloud.open(newN, true);
    toast(`기록방 이름을 "${newN}"(으)로 바꿨어요${planMsg}`);
  } catch (x) { err('바꾸지 못했어요: ' + x.message); }
  finally { $('room-ren-submit').disabled = false; }
});

$('undo-btn').addEventListener('click', () => undo());
$('redo-btn').addEventListener('click', () => redo());

/* ---------------- 위쪽 '계획 추가' 상자 (PLAN의 할 일 추가처럼) ---------------- */
let qaColor = BLOCK_COLORS[0];
const qaMode = () => document.querySelector('input[name="qa-mode"]:checked').value;
let qaTouched = false;
const qaPalette = () => (qaMode() === 'month' ? PENS : BLOCK_COLORS);
function qaAutoColor() {
  // 손으로 안 골랐으면: 이미 있는 이름은 그 색, 아니면 안 쓰인 색 중 랜덤
  if (qaTouched) return;
  const name = $('qa-text').value.trim();
  if (qaMode() === 'month') qaColor = data.penColors?.[name] || pickColor(PENS, Object.values(data.penColors || {}));
  else qaColor = pickColor(BLOCK_COLORS, (data.blocks || []).map((b) => b.color));
}
function qaRenderColors() {
  const pal = qaPalette(); if (!pal.includes(qaColor)) qaAutoColor();
  $('qa-dot').style.background = qaColor;
  $('qa-colors').innerHTML = pal.map((c) => `<button type="button" class="swatch${c === qaColor ? ' on' : ''}" data-qa-color="${c}" style="background:${c}" aria-label="색 ${c}" aria-pressed="${c === qaColor}"></button>`).join('');
}
function qaMonths() {
  const f = $('qa-mfrom').value, t = $('qa-mto').value || f;
  if (!/^\d{4}-\d{2}$/.test(f)) return null;
  const a = strMk(f), b = strMk(t);
  return b < a ? { err: '끝이 시작보다 빨라요.' } : { a, b, n: b - a + 1 };
}
function qaPreview() {
  qaSyncSel();
  const text = $('qa-text').value.trim(), cost = parseWon($('qa-cost').value);
  let msg = '';
  if (qaMode() === 'month') {
    const r = qaMonths();
    if (r?.err) msg = '⚠ ' + r.err;
    else if (r) { const ya = Math.floor(r.a / 12), yb = Math.floor(r.b / 12);
      const span = r.n === 1 ? `${ya}년 ${(r.a % 12) + 1}월` : `${ya}년 ${(r.a % 12) + 1}월 ~ ${yb !== ya ? yb + '년 ' : ''}${(r.b % 12) + 1}월 (${r.n}개월)`;
      msg = r.n > 60 ? '⚠ 한 번에 60개월까지 넣을 수 있어요.' : `${span}${text ? `에 "${text}"` : ''}${cost ? ` · ${won(cost)}` : ''}`; }
  } else {
    const f = $('qa-dfrom').value, t = $('qa-dto').value;
    if (f && t) msg = t < f ? '⚠ 끝나는 날이 시작보다 빨라요.' : `${shortD(f)} ~ ${shortD(t)} (${dayDiff(f, t) + 1}일)${text ? ` · "${text}"` : ''}${cost ? ` · ${won(cost)}` : ''}`;
  }
  $('qa-preview').textContent = msg;
}
function ensureYears(y1, y2) {
  for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) if (!data.years.includes(y)) data.years.push(y);
  data.years.sort((a, b) => a - b);
  // 사이에 빈 해가 생기지 않게 채움
  for (let y = data.years[0]; y < data.years[data.years.length - 1]; y++) if (!data.years.includes(y)) data.years.push(y);
  data.years.sort((a, b) => a - b);
}
function qaReset() {
  qaFillSel();
  $('qa-mfrom').value = mkStr(NOW_MK); $('qa-mto').value = mkStr(NOW_MK);
  const t = todayKey(); $('qa-dfrom').value = t; $('qa-dto').value = '';
  qaRenderColors(); qaPreview();
}
document.querySelectorAll('input[name="qa-mode"]').forEach((r) => r.addEventListener('change', () => {
  const m = qaMode(); $('qa-month-row').hidden = m !== 'month'; $('qa-block-row').hidden = m !== 'block';
  qaTouched = false; qaAutoColor(); qaRenderColors(); qaPreview();
}));
['qa-text', 'qa-mfrom', 'qa-mto', 'qa-dfrom', 'qa-dto', 'qa-cost'].forEach((id) => { $(id).addEventListener('input', qaPreview); $(id).addEventListener('change', qaPreview); });
$('qa-colors').addEventListener('click', (e) => { const b = e.target.closest('[data-qa-color]'); if (!b) return; qaColor = b.dataset.qaColor; qaTouched = true; qaRenderColors(); qaPop(false); $('qa-text').focus(); });
function qaPop(on) { $('qa-colors-pop').hidden = !on; $('qa-dot').setAttribute('aria-expanded', String(on)); }
$('qa-dot').addEventListener('click', (e) => { e.preventDefault(); qaPop($('qa-colors-pop').hidden); });
/* 시작·끝: 키보드로 2026.12 / 2026.12.25 처럼 치기 (숫자만 쳐도 점은 자동) */
function typedParse(v, kind) {
  const parts = v.split('.').filter(Boolean);
  if (parts.length < (kind === 'm' ? 2 : 3) || parts[0].length !== 4) return '';
  const y = +parts[0], m = +parts[1], d = kind === 'd' ? +parts[2] : 1;
  if (!(y >= 2000 && y <= 2099) || !(m >= 1 && m <= 12)) return '';
  if (kind === 'd' && !(d >= 1 && d <= dim(y, m))) return '';
  return kind === 'm' ? `${y}-${String(m).padStart(2, '0')}` : dkey(y, m, d);
}
const typedShow = (v, kind) => (v ? (kind === 'm' ? v.replace('-', '.') : v.replace(/-/g, '.')) : '');
document.querySelectorAll('.qa-typed').forEach((el) => {
  const kind = el.dataset.kind, hid = $(el.dataset.for);
  // 어디서 치든(앞·중간·뒤) 숫자만 모아서 연.월.일 순서로 다시 맞춤 — 끼워 넣으면 뒤 숫자가 밀림
  const max = kind === 'm' ? 6 : 8;
  const fmt = (d) => d.length <= 4 ? d : d.length <= 6 ? `${d.slice(0, 4)}.${d.slice(4)}` : `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}`;
  el.addEventListener('input', (e) => {
    const raw = el.value, caret = el.selectionStart ?? raw.length;
    let before = raw.slice(0, caret).replace(/\D/g, '');
    let digits = raw.replace(/\D/g, '');
    // 2026.3. 처럼 점을 치면 한 자리 달(일)을 03으로
    if (/[.\-/ ]/.test(e.data || '')) {
      if (digits.length === 5) { digits = digits.slice(0, 4) + '0' + digits[4]; before = digits; }
      else if (kind === 'd' && digits.length === 7) { digits = digits.slice(0, 6) + '0' + digits[6]; before = digits; }
    }
    if (digits.length > max) {
      // 넘치면: 끝에서 치는 중이면 새로 친 숫자를 버리고, 중간에 끼웠으면 맨 뒤를 밀어냄
      digits = caret >= raw.length ? digits.slice(0, max) : digits.slice(0, max);
      before = before.slice(0, max);
    }
    let v = fmt(digits);
    // 연도·달이 다 차면 점을 미리 붙여서 바로 다음 칸을 치는 느낌
    if (!e.inputType?.startsWith('delete') && before.length === digits.length && (digits.length === 4 || (kind === 'd' && digits.length === 6))) v += '.';
    el.value = v;
    // 커서: 같은 개수의 숫자 뒤로
    let pos = 0, n = 0;
    while (pos < v.length && n < before.length) { if (/\d/.test(v[pos])) n++; pos++; }
    if (before.length === digits.length) pos = v.length;
    try { el.setSelectionRange(pos, pos); } catch {}
    hid.value = typedParse(v, kind) || (kind === 'm' && digits.length === 6 ? '' : '');
    el.classList.toggle('bad', digits.length === max && !hid.value);
    if (el.dataset.for === 'qa-mfrom' && hid.value && $('qa-mto').value && $('qa-mto').value < hid.value) { $('qa-mto').value = hid.value; }
    qaPreview();
  });
  el.addEventListener('keydown', (e) => {
    // 점 바로 앞에서 지우기: 점 대신 앞 숫자를 지움
    if (e.key === 'Backspace' && el.selectionStart === el.selectionEnd && el.value[el.selectionStart - 1] === '.') {
      e.preventDefault();
      const p = el.selectionStart - 1; el.value = el.value.slice(0, p - 1) + el.value.slice(p);
      el.setSelectionRange(p - 1, p - 1); el.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true }));
    }
  });
  el.addEventListener('blur', () => {
    const d = el.value.replace(/\D/g, '');
    if (!hid.value && kind === 'm' && d.length === 5) hid.value = typedParse(`${d.slice(0, 4)}.${d[4]}`, 'm');
    if (!hid.value && kind === 'd' && d.length === 7) hid.value = typedParse(`${d.slice(0, 4)}.${d.slice(4, 6)}.${d[6]}`, 'd');
    if (hid.value) el.value = typedShow(hid.value, kind); el.classList.toggle('bad', !!el.value && !hid.value); qaPreview(); });
});
// 📅 달력으로 고르기: 숨은 브라우저 달력 칸을 열어서 고른 값을 넣음
document.querySelectorAll('.qa-typed').forEach((el) => {
  const kind = el.dataset.kind, hid = $(el.dataset.for);
  const wrap = document.createElement('span'); wrap.className = 'qa-typed-wrap';
  el.before(wrap); wrap.appendChild(el);
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'qa-cal';
  btn.setAttribute('aria-label', (el.getAttribute('aria-label') || '') + ' 달력에서 고르기'); btn.title = '달력에서 고르기';
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  const nat = document.createElement('input'); nat.type = kind === 'm' ? 'month' : 'date'; nat.className = 'qa-native'; nat.tabIndex = -1; nat.setAttribute('aria-hidden', 'true');
  if (kind === 'm') { nat.min = '2000-01'; nat.max = '2099-12'; } else { nat.min = '2000-01-01'; nat.max = '2099-12-31'; }
  wrap.append(btn, nat);
  btn.addEventListener('click', () => {
    nat.value = hid.value || (kind === 'm' ? ($('qa-mfrom').value || mkStr(NOW_MK)) : ($('qa-dfrom').value || todayKey()));
    try { nat.showPicker(); } catch { nat.style.pointerEvents = 'auto'; nat.focus(); nat.click(); setTimeout(() => { nat.style.pointerEvents = ''; }, 500); }
  });
  const pick = () => {
    if (!nat.value) return;
    hid.value = nat.value; el.value = typedShow(nat.value, kind); el.classList.remove('bad');
    if (el.dataset.for === 'qa-mfrom' && $('qa-mto').value && $('qa-mto').value < hid.value) $('qa-mto').value = hid.value;
    if (el.dataset.for === 'qa-dfrom' && $('qa-dto').value && $('qa-dto').value < hid.value) $('qa-dto').value = hid.value;
    qaPreview();
  };
  nat.addEventListener('change', pick); nat.addEventListener('input', pick);
});
// 칩·초기화처럼 코드로 값을 바꿨을 때 보이는 칸도 맞춤 (치고 있는 칸은 건드리지 않음)
function qaSyncSel() {
  document.querySelectorAll('.qa-typed').forEach((el) => {
    if (document.activeElement === el) return;
    const hid = $(el.dataset.for); el.value = typedShow(hid.value, el.dataset.kind); el.classList.remove('bad');
  });
}
function qaFillSel() {}
$('qa-text').addEventListener('input', () => { const before = qaColor; qaAutoColor(); if (qaColor !== before) qaRenderColors(); });
document.querySelectorAll('[data-qa]').forEach((b) => b.addEventListener('click', () => {
  const q = b.dataset.qa, y = THIS_YEAR;
  let a = NOW_MK, z = NOW_MK;
  if (q === '3') z = NOW_MK + 2; else if (q === '6') z = NOW_MK + 5;
  else if (q === 'rest') z = mkOf(y, 12);
  else if (q === 'next') { a = mkOf(y + 1, 1); z = mkOf(y + 1, 12); }
  $('qa-mfrom').value = mkStr(a); $('qa-mto').value = mkStr(z); qaPreview(); $('qa-text').focus();
}));
$('qa-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('qa-text').value.trim().slice(0, 200), cost = parseWon($('qa-cost').value);
  if (!text) { toast('계획 이름을 적어 주세요'); return $('qa-text').focus(); }
  if (qaMode() === 'month') {
    const r = qaMonths();
    if (!r) { toast('시작을 2026.12처럼 적어 주세요'); return $('qa-mfrom-t').focus(); }
    if (r.err) { toast(r.err); return $('qa-mto-t').focus(); }
    if (r.n > 60) { toast('한 번에 60개월까지 넣을 수 있어요'); return; }
    ensureYears(Math.floor(r.a / 12), Math.floor(r.b / 12));
    const g = uid();
    for (let k = r.a; k <= r.b; k++) items(Math.floor(k / 12), (k % 12) + 1).push({ id: uid(), text, done: false, ...(r.n > 1 ? { g } : {}), ...(cost ? { cost } : {}) });
    (data.penColors ||= {})[text] = qaColor;
    commit(); renderAll();
    toast(`"${text}"을(를) ${r.n}개월에 넣었어요`, '되돌리기', () => undo());
  } else {
    const f = $('qa-dfrom').value, t = $('qa-dto').value || f;
    if (!f) { toast('시작 날짜를 2026.12.25처럼 적어 주세요'); return $('qa-dfrom-t').focus(); }
    if (t < f) { toast('끝나는 날이 시작보다 빨라요'); return $('qa-dto-t').focus(); }
    ensureYears(Number(f.slice(0, 4)), Number(t.slice(0, 4)));
    data.blocks.push({ id: uid(), text: text.slice(0, 60), from: f, to: t, color: qaColor, ...(cost ? { cost } : {}) });
    commit(); renderAll();
    toast(`"${text}" 기간 블록을 넣었어요`, '되돌리기', () => undo());
  }
  $('qa-text').value = ''; qaCost(false); qaTouched = false; qaAutoColor(); qaRenderColors(); qaPreview(); $('qa-text').focus();
});
// 금액은 [＋ 금액 추가]를 눌렀을 때만
function qaCost(on) {
  $('qa-cost-wrap').hidden = !on; $('qa-cost-btn').hidden = on;
  if (!on) $('qa-cost').value = '';
  qaPreview();
}
$('qa-cost-btn').addEventListener('click', () => { qaCost(true); $('qa-cost').focus(); });
$('qa-cost-x').addEventListener('click', () => { qaCost(false); $('qa-cost-btn').focus(); });
// 휴대폰에서는 처음에 접어 둠
if (window.innerWidth <= 640) $('quick-add').open = false;
setTimeout(qaReset, 0);

/* ---------------- 이벤트 ---------------- */
$('room-form').addEventListener('submit', (e) => { e.preventDefault(); cloud.open($('room-name').value); });
$('tab-all').addEventListener('click', () => { history.pushState(null, '', '#all'); show('all'); });
$('tab-year').addEventListener('click', () => goYear(curYear));
$('tab-todo').addEventListener('click', () => { history.pushState(null, '', '#todo'); show('todo'); });
$('tab-lang').addEventListener('click', () => { history.pushState(null, '', '#lang'); show('lang'); });
$('tab-money').addEventListener('click', () => { history.pushState(null, '', '#money'); show('money'); });
$('tab-exam').addEventListener('click', () => { history.pushState(null, '', '#exam'); show('exam'); });
$('tab-mandal').addEventListener('click', () => { history.pushState(null, '', '#mandal'); show('mandal'); });
window.addEventListener('popstate', route);

$('overview').addEventListener('click', (e) => {
  if (suppressClick) { suppressClick = false; return; }
  const go = e.target.closest('[data-ver-go]'); if (go) return switchVer(go.dataset.verGo);
  // 펼쳐 보기에서 다른 버전을 누르면 그 버전으로 바꾼 뒤 그 칸을 엶
  const sec = e.target.closest('.g-ver');
  if (sec && sec.dataset.ver !== data.cur) {
    const t = e.target.closest('.year-link, [data-ov-bid], .g-pen, .cell');
    if (!t) return;
    const info = { ...t.dataset, cls: t.className, x: e.clientX, rect: t.closest('.g-track')?.getBoundingClientRect() };
    switchVer(sec.dataset.ver);
    if (info.year) return goYear(Number(info.year));
    if (info.ovBid) return openBlock({ id: info.ovBid });
    if (info.cls.includes('g-pen')) { const m = Math.min(Number(info.m2), Math.max(Number(info.m1), Math.floor(((info.x - info.rect.left) / info.rect.width) * 12) + 1)); return openCell(Number(info.y), m); }
    return openCell(Number(info.y), Number(info.m));
  }
  const yl = e.target.closest('.year-link'); if (yl) return goYear(Number(yl.dataset.year));
  const blk = e.target.closest('[data-ov-bid]'); if (blk) return openBlock({ id: blk.dataset.ovBid });
  const pen = e.target.closest('.g-pen');
  if (pen) {
    // 형광펜 줄을 누르면 누른 위치의 달을 엶 (줄 범위 안에서)
    const r = pen.closest('.g-track').getBoundingClientRect();
    const m = Math.min(Number(pen.dataset.m2), Math.max(Number(pen.dataset.m1), Math.floor(((e.clientX - r.left) / r.width) * 12) + 1));
    return openCell(Number(pen.dataset.y), e.clientX ? m : Number(pen.dataset.m1));
  }
  const c = e.target.closest('.cell'); if (c) openCell(Number(c.dataset.y), Number(c.dataset.m));
});

/* ---------------- 여러 달 끌어서 선택 ---------------- */
// PC: 마우스로 끌기 · 휴대폰: 칸을 꾹(0.35초) 누른 뒤 끌기 (그냥 밀면 스크롤)
let sel = null, suppressClick = false, selected = [];
const cellOf = (x, y) => document.elementsFromPoint(x, y).find((el) => el.matches?.('#overview .g-ver.cur .cell')) || null;
function selRange(a, b) {
  const ys = data.years, i1 = ys.indexOf(a.y), i2 = ys.indexOf(b.y);
  const years = ys.slice(Math.min(i1, i2), Math.max(i1, i2) + 1);
  const m1 = Math.min(a.m, b.m), m2 = Math.max(a.m, b.m);
  const out = []; for (const y of years) for (let m = m1; m <= m2; m++) out.push({ y, m });
  return out;
}
function paintSel() {
  document.querySelectorAll('#overview .g-ver.cur .cell.sel').forEach((c) => c.classList.remove('sel'));
  if (!sel) return;
  selected = selRange(sel.a, sel.b);
  for (const { y, m } of selected) document.querySelector(`#overview .g-ver.cur .cell[data-y="${y}"][data-m="${m}"]`)?.classList.add('sel');
  const tip = $('sel-tip');
  tip.textContent = rangeText(selected); tip.hidden = selected.length < 2;
}
function rangeText(list) {
  if (!list.length) return '';
  const ys = [...new Set(list.map((c) => c.y))], ms = list.map((c) => c.m);
  const m1 = Math.min(...ms), m2 = Math.max(...ms);
  const yt = ys.length > 1 ? `${ys[0]}~${ys[ys.length - 1]}년` : `${ys[0]}년`;
  return `${yt} ${m1 === m2 ? m1 + '월' : `${m1}~${m2}월`} · ${list.length}칸`;
}
function startSel(cell) { sel = { a: { y: Number(cell.dataset.y), m: Number(cell.dataset.m) }, moved: false }; sel.b = sel.a; paintSel(); }
function moveSel(cell) {
  if (!sel || !cell) return;
  const b = { y: Number(cell.dataset.y), m: Number(cell.dataset.m) };
  if (b.y === sel.b.y && b.m === sel.b.m) return;
  sel.b = b; sel.moved = true; paintSel();
}
function endSel(force) {
  if (!sel) return;
  const s = sel; sel = null; $('sel-tip').hidden = true;
  // 형광펜·기간 블록을 누르고 시작했는데 한 칸 안에서 끝났으면 → 아무것도 안 함 (블록 클릭이 그대로 동작)
  if (s.fromBar && (!s.moved || selRange(s.a, s.b).length < 2)) { selected = []; paintSel(); return; }
  if (s.moved || force) { suppressClick = !force; setTimeout(() => { suppressClick = false; }, 400); openMulti(selRange(s.a, s.b)); }
  else { selected = []; paintSel(); }
}
const ov = $('overview');
ov.addEventListener('pointerdown', (e) => {
  suppressClick = false;
  if (e.pointerType === 'touch' || e.button !== 0) return;
  if (!e.target.closest('.g-track')) return;
  const c = cellOf(e.clientX, e.clientY); if (!c) return;
  const bar = e.target.closest('.g-bar');
  if (bar) { e.preventDefault(); startBarDrag(bar, c); return; }
  e.preventDefault();
  startSel(c); sel.fromBar = false;
});
document.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch') return;
  if (bdrag) moveBarDrag(cellOf(e.clientX, e.clientY));
  else if (sel) moveSel(cellOf(e.clientX, e.clientY));
});
document.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') return;
  if (bdrag) endBarDrag(); else if (sel) endSel(false);
});

/* ---------------- 형광펜·기간 블록을 마우스로 끌어서 다른 달·연도로 옮기기 ---------------- */
let bdrag = null;
const mkAdd = (y, m, d) => { const t = y * 12 + (m - 1) + d; return { y: Math.floor(t / 12), m: (t % 12) + 1 }; };
function startBarDrag(bar, cell) {
  const a = { y: Number(cell.dataset.y), m: Number(cell.dataset.m) };
  if (bar.dataset.ovBid) bdrag = { kind: 'block', id: bar.dataset.ovBid, a, b: a, el: bar };
  else {
    const y = Number(bar.dataset.y), m1 = Number(bar.dataset.m1), m2 = Number(bar.dataset.m2);
    const text = bar.dataset.t; if (!text) return;
    bdrag = { kind: 'pen', y, m1, m2, text, a, b: a, el: bar };
  }
}
function barTarget(d) {
  // 끈 만큼(달 단위) 옮긴 새 자리
  const dm = (d.b.y - d.a.y) * 12 + (d.b.m - d.a.m);
  if (d.kind === 'block') { const b = data.blocks.find((v) => v.id === d.id); if (!b) return null; return { dm, from: shiftDay(b.from, dm), to: shiftDay(b.to, dm) }; }
  // 형광펜: 한 해 안에서만 (1~12월 밖으로 나가면 끝에 붙임)
  let ny = d.y + Math.floor((d.m1 - 1 + dm) / 12), nm1 = mkAdd(d.y, d.m1, dm).m, len = d.m2 - d.m1;
  if (nm1 + len > 12) nm1 = 12 - len;
  if (!data.years.includes(ny)) return null;
  return { dm, y: ny, m1: nm1, m2: nm1 + len };
}
function shiftDay(k, dm) {
  const y = +k.slice(0, 4), m = +k.slice(5, 7), dd = +k.slice(8, 10), t = mkAdd(y, m, dm);
  return dkey(t.y, t.m, Math.min(dd, dim(t.y, t.m)));
}
function moveBarDrag(cell) {
  if (!bdrag || !cell) return;
  const b = { y: Number(cell.dataset.y), m: Number(cell.dataset.m) };
  if (b.y === bdrag.b.y && b.m === bdrag.b.m) return;
  bdrag.b = b; bdrag.moved = true;
  document.querySelectorAll('#overview .g-ver.cur .cell.sel').forEach((c) => c.classList.remove('sel'));
  const t = barTarget(bdrag), tip = $('sel-tip');
  bdrag.el.classList.add('dragging');
  if (!t || !t.dm) { tip.hidden = true; return; }
  if (bdrag.kind === 'pen') { for (let m = t.m1; m <= t.m2; m++) document.querySelector(`#overview .g-ver.cur .cell[data-y="${t.y}"][data-m="${m}"]`)?.classList.add('sel'); tip.textContent = `→ ${t.y}년 ${t.m1 === t.m2 ? t.m1 + '월' : t.m1 + '~' + t.m2 + '월'}로 옮기기`; }
  else { const a = dparse(t.from), z = dparse(t.to); for (const y of data.years) for (const m of MONTHS) { const s0 = dkey(y, m, 1), e0 = dkey(y, m, dim(y, m)); if (s0 <= t.to && e0 >= t.from) document.querySelector(`#overview .g-ver.cur .cell[data-y="${y}"][data-m="${m}"]`)?.classList.add('sel'); } tip.textContent = `→ ${a.getFullYear()}.${a.getMonth() + 1}.${a.getDate()} ~ ${z.getFullYear()}.${z.getMonth() + 1}.${z.getDate()}로 옮기기`; }
  tip.hidden = false;
}
function endBarDrag() {
  const d = bdrag; bdrag = null; $('sel-tip').hidden = true;
  document.querySelectorAll('#overview .g-ver.cur .cell.sel').forEach((c) => c.classList.remove('sel'));
  d?.el.classList.remove('dragging');
  if (!d || !d.moved) return;          // 그냥 누른 것 → 원래대로 블록이 열림
  suppressClick = true; setTimeout(() => { suppressClick = false; }, 400);
  const t = barTarget(d); if (!t || !t.dm) return;
  const before = JSON.stringify({ plans: data.plans, blocks: data.blocks });
  if (d.kind === 'block') { const b = data.blocks.find((v) => v.id === d.id); b.from = t.from; b.to = t.to; }
  else {
    const moved = [];
    for (let m = d.m1; m <= d.m2; m++) {
      const l = data.plans[d.y]?.months[m] || [];
      const keep = l.filter((it) => it.text.trim() !== d.text); moved.push(...l.filter((it) => it.text.trim() === d.text).map((it) => ({ it, m })));
      if (keep.length) data.plans[d.y].months[m] = keep; else delete data.plans[d.y].months[m];
    }
    for (const { it, m } of moved) {
      const nm = t.m1 + (m - d.m1), arr = items(t.y, nm);
      if (!arr.some((v) => v.text.trim() === d.text)) arr.push(it);
    }
  }
  commit(); renderAll();
  toast(d.kind === 'block' ? '기간 블록을 옮겼어요' : `"${d.text}"을(를) 옮겼어요`, '되돌리기', () => { const o = JSON.parse(before); data.plans = o.plans; data.blocks = o.blocks; commit(); renderAll(); });
}
let press = null;
ov.addEventListener('touchstart', (e) => {
  if (!e.target.closest('.g-track') || e.touches.length > 1) return;
  if (e.target.closest('.g-bar')) return;   // 블록·형광펜은 길게 눌러도 그 블록이 열리게
  const t = e.touches[0];
  const c = cellOf(t.clientX, t.clientY); if (!c) return;
  press = { x: t.clientX, y: t.clientY, timer: setTimeout(() => { if (!press) return; press.active = true; startSel(c); navigator.vibrate?.(15); }, 350) };
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!press) return;
  const t = e.touches[0];
  if (!press.active) { if (Math.hypot(t.clientX - press.x, t.clientY - press.y) > 8) { clearTimeout(press.timer); press = null; } return; }
  e.preventDefault(); moveSel(cellOf(t.clientX, t.clientY));
}, { passive: false });
document.addEventListener('touchend', (e) => {
  if (!press) return;
  clearTimeout(press.timer);
  if (press.active) { e.preventDefault(); endSel(true); }
  press = null;
}, { passive: false });
document.addEventListener('touchcancel', () => { if (press) { clearTimeout(press.timer); press = null; if (sel) { sel = null; selected = []; paintSel(); $('sel-tip').hidden = true; } } });
ov.addEventListener('contextmenu', (e) => { if (press?.active || sel) e.preventDefault(); });

let multi = null;
function openMulti(list) {
  if (list.length === 1) { selected = []; paintSel(); return openCell(list[0].y, list[0].m); }
  multi = list;
  $('multi-range').textContent = rangeText(list);
  $('multi-text').value = '';
  renderMultiExisting();
  $('multi-modal').hidden = false;
  setTimeout(() => $('multi-text').focus(), 30);
}
function multiExisting() {
  const map = new Map();
  for (const { y, m } of multi || []) for (const it of data.plans[y]?.months[m] || []) {
    if (!map.has(it.text)) map.set(it.text, []);
    map.get(it.text).push({ y, m, id: it.id });
  }
  return map;
}
function renderMultiExisting() {
  const map = multiExisting();
  $('multi-existing').hidden = !map.size;
  $('multi-existing-list').innerHTML = [...map].map(([t, cells], i) =>
    `<li><span class="mx-text">${esc(t)}</span><small>${esc(cellsText(cells))}</small><button type="button" class="btn small danger" data-mx="${i}">지우기</button></li>`).join('');
}
$('multi-existing-list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mx]'); if (!b) return;
  const [t, cells] = [...multiExisting()][Number(b.dataset.mx)] || [];
  if (!cells) return;
  removeItems(cells, `"${t}" ${cells.length}칸 삭제됨`); renderMultiExisting();
});
$('multi-clear').addEventListener('click', () => {
  const cells = [...multiExisting().values()].flat(); if (!cells.length) return;
  if (!confirm(`선택한 칸의 계획 ${cells.length}개를 모두 지울까요?`)) return;
  removeItems(cells, `계획 ${cells.length}개 삭제됨`); renderMultiExisting();
});
function closeMulti() { multi = null; $('multi-modal').hidden = true; selected = []; paintSel(); }
$('multi-form').addEventListener('submit', (e) => {
  e.preventDefault(); if (!multi) return;
  const lines = $('multi-text').value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.slice(0, 200));
  if (!lines.length) { $('multi-text').focus(); return; }
  const gs = lines.map(() => uid());
  const c = parseWon($('multi-cost').value);
  for (const { y, m } of multi) lines.forEach((t, i) => items(y, m).push({ id: uid(), text: t, done: false, g: gs[i], ...(c ? { cost: c } : {}) }));
  $('multi-cost').value = '';
  const n = multi.length; commit(); closeMulti(); renderAll();
  toast(`${n}칸에 ${lines.length}개씩 추가했어요`);
});
$('multi-text').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('multi-form').requestSubmit(); });
$('multi-close').addEventListener('click', closeMulti);
$('multi-cancel').addEventListener('click', closeMulti);
$('multi-modal').addEventListener('click', (e) => { if (e.target === $('multi-modal')) closeMulti(); });
$('year-add-next').addEventListener('click', () => { const y = data.years[data.years.length - 1] + 1; data.years.push(y); commit(); renderAll(); toast(`${y}년을 추가했어요`); const s = document.querySelector('.overview-scroll'); s.scrollTo({ left: s.scrollWidth, behavior: 'smooth' }); });
$('year-add-prev').addEventListener('click', () => { const y = data.years[0] - 1; data.years.unshift(y); commit(); renderAll(); toast(`${y}년을 추가했어요`); document.querySelector('.overview-scroll').scrollTo({ left: 0, behavior: 'smooth' }); });

$('year-prev').addEventListener('click', () => { const i = data.years.indexOf(curYear); if (i > 0) goYear(data.years[i - 1]); });
$('year-next').addEventListener('click', () => { const i = data.years.indexOf(curYear); if (i < data.years.length - 1) goYear(data.years[i + 1]); });
/* 연도 지우기 (되돌리기 가능) */
function removeYear(y) {
  if (data.years.length <= 1 || !data.years.includes(y)) return false;
  const years = data.years.slice(), pl = data.plans[y];
  data.years = data.years.filter((x) => x !== y); delete data.plans[y];
  commit();
  if (curView === 'year' && curYear === y) { history.pushState(null, '', '#all'); show('all'); } else renderAll();
  toast(`${y}년을 지웠어요`, '되돌리기', () => { data.years = years; if (pl) data.plans[y] = pl; commit(); renderAll(); renderYearsModal(); });
  return true;
}
$('year-remove').addEventListener('click', () => removeYear(curYear));
function renderYearsModal() {
  if ($('years-modal').hidden) return;
  const one = data.years.length <= 1;
  $('years-list').innerHTML = data.years.map((y) => {
    const c = yearCount(y), blocks = (data.blocks || []).filter((b) => b.from.slice(0, 4) <= String(y) && b.to.slice(0, 4) >= String(y)).length;
    const info = [c.total ? `계획 ${c.total}개` : '', blocks ? `기간 블록 ${blocks}개` : '', data.plans[y]?.goal ? '목표 있음' : ''].filter(Boolean).join(' · ') || '비어 있음';
    return `<li><b>${y}년</b><small>${info}</small><button type="button" class="btn small danger" data-yr-del="${y}" ${one ? 'disabled' : ''} aria-label="${y}년 지우기">지우기</button></li>`;
  }).join('');
  $('years-note').textContent = one ? '연도는 하나 이상 있어야 해요.' : '지운 연도의 계획·메모·목표도 같이 지워져요. 기간 블록은 남아요. 지운 직후에는 되돌릴 수 있어요.';
}
$('year-manage').addEventListener('click', () => { $('years-modal').hidden = false; renderYearsModal(); });
const closeYears = () => { $('years-modal').hidden = true; };
$('years-close').addEventListener('click', closeYears);
$('years-done').addEventListener('click', closeYears);
$('years-modal').addEventListener('click', (e) => { if (e.target === $('years-modal')) return closeYears(); const b = e.target.closest('[data-yr-del]'); if (b && removeYear(Number(b.dataset.yrDel))) renderYearsModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('years-modal').hidden) closeYears(); });
$('year-goal-text').addEventListener('input', (e) => { plan(curYear).goal = e.target.value; commit(); });

const months = $('months');
bindItems(months, () => { const f = document.activeElement; renderYear(); renderOverview(); restoreFocus(f); });
months.addEventListener('submit', (e) => {
  const f = e.target.closest('.item-add'); if (!f) return; e.preventDefault();
  const input = f.querySelector('input'), v = input.value.trim(); if (!v) return;
  const it = { id: uid(), text: v, done: false }, y = Number(f.dataset.y);
  items(f.dataset.y, f.dataset.m).push(it);
  const c = parseWon(f.querySelector('.cost-in').value) || groupCost(it, y);
  if (c) setCost(it, y, c);
  commit();
  renderYear(); renderOverview();
  months.querySelector(`.item-add[data-m="${f.dataset.m}"] input`)?.focus();
});
months.addEventListener('input', (e) => {
  const t = e.target; if (!t.dataset.memoM) return;
  plan(t.dataset.memoY).memos[t.dataset.memoM] = t.value; commit();
});
function restoreFocus(prev) {
  if (!prev || document.body.contains(prev)) return;
  const li = prev.closest?.('.item'); if (!li) return;
  const again = document.querySelector(`.item[data-id="${CSS.escape(li.dataset.id)}"] ${prev.classList.contains('txt') ? '.txt' : 'input[type=checkbox]'}`);
  again?.focus();
}

bindItems($('cell-items'), () => renderCell());
$('cell-add').addEventListener('submit', (e) => {
  e.preventDefault(); if (!modal) return;
  const v = $('cell-input').value.trim(); if (!v) return;
  const it = { id: uid(), text: v, done: false };
  const c = parseWon($('cell-cost').value);
  items(modal.y, modal.m).push(it);
  const prev = groupCost(it, modal.y);
  if (c || prev) setCost(it, modal.y, c || prev);
  commit();
  $('cell-input').value = ''; $('cell-cost').value = ''; renderCell(); $('cell-input').focus();
});
$('cell-memo').addEventListener('input', (e) => { if (modal) { plan(modal.y).memos[modal.m] = e.target.value; commit(); } });
$('cell-close').addEventListener('click', closeCell);
$('cell-done').addEventListener('click', closeCell);
$('cell-goto').addEventListener('click', () => { const y = modal.y; modal.back = null; closeCell(); goYear(y); });
$('cell-modal').addEventListener('click', (e) => { if (e.target === $('cell-modal')) closeCell(); });

// ⋯ 메뉴
document.addEventListener('click', (e) => { const d = $('more-tools'); if (d.open && !d.contains(e.target)) d.open = false; });
$('backup-save').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `my-year-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  $('more-tools').open = false;
});
// 계획 추가 파일(kind: 'myyear-patch'): 지금 기록은 그대로 두고, 고른 항목만 빼고 새 항목을 더해요.
function applyPatch(p) {
  const rm = Array.isArray(p.removeIf) ? p.removeIf.filter((k) => typeof k === 'string' && k) : [];
  const hit = (t) => rm.some((k) => String(t).includes(k));
  let removed = 0, added = 0;
  const before = JSON.stringify(data);
  if (rm.length) for (const y of Object.keys(data.plans)) {
    const pl = data.plans[y];
    for (const m of MONTHS) {
      const l = pl.months[m];
      if (l) { const keep = l.filter((it) => !hit(it.text)); removed += l.length - keep.length; if (keep.length) pl.months[m] = keep; else delete pl.months[m]; }
      if (pl.memos?.[m] && hit(pl.memos[m])) delete pl.memos[m];
    }
    if (pl.goal && hit(pl.goal)) pl.goal = '';
  }
  for (const [ys, v] of Object.entries(p.add || {})) {
    const y = Number(ys);
    if (!Number.isInteger(y) || !v || typeof v !== 'object') continue;
    if (!data.years.includes(y)) { data.years.push(y); data.years.sort((a, b) => a - b); }
    const pl = plan(y);
    if (typeof v.goal === 'string') pl.goal = v.goal.slice(0, 2000);
    for (const [ms, list] of Object.entries(v.months || {})) {
      const m = Number(ms); if (!MONTHS.includes(m) || !Array.isArray(list)) continue;
      const arr = items(y, m);
      for (const t of list) {
        if (typeof t !== 'string' || !t || arr.some((it) => it.text === t)) continue;
        arr.push({ id: uid(), text: t.slice(0, 200), done: false, g: 'p' + y + ':' + t.slice(0, 60) }); added++;
      }
    }
    for (const [ms, memo] of Object.entries(v.memos || {})) {
      const m = Number(ms); if (MONTHS.includes(m) && typeof memo === 'string') pl.memos[m] = memo.slice(0, 2000);
    }
  }
  // 시험 정보 채우기: 같은 id의 시험에 일정·응시료·메모 등을 덮어씀 (다른 기록은 그대로)
  let exFilled = 0;
  for (const u of Array.isArray(p.exams) ? p.exams : []) {
    const x = (data.exams || []).find((v) => v.id === u?.id);
    if (!x) {
      // 없는 시험이면 새로 추가 (이름이 같은 시험이 이미 있으면 건너뜀)
      if (u?.name && !(data.exams || []).some((v) => v.name === u.name)) {
        (data.exams ||= []).push({ id: u.id || uid(), name: u.name, done: false, studyFrom: '', studyTo: '', studyAvg: '', fee: 0, academy: 0, etcCost: 0, academyNote: '', sessions: [], extras: [], memo: '', cat: '', validFor: '', passDate: '', late: false, needBy: '', ...u });
        if (u.cat && !(data.examCats ||= []).includes(u.cat)) data.examCats.push(u.cat);
        exFilled++;
      }
      continue;
    }
    for (const k of ['name', 'sessions', 'fee', 'etcCost', 'studyAvg', 'validFor', 'memo']) if (k in u) x[k] = u[k];
    exFilled++;
  }
  if (exFilled) { const v = validate(data); if (v) data = v; }
  const msg = exFilled && !added && !removed ? `시험 정보 채우기 파일이에요. 시험 ${exFilled}개의 일정·응시료·메모를 채우거나 새로 넣을까요? (나머지 기록은 그대로 둬요 · 잘못되면 Ctrl+Z로 되돌릴 수 있어요)`
    : `계획 추가 파일이에요. 기존 항목 ${removed}개를 빼고 새 항목 ${added}개를 더할까요?${exFilled ? ` 시험 ${exFilled}개 정보도 채워요.` : ''} (나머지 기록은 그대로 둬요)`;
  if (!confirm(msg)) { data = validate(JSON.parse(before)) || data; renderAll(); return; }
  commit(); renderAll(); toast(exFilled && !added ? `시험 ${exFilled}개 정보를 채웠어요` : `${added}개를 추가했어요`);
}
$('backup-load').addEventListener('click', () => { $('backup-file').click(); $('more-tools').open = false; });
// 백업 파일·계획 추가 파일·링크 모두 이 함수로 불러와요.
async function importText(text) {
  try {
    const raw = JSON.parse(text);
    if (raw?.kind === 'myyear-patch') { applyPatch(raw); return; }
    const d = validate(raw);
    if (!d) throw Error();
    if (!confirm('백업 파일로 지금 기록을 바꿀까요? 현재 내용은 사라져요.')) return;
    data = d; commit(); renderAll(); toast('백업을 불러왔어요');
  } catch { alert('올바른 연도 계획 백업 파일이 아니에요.'); }
}
$('backup-file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  importText(await f.text());
});
$('room-leave').addEventListener('click', () => { if (!confirm('이 기기에서 기록방을 나갈까요? 기록은 클라우드에 그대로 남아요.')) return; RoomTabs.drop($('title-room').textContent); localStorage.removeItem(ROOM_KEY); localStorage.removeItem(DATA_KEY); location.hash = ''; location.reload(); });
$('cloud-reload').addEventListener('click', () => {
  if (confirm('최신 기록을 불러오면 이 화면에서 저장되지 않은 변경은 사라져요. 먼저 백업 파일을 저장할까요?')) $('backup-save').click();
  cloud.refresh(true);
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cloud.refresh(false); });

let toastTimer;
function toast(t, actionLabel, action) {
  const el = $('toast'); el.textContent = t;
  if (actionLabel) { const b = document.createElement('button'); b.type = 'button'; b.textContent = actionLabel; b.addEventListener('click', () => { el.classList.remove('show'); action(); }); el.append(b); }
  el.classList.toggle('has-action', !!actionLabel); el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), actionLabel ? 5000 : 2200);
}

/* ---------------- 할 일 ---------------- */
let todoFilter = 'all', lastTodos = null;
/* 할 일 기간: 언제부터 언제까지 */
const todayKey = () => { const d = new Date(); return dkey(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const dayDiff = (a, b) => Math.round((dparse(b) - dparse(a)) / 86400000);
const shortD = (k) => { const [y, m, d] = k.split('-').map(Number); return `${y !== new Date().getFullYear() ? y + '.' : ''}${m}.${d}`; };
function todoWhen(t) {
  if (!t.from && !t.to) return { label: '', cls: '' };
  const range = t.from && t.to ? (t.from === t.to ? shortD(t.to) : `${shortD(t.from)} ~ ${shortD(t.to)}`) : t.to ? `~ ${shortD(t.to)}` : `${shortD(t.from)} ~`;
  if (t.done) return { label: range, cls: 'done' };
  const today = todayKey();
  if (t.to && t.to < today) return { label: range, badge: `${dayDiff(t.to, today)}일 지남`, cls: 'over' };
  if (t.to === today) return { label: range, badge: '오늘까지', cls: 'today' };
  if (t.from && t.from > today) { const n = dayDiff(today, t.from); return { label: range, badge: n === 1 ? '내일 시작' : `${n}일 뒤 시작`, cls: 'later' }; }
  if (t.to) {
    const n = dayDiff(today, t.to);
    let pct = null;
    if (t.from) { const all = dayDiff(t.from, t.to) + 1; pct = Math.min(100, Math.max(0, Math.round(((dayDiff(t.from, today) + 1) / all) * 100))); }
    return { label: range, badge: `D-${n}`, cls: n <= 3 ? 'soon' : 'on', pct };
  }
  return { label: range, badge: '진행 중', cls: 'on' };
}
let todoEdit = null;
function renderTodos() {
  const list = data.todos || (data.todos = []);
  const filtered = list.filter((t) => todoFilter === 'all' || (todoFilter === 'done' ? t.done : !t.done));
  // 끝내는 날이 빠른 순 (날짜 없는 건 뒤, 완료는 맨 아래)
  const order = new Map(list.map((t, i) => [t.id, i]));
  const shown = doneLast(filtered.slice().sort((a, b) => (a.to || '9999') .localeCompare(b.to || '9999') || (a.from || '9999').localeCompare(b.from || '9999') || order.get(a.id) - order.get(b.id)));
  const done = list.filter((t) => t.done).length;
  $('todo-count').textContent = list.length ? `완료 ${done} / ${list.length}` : '';
  $('todo-items').innerHTML = shown.map((t) => {
    const w = todoWhen(t), editing = todoEdit === t.id;
    const meta = editing
      ? `<div class="t-edit"><label><span>시작</span><input type="date" class="t-from" value="${t.from || ''}" aria-label="${esc(t.text)} 시작하는 날"></label><span class="t-dash">~</span><label><span>끝</span><input type="date" class="t-to" value="${t.to || ''}" aria-label="${esc(t.text)} 끝내는 날"></label><button type="button" class="btn small" data-t-ok>확인</button>${t.from || t.to ? '<button type="button" class="btn small ghost" data-t-clear>기간 지우기</button>' : ''}</div>`
      : `<button type="button" class="t-when ${w.cls}${w.label ? '' : ' empty'}" data-t-edit aria-label="${esc(t.text)} 기간 ${w.label ? '고치기: ' + w.label : '정하기'}">${w.label ? `<span class="t-range">📅 ${w.label}</span>${w.badge ? `<b class="t-badge">${w.badge}</b>` : ''}${w.pct != null ? `<i class="t-bar"><i style="width:${w.pct}%"></i></i>` : ''}` : '＋ 기간'}</button>`;
    return `<li class="item todo${t.done ? ' done' : ''} ${w.cls}" data-tid="${esc(t.id)}">
    <input type="checkbox" ${t.done ? 'checked' : ''} aria-label="${esc(t.text)} 완료">
    <div class="t-main"><input type="text" class="txt" value="${esc(t.text)}" maxlength="300" aria-label="할 일 내용">${meta}</div>
    <button type="button" class="del" aria-label="${esc(t.text)} 삭제">×</button></li>`;
  }).join('');
  $('todo-items').dataset.empty = !list.length ? '아직 할 일이 없어요' : (shown.length ? '' : '해당하는 할 일이 없어요');
  $('todo-clear-done').disabled = !done; $('todo-clear-all').disabled = !list.length;
  document.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === todoFilter)));
}
const todoOf = (el) => data.todos.find((t) => t.id === el.closest('[data-tid]')?.dataset.tid);
function removeTodos(pred, label) {
  const before = data.todos.slice();
  const keep = data.todos.filter((t) => !pred(t));
  if (keep.length === before.length) return;
  lastTodos = before; data.todos = keep; commit(); renderTodos();
  toast(label, '되돌리기', () => { if (!lastTodos) return; data.todos = lastTodos; lastTodos = null; commit(); renderTodos(); toast('되돌렸어요'); });
}
$('todo-add').addEventListener('submit', (e) => {
  e.preventDefault(); const v = $('todo-input').value.trim(); if (!v) return;
  let f = $('todo-from').value, t = $('todo-to').value;
  if (f && t && t < f) { toast('끝내는 날이 시작보다 빨라요'); $('todo-to').focus(); return; }
  data.todos.push({ id: uid(), text: v.slice(0, 300), done: false, ...(f ? { from: f } : {}), ...(t ? { to: t } : {}) }); $('todo-input').value = '';
  if (todoFilter === 'done') todoFilter = 'all';
  commit(); renderTodos(); $('todo-input').focus();
});
$('todo-items').addEventListener('change', (e) => {
  const t = todoOf(e.target); if (!t) return;
  if (e.target.classList.contains('t-from') || e.target.classList.contains('t-to')) {
    const row = e.target.closest('.t-edit'), f = row.querySelector('.t-from').value, to = row.querySelector('.t-to').value;
    if (f) t.from = f; else delete t.from;
    if (to) t.to = f && to < f ? f : to; else delete t.to;
    if (f && to && to < f) row.querySelector('.t-to').value = f;
    commit(); return;
  }
  if (e.target.type === 'checkbox') { t.done = e.target.checked; commit(); renderTodos(); }
  else if (e.target.classList.contains('txt')) { const v = e.target.value.trim(); if (!v) removeTodos((x) => x === t, `"${t.text}" 삭제됨`); else { t.text = v; commit(); } }
});
$('todo-items').addEventListener('input', (e) => { const t = todoOf(e.target); if (t && e.target.classList.contains('txt') && e.target.value.trim()) { t.text = e.target.value.trim(); commit(); } });
$('todo-items').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList.contains('txt')) { e.preventDefault(); e.target.blur(); } });
$('todo-items').addEventListener('click', (e) => {
  const t = todoOf(e.target); if (!t) return;
  if (e.target.closest('[data-t-edit]')) { todoEdit = t.id; renderTodos(); document.querySelector(`[data-tid="${CSS.escape(t.id)}"] .${t.from ? 't-to' : 't-from'}`)?.focus(); return; }
  if (e.target.closest('[data-t-ok]')) { todoEdit = null; renderTodos(); return; }
  if (e.target.closest('[data-t-clear]')) { delete t.from; delete t.to; todoEdit = null; commit(); renderTodos(); return; }
});
$('todo-items').addEventListener('click', (e) => { const d = e.target.closest('.del'); if (!d) return; const t = todoOf(d); if (t) removeTodos((x) => x === t, `"${t.text}" 삭제됨`); });
document.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => { todoFilter = b.dataset.filter; renderTodos(); }));
// 빠른 기간: 오늘 / 이번 주(일요일까지) / 이번 달 / 올해
document.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
  const d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1, today = todayKey();
  let to = today;
  if (b.dataset.quick === 'week') { const e = new Date(d); e.setDate(d.getDate() + ((7 - d.getDay()) % 7)); to = dkey(e.getFullYear(), e.getMonth() + 1, e.getDate()); }
  if (b.dataset.quick === 'month') to = dkey(y, m, dim(y, m));
  if (b.dataset.quick === 'year') to = dkey(y, 12, 31);
  if (b.dataset.quick === 'none') { $('todo-from').value = ''; $('todo-to').value = ''; }
  else { $('todo-from').value = today; $('todo-to').value = to; }
  $('todo-input').focus();
}));
$('todo-clear-done').addEventListener('click', () => { const n = data.todos.filter((t) => t.done).length; if (n) removeTodos((t) => t.done, `완료한 일 ${n}개 삭제됨`); });
$('todo-clear-all').addEventListener('click', () => { const n = data.todos.length; if (n && confirm(`할 일 ${n}개를 모두 지울까요?`)) removeTodos(() => true, `할 일 ${n}개 삭제됨`); });

/* ---------------- 만다라트 ---------------- */
// cells[블록][칸], 블록·칸 모두 0~8, 4가 가운데. 가운데 블록의 칸 i ↔ 블록 i의 가운데 칸은 같은 내용
const blankMandal = () => ({ id: uid(), cells: Array.from({ length: 9 }, () => Array(9).fill('')) });
let lastMandal = null;
function renderMandals() {
  const ms = data.mandals || (data.mandals = []);
  $('mandal-empty').hidden = ms.length > 0;
  $('mandal-list').innerHTML = ms.map((md, n) => {
    const title = md.cells[4][4].trim();
    let grid = '';
    for (let b = 0; b < 9; b++) {
      grid += `<div class="m-block${b === 4 ? ' core' : ''}">`;
      for (let c = 0; c < 9; c++) {
        const v = md.cells[b][c];
        const cls = ['m-cell', c === 4 ? 'center' : '', b === 4 && c === 4 ? 'main' : '', v.length > 14 ? 'small' : ''].filter(Boolean).join(' ');
        grid += `<div class="${cls}" contenteditable="plaintext-only" spellcheck="false" data-b="${b}" data-c="${c}" role="textbox" aria-label="${b === 4 && c === 4 ? '핵심 목표' : (b === 4 || c === 4) ? '세부 목표' : '실천 항목'}">${esc(v)}</div>`;
      }
      grid += '</div>';
    }
    return `<section class="mandal-wrap" data-mid="${esc(md.id)}">
      <div class="mandal-bar"><b>${title ? esc(title) : `만다라트 ${n + 1}`}</b>
        <span class="mandal-actions"><button type="button" class="btn small" data-mclear>내용 비우기</button><button type="button" class="btn small danger" data-mdel>삭제</button></span></div>
      <div class="mandal">${grid}</div></section>`;
  }).join('');
  document.querySelectorAll('.m-cell').forEach((el) => { if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true'; });
}
const mandalOf = (el) => data.mandals.find((m) => m.id === el.closest('[data-mid]')?.dataset.mid);
$('mandal-add').addEventListener('click', () => {
  data.mandals.push(blankMandal()); commit(); renderMandals();
  const last = document.querySelector('.mandal-wrap:last-child .m-block.core .m-cell.main');
  last?.scrollIntoView({ behavior: 'smooth', block: 'center' }); last?.focus();
});
$('mandal-list').addEventListener('input', (e) => {
  const el = e.target.closest('.m-cell'); if (!el) return;
  const md = mandalOf(el); if (!md) return;
  const b = Number(el.dataset.b), c = Number(el.dataset.c), v = el.innerText.replace(/\n+/g, ' ').slice(0, 100);
  md.cells[b][c] = v;
  // 세부 목표 자동 연결
  let tb = -1, tc = -1;
  if (b === 4 && c !== 4) { tb = c; tc = 4; } else if (c === 4 && b !== 4) { tb = 4; tc = b; }
  if (tb >= 0) { md.cells[tb][tc] = v; const t = el.closest('.mandal').querySelector(`.m-cell[data-b="${tb}"][data-c="${tc}"]`); if (t) t.textContent = v; }
  if (b === 4 && c === 4) el.closest('.mandal-wrap').querySelector('.mandal-bar b').textContent = v.trim() || '만다라트';
  el.classList.toggle('small', v.length > 14);
  commit();
});
$('mandal-list').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.closest('.m-cell')) { e.preventDefault(); e.target.blur(); } });
$('mandal-list').addEventListener('paste', (e) => { if (!e.target.closest('.m-cell')) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text') || '').replace(/\s+/g, ' ')); });
$('mandal-list').addEventListener('click', (e) => {
  const del = e.target.closest('[data-mdel]'), clr = e.target.closest('[data-mclear]');
  if (!del && !clr) return;
  const md = mandalOf(e.target); if (!md) return;
  const name = md.cells[4][4].trim() || '이 만다라트';
  const before = JSON.parse(JSON.stringify(data.mandals));
  if (del) { if (!confirm(`"${name}"를 삭제할까요?`)) return; data.mandals = data.mandals.filter((m) => m !== md); }
  else { if (!confirm(`"${name}"의 모든 칸을 비울까요?`)) return; md.cells = blankMandal().cells; }
  lastMandal = before; commit(); renderMandals();
  toast(del ? '만다라트를 삭제했어요' : '모든 칸을 비웠어요', '되돌리기', () => { if (!lastMandal) return; data.mandals = lastMandal; lastMandal = null; commit(); renderMandals(); toast('되돌렸어요'); });
});

/* ---------------- 기록방 나가기 · 완전 삭제 ---------------- */
$('footer-leave').addEventListener('click', () => $('room-leave').click());
function closeRoomDel() { $('room-del-modal').hidden = true; $('room-delete').focus(); }
$('room-delete').addEventListener('click', () => {
  $('room-del-name').textContent = `"${$('title-room').textContent}"`;
  $('room-del-password').value = ''; $('room-del-error').textContent = '';
  $('room-del-submit').disabled = false;
  $('room-del-also').checked = false; $('room-del-also-wrap').hidden = true;
  $('room-del-note').hidden = false; $('room-del-note').textContent = '같은 이름의 PLAN 기록방이 있는지 확인하는 중…';
  const nm = $('title-room').textContent;
  (window.MyRooms?.roomExists ? window.MyRooms.roomExists('plan', nm) : Promise.resolve(false)).then((yes) => {
    if ($('room-del-modal').hidden || $('title-room').textContent !== nm) return;
    $('room-del-also-wrap').hidden = !yes; $('room-del-note').hidden = yes;
    $('room-del-note').textContent = '같은 이름의 PLAN 기록방은 없어요.';
  }).catch(() => { $('room-del-note').textContent = '같은 이름의 PLAN 기록방은 지워지지 않아요.'; });
  $('room-del-modal').hidden = false;
  setTimeout(() => $('room-del-password').focus(), 30);
});
$('room-del-backup').addEventListener('click', () => $('backup-save').click());
$('room-del-cancel').addEventListener('click', closeRoomDel);
$('room-del-modal').addEventListener('click', (e) => { if (e.target === $('room-del-modal')) closeRoomDel(); });
$('room-del-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('room-del-password').value; if (!pw) return;
  const name = $('title-room').textContent;
  const also = $('room-del-also').checked && !$('room-del-also-wrap').hidden;
  if (!confirm(also ? `"${name}" 기록방을 YEAR와 PLAN 둘 다 정말 모두 지울까요?\n(연도 계획·할 일·시험 + 주간 계획·식단·습관·루틴·가계부)` : `"${name}" 기록방의 연도 계획을 정말 모두 지울까요?`)) return;
  $('room-del-submit').disabled = true; $('room-del-error').textContent = '';
  try {
    await cloud.remove(pw);
    try { localStorage.removeItem(ROOM_KEY); localStorage.removeItem(DATA_KEY); } catch {}
    window.MyRooms?.dropSite?.(name, 'year');
    RoomTabs.drop(name);
    let planMsg = '';
    if (also) {
      try { await window.MyRooms.deleteRoom('plan', name, pw); planMsg = '\nPLAN 기록방도 같이 지웠어요.'; }
      catch (x) { planMsg = '\nPLAN 기록방은 지우지 못했어요: ' + (x.message.includes('CONFLICT') ? 'PLAN이 다른 곳에서 막 바뀌었어요. PLAN에서 따로 지워 주세요.' : x.message); }
    }
    alert('기록방을 삭제했어요. 같은 이름으로 다시 들어가면 빈 기록으로 시작해요.' + planMsg);
    location.hash = ''; location.reload();
  } catch (err) {
    const m = err.message || '';
    $('room-del-error').textContent = m.includes('WRONG_PASSWORD') ? '비밀번호가 틀렸어요.'
      : m.includes('CONFLICT') ? '다른 기기에서 먼저 바뀌었어요. [최신 기록 불러오기] 후 다시 시도하세요.'
      : '삭제하지 못했어요: ' + m;
    $('room-del-submit').disabled = false;
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('room-del-modal').hidden) closeRoomDel(); });

/* ---------------- 링크로 불러오기 ----------------
   주소 끝에 #import=<내용>&room=<기록방 이름> 을 붙여 열면, 그 기록방을 열고 내용을 불러와요.
   <내용> = JSON을 gzip으로 압축한 뒤 base64url로 바꾼 글자. 서버로 전송되지 않는 # 뒤에만 있어요.
   불러오기 전에 항상 확인 창이 떠요. */
const linkImport = (() => {
  const m = /^#import=([A-Za-z0-9_-]+)(?:&room=([^&]*))?$/.exec(location.hash);
  if (!m) return null;
  history.replaceState(null, '', location.pathname + location.search);
  let room = null;
  try { room = m[2] ? decodeURIComponent(m[2]).normalize('NFC').trim() : null; } catch {}
  return { data: m[1], room: room || null, done: false };
})();
async function linkText(b64) {
  let s = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  return await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
async function runLinkImport() {
  if (!linkImport || linkImport.done) return;
  linkImport.done = true;
  let text;
  try { text = await linkText(linkImport.data); } catch { alert('링크의 계획을 읽지 못했어요. 파일로 불러와 주세요.'); return; }
  importText(text);
}

/* ---------------- 시작 ---------------- */
const saved = linkImport?.room || localStorage.getItem(ROOM_KEY);
if (linkImport && !saved) $('login-status').textContent = '기록방을 열면 링크의 계획을 불러와요.';
const planRoom = localStorage.getItem('myplan-room-name');   // 주간 플래너에서 쓰던 이름 (같은 사이트 주소라 공유됨)
if (saved) { $('room-name').value = saved; cloud.open(saved); }
else if (planRoom && document.getElementById('recent-rooms').hidden) { $('room-name').value = planRoom; $('login-status').textContent = '주간 플래너에서 쓰던 이름을 미리 넣어 뒀어요. 맞으면 [기록방 열기]를 누르세요.'; }

/* 날짜·달 칸: 연도를 4자리까지만 (브라우저 기본은 6자리까지 쳐짐) */
(() => {
  const fix = (el) => {
    if (!el || el.dataset.yfix) return; el.dataset.yfix = '1';
    if (el.type === 'month') { if (!el.min) el.min = '2000-01'; if (!el.max) el.max = '2099-12'; }
    else if (el.type === 'date') { if (!el.min) el.min = '2000-01-01'; if (!el.max) el.max = '2099-12-31'; }
  };
  const all = (root) => root.querySelectorAll?.('input[type=date], input[type=month]').forEach(fix);
  all(document);
  new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches?.('input[type=date], input[type=month]')) fix(n); all(n); } }).observe(document.documentElement, { childList: true, subtree: true });
  // 그래도 이상한 연도가 들어가면 비우고 알려 줌
  document.addEventListener('change', (e) => {
    const el = e.target; if (!el.matches?.('input[type=date], input[type=month]') || !el.value) return;
    const y = Number(el.value.slice(0, 4));
    if (!(y >= 2000 && y <= 2099) || el.value.length > (el.type === 'month' ? 7 : 10)) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); toast('연도는 2000~2099년 사이 4자리로 넣어 주세요'); }
  }, true);
})();
})();

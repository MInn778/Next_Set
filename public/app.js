const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// 무게가 모두 같으면 "60kg × 12, 12, 10", 섞여 있으면 "40kg×15, 60kg×12"
const fmtSets = sets => new Set(sets.map(s => s.weight)).size === 1
  ? `${sets[0].weight}kg × ${sets.map(s => s.reps).join(', ')}`
  : sets.map(s => `${s.weight}kg×${s.reps}`).join(', ');
const md = d => `${+d.slice(5, 7)}/${+d.slice(8)}`; // 2026-12-05 → 12/5

async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? '요청에 실패했습니다'), { status: res.status });
  return data;
}

// ---------- F1 로그인·가입 ----------
let signupMode = false;

$('auth-toggle').onclick = () => {
  signupMode = !signupMode;
  $('auth-submit').textContent = signupMode ? '회원가입' : '로그인';
  $('auth-toggle').textContent = signupMode ? '이미 계정이 있어요? 로그인' : '처음이세요? 회원가입';
  $('auth-error').textContent = '';
};

$('auth-form').onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    await api(signupMode ? '/api/signup' : '/api/login', { method: 'POST', body: Object.fromEntries(f) });
    e.target.reset();
    start();
  } catch (err) { $('auth-error').textContent = err.message; }
};

$('logout').onclick = async () => {
  await api('/api/logout', { method: 'POST' });
  $('app').hidden = true;
  $('auth').hidden = false;
};

// ---------- 화면 전환 ----------
document.querySelectorAll('.tab').forEach(tab => tab.onclick = () => {
  if (editDate) closeDay();
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t === tab));
  for (const v of ['today', 'history', 'chat', 'profile']) $(v).hidden = tab.dataset.view !== v;
  if (tab.dataset.view === 'history') loadHistory();
  if (tab.dataset.view === 'profile') loadProfile();
  if (tab.dataset.view === 'today') loadGoal(); // 프로필을 바꿨으면 시작 무게가 달라진다
});

// ---------- F2 세트 기록 + F3 다음 목표 ----------
async function loadGoal() {
  const { last, next, reason, source } = await api(`/api/exercises/${ex.id}/next`);
  $('goal-last').textContent = last
    ? `지난 운동: ${md(last.date)} · ${fmtSets(last.sets)}`
    : '지난 운동: 없음';
  const label = source === 'start' ? '시작 무게' : '오늘 목표';
  $('goal-target').innerHTML = `<small>${label}</small>${next ? `${next.weight}kg × ${next.reps}회` : '직접 정하기'}`;
  $('goal-credit').hidden = source !== 'start';
  $('goal-reason').textContent = reason;
  $('weight').value = next?.weight ?? '';
  $('reps').value = next?.reps ?? '';
}

async function loadToday() {
  const sets = await api(`/api/sets${editDate ? `?date=${editDate}` : ''}`);
  if (editDate) { // 지난 날짜 화면: 종목별로 묶어 세트마다 수정·삭제
    const groups = [];
    for (const s of sets) {
      let g = groups.find(g => g.id === s.exercise_id);
      if (!g) groups.push(g = { id: s.exercise_id, name: s.name, sets: [] });
      g.sets.push(s);
    }
    $('today-sets').innerHTML = groups.length
      ? groups.map(g => `<li class="edit"><b>${esc(g.name)}</b>${g.sets.map((s, i) => setRow(g, s, i)).join('')}</li>`).join('')
      : '<li class="muted">이 날 기록이 없어요</li>';
    return;
  }
  const count = {};
  $('today-sets').innerHTML = sets.length ? sets.map(s => {
    const n = count[s.exercise_id] = (count[s.exercise_id] ?? 0) + 1;
    return `<li><span><span class="badge">${n}</span>${esc(s.name)} · ${s.weight}kg × ${s.reps}회</span>
      <button data-id="${s.id}" aria-label="${esc(s.name)} ${n}세트 삭제">삭제</button></li>`;
  }).join('') : '<li class="muted">아직 기록한 세트가 없어요</li>';
  $('clear-today').hidden = !sets.length;
}

$('clear-today').onclick = async () => {
  if (!confirm('오늘 기록한 세트를 모두 삭제할까요? 되돌릴 수 없어요.')) return;
  await api('/api/sets', { method: 'DELETE' });
  loadToday();
  loadRecorded();
};

$('today-sets').onclick = async e => {
  const id = e.target.dataset?.id ?? e.target.dataset?.del;
  if (!id || !confirm('이 세트를 삭제할까요?')) return;
  await api(`/api/sets/${id}`, { method: 'DELETE' });
  loadToday();
  loadRecorded();
};
$('today-sets').onsubmit = async e => { // 지난 날짜 화면에서 세트 수정
  e.preventDefault();
  const f = e.target;
  try {
    await api(`/api/sets/${f.dataset.id}`, { method: 'PATCH', body: { weight: Number(f.weight.value), reps: Number(f.reps.value) } });
    f.classList.add('saved');
    setTimeout(() => f.classList.remove('saved'), 1200);
  } catch (err) { alert(err.message); }
};


$('set-form').onclick = e => { // −/+ 버튼
  const d = Number(e.target.dataset.d);
  if (!d) return;
  const input = $(e.target.dataset.for);
  input.value = Math.min(Number(input.max), Math.max(Number(input.min), (Number(input.value) || 0) + d));
  saveLabel();
};
// 세트 수가 2 이상이면 같은 무게·횟수로 한 번에 저장
let editDate = null; // 기록 탭에서 연 지난 날짜 (null = 오늘)
const WEEK = '일월화수목금토';
const dayName = d => `${md(d)} (${WEEK[new Date(`${d}T00:00`).getDay()]})`;
const saveLabel = () => {
  const n = Number($('count').value);
  $('set-save').textContent = `${editDate ? `${md(editDate)}에 ` : ''}${n > 1 ? `${n}세트 한 번에 저장` : '세트 저장'}`;
};
$('count').oninput = saveLabel;

function openDay(date) { // 오늘 화면을 그 날짜 기록 수정 화면으로
  editDate = date;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === 'history'));
  for (const v of ['today', 'history', 'chat', 'profile']) $(v).hidden = v !== 'today';
  $('day-bar').hidden = false;
  $('day-title').textContent = `${dayName(date)} 기록 수정`;
  $('goal').hidden = true;
  $('list-title').textContent = `${md(date)} 기록`;
  $('clear-today').hidden = true;
  $('set-error').textContent = '';
  const note = notes[date] ?? {};
  for (const k of ['title', 'body', 'remark']) $('note-form').elements[k].value = note[k] ?? '';
  $('note-msg').textContent = '';
  $('note-form').hidden = false;
  saveLabel();
  loadToday();
  scrollTo(0, 0);
}
function closeDay() {
  editDate = null;
  $('day-bar').hidden = true;
  $('goal').hidden = false;
  $('note-form').hidden = true;
  $('list-title').textContent = '오늘 기록';
  saveLabel();
  loadToday();
}
$('day-back').onclick = () => document.querySelector('.tab[data-view=history]').click();

$('set-form').onsubmit = async e => {
  e.preventDefault();
  const weight = Number($('weight').value), reps = Number($('reps').value), count = Number($('count').value);
  $('set-error').textContent = '';
  try {
    await api('/api/sets', { method: 'POST', body: { exercise_id: ex.id, weight, reps, count, ...(editDate && { date: editDate }) } });
    $('count').value = 1;
    saveLabel();
    loadToday();
    loadRecorded();
  } catch (err) { $('set-error').textContent = err.message; }
};

// ---------- F5 기록 조회 ----------
const setRow = (x, s, i) => {
  const who = `${esc(x.name)} ${i + 1}세트`;
  return `<form class="set-edit" data-id="${s.id}">
    <span class="badge">${i + 1}</span>
    <input name="weight" type="number" inputmode="decimal" min="0" max="500" step="0.5" value="${s.weight}" required aria-label="${who} 무게(kg)"><span>kg ×</span>
    <input name="reps" type="number" inputmode="numeric" min="1" max="100" step="1" value="${s.reps}" required aria-label="${who} 횟수"><span>회</span>
    <button aria-label="${who} 저장">저장</button>
    <button type="button" class="link danger" data-del="${s.id}" aria-label="${who} 삭제">삭제</button>
  </form>`;
};

const openDays = new Set(); // 펼쳐 둔 날짜 (다시 그려도 유지)
const notes = {}; // 날짜 → 운동 노트 (기록 탭에서 받아 둔 것)

async function loadHistory() {
  const exId = $('history-exercise').value;
  const days = await api(`/api/history?days=30${exId ? `&exercise_id=${exId}` : ''}`);
  for (const d of days) notes[d.date] = d.note;
  $('history-list').innerHTML = days.length ? days.map(d => {
    const names = d.exercises.map(x => x.name), n = d.note;
    const sum = n?.title ? `<b>${esc(n.title)}</b>` : esc(names.slice(0, 2).join(', ')) + (names.length > 2 ? ` 외 ${names.length - 2}` : '');
    const sets = d.exercises.reduce((n, x) => n + x.sets.length, 0);
    return `<details class="day card" data-date="${d.date}"${openDays.has(d.date) ? ' open' : ''}>
      <summary>
        <span class="day-date">${md(d.date)} <small>${WEEK[new Date(`${d.date}T00:00`).getDay()]}</small></span>
        <span class="day-sum">${sum}</span>
        <span class="day-cnt">${sets}세트</span>
      </summary>
      ${n?.body || n?.remark ? `<p class="day-note">${esc(n.body)}${n.remark ? `<span class="remark">특이사항: ${esc(n.remark)}</span>` : ''}</p>` : ''}
      <ul class="day-list">${d.exercises.map(x => `<li><b>${esc(x.name)}</b><span class="muted">${fmtSets(x.sets)}</span></li>`).join('')}</ul>
      <div class="day-actions"><button type="button" class="link" data-open="${d.date}">기록 수정 · 노트 →</button></div>
    </details>`;
  }).join('') : '<p class="muted">아직 기록이 없습니다</p>';
}
$('history-list').addEventListener('toggle', e => { // toggle은 버블링되지 않아 캡처로 받는다
  const d = e.target.dataset.date;
  if (d) e.target.open ? openDays.add(d) : openDays.delete(d);
}, true);
$('history-exercise').onchange = loadHistory;

$('note-form').onsubmit = async e => {
  e.preventDefault();
  const f = e.target.elements; // form.title은 입력칸이 아니라 폼 속성이라 elements로
  try {
    const { note } = await api('/api/history', { method: 'PUT', body: { date: editDate, title: f.title.value, body: f.body.value, remark: f.remark.value } });
    notes[editDate] = note;
    $('note-msg').textContent = note ? '노트를 저장했습니다' : '노트를 지웠습니다';
  } catch (err) { $('note-msg').textContent = err.message; }
};

$('history-list').onclick = e => { if (e.target.dataset?.open) openDay(e.target.dataset.open); };

// ---------- 시작 ----------
async function start() {
  const recorded = await loadRecorded();
  ex = recorded[0] ?? await api('/api/exercises?id=1'); // 가장 최근 종목, 없으면 1번
  $('ex-name').textContent = ex.name;
  $('auth').hidden = true;
  $('app').hidden = false;
  $('profile-user').textContent = `${(await api('/api/me')).username}로 로그인됨`;
  await Promise.all([loadGoal(), loadToday()]);
}

api('/api/me').then(start, () => { $('auth').hidden = false; });

// ---------- F6 내 정보 ----------
async function loadProfile() {
  const p = await api('/api/profile');
  for (const [k, v] of Object.entries(p)) $('profile-form').elements[k].value = v ?? '';
}

$('profile-form').onsubmit = async e => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target));
  $('profile-error').textContent = '';
  try {
    await api('/api/profile', { method: 'PUT', body: { ...f, height_cm: Number(f.height_cm), weight_kg: Number(f.weight_kg) } });
    $('profile-error').textContent = '저장했어요';
  } catch (err) { $('profile-error').textContent = err.message; }
};

// ---------- F7 운동 상담 챗봇 (대화는 브라우저에만) ----------
const chat = [];

function addMsg(role, text) {
  const div = document.createElement('div');
  div.className = `msg ${role}`;
  div.textContent = text; // textContent: AI 답변에 HTML이 섞여도 실행되지 않게
  $('chat-log').append(div);
  div.scrollIntoView({ block: 'end' });
  return div;
}

async function ask(text) {
  text = text.trim();
  if (!text || $('chat-send').disabled) return;
  chat.push({ role: 'user', text });
  addMsg('user', text);
  $('chat-input').value = '';
  $('chat-send').disabled = true;
  const thinking = addMsg('model', '생각 중…');
  try {
    const { reply, exercises } = await api('/api/chat', { method: 'POST', body: { messages: chat.slice(-6) } });
    thinking.textContent = reply;
    if (exercises?.length) { // 답변에 나온 종목마다 동작 보기 버튼
      const div = document.createElement('div');
      div.className = 'chips msg-ex';
      div.innerHTML = exercises.map(x => `<button type="button" data-motion="${x.id}">${esc(x.name)} 동작 보기</button>`).join('');
      $('chat-log').append(div);
    }
    chat.push({ role: 'model', text: reply });
  } catch (err) {
    thinking.className = 'msg error';
    thinking.textContent = err.message;
    chat.pop(); // 실패한 질문은 다음 요청 맥락에서 뺀다
  } finally {
    $('chat-send').disabled = false;
  }
}

$('chat-form').onsubmit = e => { e.preventDefault(); ask($('chat-input').value); };
$('chat-examples').onclick = e => { if (e.target.tagName === 'BUTTON') ask(e.target.textContent); };

// ---------- F8 종목 고르기 + 동작 보기 ----------
const EQUIP = { barbell: '바벨', dumbbell: '덤벨', cable: '케이블', machine: '머신', 'body only': '맨몸', 'e-z curl bar': 'EZ바' };
const PARTS = { chest: '가슴', back: '등', shoulders: '어깨', arms: '팔', legs: '하체', abs: '복근' };
const MUSCLES = {
  chest: '가슴', lats: '광배근', 'middle back': '등 중앙', 'lower back': '허리', traps: '승모근', shoulders: '어깨', biceps: '이두',
  triceps: '삼두', forearms: '전완', quadriceps: '대퇴사두', hamstrings: '햄스트링', glutes: '둔근', calves: '종아리',
  abductors: '외전근', adductors: '내전근', abdominals: '복근', neck: '목',
};
let ex, part = 'chest', listed = [];

function selectEx(e) {
  ex = e;
  $('ex-name').textContent = e.name;
  $('ex-browse').hidden = true;
  $('ex-change').setAttribute('aria-expanded', 'false');
  loadGoal();
}

async function loadRecorded() { // 기록한 종목: 최근 칩 5개 + 기록 탭 필터
  const list = await api('/api/exercises?recorded=1');
  $('ex-recent').innerHTML = list.slice(0, 5).map(x => `<button type="button" data-id="${x.id}">${esc(x.name)}</button>`).join('');
  $('ex-recent').list = list;
  const cur = $('history-exercise').value;
  $('history-exercise').innerHTML = '<option value="">전체</option>' + list.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
  $('history-exercise').value = cur;
  return list;
}
$('ex-recent').onclick = e => {
  const x = $('ex-recent').list.find(x => x.id === Number(e.target.dataset.id));
  if (x) selectEx(x);
};

async function loadList() {
  const text = $('ex-q').value.trim();
  const p = new URLSearchParams(text ? { q: text } : { part }); // 검색할 때는 모든 부위에서
  if ($('ex-all').checked) p.set('level', 'all');
  listed = await api(`/api/exercises?${p}`);
  $('ex-list').innerHTML = listed.length ? listed.map(x => `<li>
      <button type="button" class="pick" data-id="${x.id}">${esc(x.name)} <small>${EQUIP[x.equipment] ?? ''}${x.level === 'intermediate' ? ' · 중급' : ''}${part === 'all' && !text ? ` · ${PARTS[x.part]}` : ''}</small></button>
      <button type="button" class="link" data-motion="${x.id}">동작 보기</button></li>`).join('')
    : '<li class="muted">찾는 종목이 없어요</li>';
}

$('ex-change').onclick = () => {
  const open = $('ex-browse').hidden;
  $('ex-browse').hidden = !open;
  $('ex-change').setAttribute('aria-expanded', String(open));
  if (open) loadList();
};
$('ex-parts').onclick = e => {
  if (!e.target.dataset.part) return;
  part = e.target.dataset.part;
  $('ex-parts').querySelectorAll('button').forEach(b => b.classList.toggle('on', b === e.target));
  $('ex-q').value = '';
  loadList();
};
let searchWait;
$('ex-q').oninput = () => { clearTimeout(searchWait); searchWait = setTimeout(loadList, 250); };
$('ex-all').onchange = loadList;
$('ex-list').onclick = e => {
  const x = listed.find(x => x.id === Number(e.target.closest('.pick')?.dataset.id));
  if (x) selectEx(x);
};

async function showMotion(id) {
  const m = await api(`/api/exercises?id=${id}`);
  $('m-name').textContent = m.name;
  m.images.slice(0, 2).forEach((src, i) => { $(`m-img${i}`).src = src; $(`m-img${i}`).alt = `${m.name} ${i ? '끝' : '시작'} 자세`; });
  $('m-meta').textContent = [`부위 ${PARTS[m.part]}`, `주동근 ${(m.primary_muscles ?? []).map(x => MUSCLES[x] ?? x).join('·')}`, m.secondary_muscles?.length && `보조근 ${m.secondary_muscles.map(x => MUSCLES[x] ?? x).join('·')}`,
    EQUIP[m.equipment], m.level === 'intermediate' ? '중급' : '초급'].filter(Boolean).join(' · ');
  drawBody(m.primary_muscles ?? [], m.secondary_muscles ?? []);
  $('m-steps').innerHTML = (m.instructions ?? []).map(t => `<li>${esc(t)}</li>`).join('');
  $('motion').showModal();
}
$('ex-show').onclick = () => showMotion(ex.id);
document.addEventListener('click', e => { if (e.target.dataset?.motion) showMotion(e.target.dataset.motion); });

// 타깃 근육 몸 그림: 앞(왼쪽)·뒤(오른쪽). 주동근 진하게, 보조근 연하게
// [근육, 0=앞 1=뒤, 모양] 모양: e=타원(cx,cy,rx,ry), r=사각형(x,y,w,h). 좌우 대칭은 왼쪽만 적고 뒤집어 그린다
const BODY = [
  [null, 0, 'e', 60, 16, 11, 13], [null, 1, 'e', 60, 16, 11, 13], [null, 0, 'e', 50, 196, 5, 16],
  ['traps', 0, 'r', 50, 30, 20, 7], ['traps', 1, 'r', 48, 32, 24, 22],
  ['shoulders', 0, 'e', 36, 46, 9, 9], ['shoulders', 1, 'e', 36, 46, 9, 9],
  ['chest', 0, 'e', 50, 58, 11, 9],
  ['biceps', 0, 'e', 30, 72, 5, 12], ['triceps', 1, 'e', 30, 72, 5, 12],
  ['forearms', 0, 'e', 26, 100, 4, 13], ['forearms', 1, 'e', 26, 100, 4, 13],
  ['abdominals', 0, 'r', 51, 69, 18, 36],
  ['lats', 1, 'e', 47, 74, 8, 15], ['middle back', 1, 'r', 55, 56, 10, 26], ['lower back', 1, 'r', 52, 86, 16, 16],
  ['abductors', 0, 'e', 42, 116, 4, 9], ['glutes', 1, 'e', 51, 116, 9, 10],
  ['quadriceps', 0, 'e', 50, 144, 8, 24], ['adductors', 0, 'e', 57, 136, 3, 12],
  ['hamstrings', 1, 'e', 50, 150, 7, 21], ['calves', 1, 'e', 50, 192, 6, 15],
];
function drawBody(primary, secondary) {
  const shape = (cls, x0, [t, a, b, c, d]) => t === 'e'
    ? `<ellipse class="${cls}" cx="${x0 + a}" cy="${b}" rx="${c}" ry="${d}"/>`
    : `<rect class="${cls}" x="${x0 + a}" y="${b}" width="${c}" height="${d}" rx="3"/>`;
  $('m-body').innerHTML = BODY.map(([m, back, ...sh]) => {
    const cls = `m ${primary.includes(m) ? 'p' : secondary.includes(m) ? 's' : ''}`;
    const x0 = back * 130;
    const mirror = sh[0] === 'e' ? [sh[0], 120 - sh[1], ...sh.slice(2)] : [sh[0], 120 - sh[1] - sh[3], ...sh.slice(2)];
    return shape(cls, x0, sh) + (sh[0] === 'e' && sh[1] === 60 || sh[0] === 'r' && sh[1] + sh[3] / 2 === 60 ? '' : shape(cls, x0, mirror));
  }).join('') + '<text x="60" y="228" text-anchor="middle">앞</text><text x="190" y="228" text-anchor="middle">뒤</text>';
  $('m-body').setAttribute('aria-label', `주동근 ${primary.map(x => MUSCLES[x] ?? x).join(', ')}` +
    (secondary.length ? `, 보조근 ${secondary.map(x => MUSCLES[x] ?? x).join(', ')}` : ''));
}

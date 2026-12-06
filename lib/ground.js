// F7 근거 데이터: 질문에 맞는 종목을 앱 DB에서 골라 프롬프트에 붙인다 (벡터 DB 없이 키워드 검색).
export const PART_KO = { chest: '가슴', back: '등', shoulders: '어깨', arms: '팔', legs: '하체', abs: '복근' };
const PART_WORDS = {
  chest: ['가슴', '흉근', '벤치'], back: ['등', '광배', '로우', '풀다운', '턱걸이'], shoulders: ['어깨', '삼각근', '숄더'],
  arms: ['팔', '이두', '삼두', '전완', '팔뚝'], legs: ['하체', '다리', '허벅지', '엉덩이', '둔근', '종아리', '스쿼트'], abs: ['복근', '코어', '배'],
};
export const EQUIP_KO = { barbell: '바벨', dumbbell: '덤벨', cable: '케이블', machine: '머신', 'body only': '맨몸', 'e-z curl bar': 'EZ바' };
const EQUIP_WORDS = { barbell: ['바벨'], dumbbell: ['덤벨'], cable: ['케이블'], machine: ['머신'], 'body only': ['맨몸', '홈트', '집에서'] };
const MUSCLE_KO = {
  chest: '가슴', lats: '광배근', 'middle back': '등 중앙', 'lower back': '허리', traps: '승모근', shoulders: '어깨', biceps: '이두',
  triceps: '삼두', forearms: '전완', quadriceps: '대퇴사두', hamstrings: '햄스트링', glutes: '둔근', calves: '종아리',
  abductors: '외전근', adductors: '내전근', abdominals: '복근', neck: '목',
};
export const TEMPLATE = {
  A: ['Barbell_Squat', 'Barbell_Bench_Press_-_Medium_Grip', 'Bent_Over_Barbell_Row', 'Standing_Military_Press', 'Crunches'],
  B: ['Leg_Press', 'Dumbbell_Bench_Press', 'Wide-Grip_Lat_Pulldown', 'Seated_Dumbbell_Press', 'Dumbbell_Bicep_Curl', 'Triceps_Pushdown'],
};
const norm = s => s.replace(/\s/g, '').toLowerCase();
const keysIn = (t, words) => Object.keys(words).filter(k => words[k].some(w => t.includes(w)));

// "오늘 뭐 할까" 같은 질문: 부위를 직접 말하지 않고 오늘 할 운동을 묻는다
export const asksToday = q => /오늘|뭐\s*(할|하)|추천/.test(q) && !keysIn(norm(q), PART_WORDS).length;

// 부위별 마지막 운동일 → 오래 쉰 순. rows: [{day:'YYYY-MM-DD', part}], 기록 없는 부위는 days=null(가장 오래 쉼)
const BIG = ['chest', 'back', 'shoulders', 'legs'];
export function restByPart(rows, today) {
  const last = {};
  for (const r of rows) if (!last[r.part] || r.day > last[r.part]) last[r.part] = r.day;
  const days = p => last[p] ? Math.round((Date.parse(today) - Date.parse(last[p])) / 864e5) : null;
  return Object.keys(PART_KO).map(part => ({ part, days: days(part) }))
    .sort((a, b) => (b.days ?? 99) - (a.days ?? 99) || BIG.indexOf(b.part) - BIG.indexOf(a.part));
}
// 오늘 추천 부위: 오래 쉰 큰 부위 2개 (팔·복근은 보조)
export const focusParts = rest => rest.filter(r => BIG.includes(r.part)).slice(0, 2).map(r => r.part);

// 이름 일치 → 부위·도구 일치(초급) → 오늘 추천 부위 → 최근 기록 → 루틴 템플릿 순으로 최대 15개
export function pick(question, all, recentIds = [], focus = []) {
  const t = norm(question);
  const byName = all.filter(e => t.includes(norm(e.name))).sort((a, b) => b.name.length - a.name.length);
  const parts = keysIn(t, PART_WORDS), equips = keysIn(t, EQUIP_WORDS);
  const byPart = parts.length || equips.length
    ? all.filter(e => e.level === 'beginner' && (!parts.length || parts.includes(e.part)) && (!equips.length || equips.includes(e.equipment)))
      .sort((a, b) => (b.id <= 10) - (a.id <= 10))
    : [];
  const recent = recentIds.map(id => all.find(e => e.id === id));
  const tmpl = Object.values(TEMPLATE).flat().map(s => all.find(e => e.slug === s));
  // 추천 부위마다 해 본 종목 → 루틴 템플릿 종목 → 기본 종목 → 초급 순으로 4개씩
  const rank = e => (recentIds.includes(e.id) ? 0 : tmpl.includes(e) ? 1 : e.id <= 10 ? 2 : 3);
  const byFocus = focus.flatMap(p => all.filter(e => e.part === p && e.level === 'beginner')
    .sort((a, b) => rank(a) - rank(b)).slice(0, 4));
  const rest = focus.length ? [] : recent; // 오늘 추천일 때는 최근 종목을 섞지 않는다 (같은 종목만 반복 추천 방지)
  return [...new Set([...byName, ...byPart, ...byFocus, ...rest, ...tmpl].filter(Boolean))].slice(0, 15);
}

export const line = e => [e.name, PART_KO[e.part], (e.primary_muscles ?? []).map(m => MUSCLE_KO[m] ?? m).join('·'),
  EQUIP_KO[e.equipment] ?? e.equipment, e.level === 'intermediate' ? '중급' : '초급', (e.instructions ?? []).slice(0, 3).join(' ')].join(' | ');

export const templateText = all => Object.entries(TEMPLATE)
  .map(([k, slugs]) => `${k}일: ${slugs.map(s => all.find(e => e.slug === s)?.name).filter(Boolean).join(', ')}`).join('\n');

// 답변에 나온 종목 (긴 이름부터 찾고 찾은 부분은 지워서 "스쿼트"가 "바벨 스쿼트" 안에서 또 잡히지 않게)
export function mentioned(reply, all) {
  let t = reply;
  const found = [];
  for (const e of [...all].sort((a, b) => b.name.length - a.name.length)) {
    if (!t.includes(e.name)) continue;
    t = t.split(e.name).join('\u0000');
    found.push({ id: e.id, name: e.name, part: e.part, equipment: e.equipment, level: e.level });
  }
  return found;
}

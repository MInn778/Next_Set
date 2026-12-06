// F8 데이터 준비 (한 번만 실행): free-exercise-db에서 헬스장 근력 운동을 골라 한국어로 옮겨 db/exercises-ko.json 생성.
// 실행: node --env-file=.env scripts/build-exercises.mjs <free-exercise-db의 exercises.json 경로>
// 원본: https://github.com/yuhonas/free-exercise-db (Unlicense)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SRC = process.argv[2];
const OUT = new URL('../db/exercises-ko.json', import.meta.url);
const CACHE = new URL('../db/.translate-cache.json', import.meta.url); // 중간에 끊겨도 이어서 번역
const MODEL = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
const BATCH = Number(process.env.BATCH) || 20; // 계속 빠지는 종목은 BATCH=1로 하나씩

const GYM = ['barbell', 'dumbbell', 'cable', 'machine', 'body only', 'e-z curl bar'];
const PART = {
  chest: 'chest',
  lats: 'back', 'middle back': 'back', 'lower back': 'back', traps: 'back',
  shoulders: 'shoulders',
  biceps: 'arms', triceps: 'arms', forearms: 'arms',
  quadriceps: 'legs', hamstrings: 'legs', glutes: 'legs', calves: 'legs', abductors: 'legs', adductors: 'legs',
  abdominals: 'abs',
};
// 기존 10종목: 기록이 깨지지 않게 이름 고정
const FIXED = {
  'Barbell_Bench_Press_-_Medium_Grip': '벤치프레스', Barbell_Squat: '스쿼트', Barbell_Deadlift: '데드리프트',
  Standing_Military_Press: '오버헤드프레스', Bent_Over_Barbell_Row: '바벨로우', 'Wide-Grip_Lat_Pulldown': '랫풀다운',
  Leg_Press: '레그프레스', Seated_Dumbbell_Press: '덤벨숄더프레스', Dumbbell_Bicep_Curl: '덤벨컬', Triceps_Pushdown: '케이블푸시다운',
};

const picked = JSON.parse(readFileSync(SRC, 'utf8')).filter(x =>
  x.category === 'strength' && x.level !== 'expert' && GYM.includes(x.equipment) &&
  PART[x.primaryMuscles[0]] && x.images?.length >= 2 && x.instructions?.length);
console.log('고른 종목', picked.length);

const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : {};

async function translate(batch) {
  const prompt = `다음 헬스 운동들을 한국어로 옮겨라.
- name_ko: 한국 헬스장에서 실제로 부르는 이름 (예: "Barbell Bench Press - Medium Grip" → "바벨 벤치프레스", "Dumbbell Bicep Curl" → "덤벨 컬"). 짧게.
- instructions_ko: 각 단계를 자연스러운 한국어 한 문장씩. 단계 수는 원문과 같게. 원문에 없는 내용은 더하지 않는다.
JSON 배열만 출력: [{"id": 원문 id 그대로, "name_ko": "...", "instructions_ko": ["...", ...]}]

${JSON.stringify(batch.map(x => ({ id: x.id, name: x.name, instructions: x.instructions })))}`;
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
    }),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(`${r.status} ${data.error?.message}`);
  return JSON.parse(data.candidates[0].content.parts.map(p => p.text).join(''));
}

const todo = picked.filter(x => !cache[x.id]);
for (let i = 0; i < todo.length; i += BATCH) {
  const batch = todo.slice(i, i + BATCH);
  for (let attempt = 1; ; attempt++) {
    try {
      for (const t of await translate(batch)) {
        const src = batch.find(x => x.id === t.id);
        // 단계 수가 다르면 번역이 빠지거나 지어낸 것 → 다음 실행에서 다시
        if (src && t.name_ko && t.instructions_ko?.length === src.instructions.length) cache[t.id] = t;
      }
      break;
    } catch (e) {
      console.log(`  배치 ${i / BATCH + 1} 실패(${attempt}): ${e.message}`);
      if (attempt === 3) break;
      await new Promise(r => setTimeout(r, 20_000));
    }
  }
  writeFileSync(CACHE, JSON.stringify(cache));
  console.log(`번역 ${Object.keys(cache).length}/${picked.length}`);
  await new Promise(r => setTimeout(r, 4_000)); // 무료 등급 분당 요청 수 제한
}

// 결과 조립. 이름이 겹치면 영어 이름을 붙여 구분
const used = new Set(Object.values(FIXED));
const out = [];
for (const x of picked) {
  const t = cache[x.id];
  if (!t) continue;
  let name = FIXED[x.id] ?? t.name_ko.trim();
  if (!FIXED[x.id] && used.has(name)) name = `${name} (${x.name})`;
  used.add(name);
  out.push({
    slug: x.id, name, name_en: x.name, part: PART[x.primaryMuscles[0]],
    primary_muscles: x.primaryMuscles, secondary_muscles: x.secondaryMuscles, equipment: x.equipment,
    level: x.level, instructions: t.instructions_ko, images: x.images,
  });
}
writeFileSync(OUT, JSON.stringify(out, null, 1));
console.log(`저장 ${out.length}개 → db/exercises-ko.json (빠진 것 ${picked.length - out.length}개는 다시 실행하면 이어서 번역)`);

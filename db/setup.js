// 테이블 생성 + 기본 종목 + 데모 계정과 2주치 기록. 여러 번 실행해도 안전하다(데모 기록은 다시 만든다).
// 실행: npm run db:setup  (.env에 DATABASE_URL, DEMO_PASSWORD 필요)
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import { db, q } from '../lib/api.js';

if (!process.env.DEMO_PASSWORD) throw new Error('.env에 DEMO_PASSWORD를 넣어 주세요');
await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));

// F8: 종목 데이터 넣기. 이름으로 기존 10종목과 연결(id 유지)한 뒤 slug 기준으로 넣거나 갱신
const list = JSON.parse(readFileSync(new URL('./exercises-ko.json', import.meta.url), 'utf8'));
await q(`UPDATE exercises e SET slug = x.slug FROM jsonb_to_recordset($1::jsonb) AS x(slug text, name text)
         WHERE e.name = x.name AND e.slug IS NULL`, [JSON.stringify(list)]);
await q(`INSERT INTO exercises (slug, name, name_en, part, primary_muscles, secondary_muscles, equipment, level, instructions, images,
                                target_max_reps, weight_step)
         SELECT x.*, CASE WHEN x.equipment = 'body only' THEN 20 ELSE 12 END, CASE WHEN x.equipment = 'body only' THEN 0 ELSE 2.5 END
           FROM jsonb_to_recordset($1::jsonb) AS x(slug text, name text, name_en text, part text, primary_muscles text[],
                secondary_muscles text[], equipment text, level text, instructions text[], images text[])
         ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, name_en = EXCLUDED.name_en, part = EXCLUDED.part,
           primary_muscles = EXCLUDED.primary_muscles, secondary_muscles = EXCLUDED.secondary_muscles,
           equipment = EXCLUDED.equipment, level = EXCLUDED.level, instructions = EXCLUDED.instructions, images = EXCLUDED.images`,
  [JSON.stringify(list)]);

const hash = await bcrypt.hash(process.env.DEMO_PASSWORD, 10);
const [demo] = await q(
  `INSERT INTO users (username, password_hash) VALUES ('demo', $1)
   ON CONFLICT (username) DO UPDATE SET password_hash = $1 RETURNING id`, [hash]);
await q(`UPDATE users SET height_cm = 175, weight_kg = 70, sex = 'male', goal = 'muscle' WHERE id = $1`, [demo.id]);
await q('DELETE FROM sets WHERE user_id = $1', [demo.id]);

// [며칠 전, 종목, 무게, 횟수들]. 마지막 기록이 스펙 F3 테스트 케이스 2(벤치)와 3(스쿼트)이 되게 맞춤
const log = [
  [13, '벤치프레스', 57.5, [10, 9, 9]], [12, '스쿼트', 75, [12, 12, 12]], [11, '랫풀다운', 45, [12, 11, 10]],
  [9, '벤치프레스', 57.5, [12, 12, 12]], [8, '스쿼트', 77.5, [10, 9, 8]], [7, '랫풀다운', 45, [12, 12, 12]],
  [5, '벤치프레스', 60, [10, 10, 9]], [4, '스쿼트', 80, [9, 8, 8]], [3, '랫풀다운', 47.5, [9, 8, 8]],
  [2, '벤치프레스', 60, [12, 12, 12]], [1, '스쿼트', 80, [12, 11, 10]],
];
for (const [ago, name, weight, repsList] of log) {
  for (const [i, reps] of repsList.entries()) {
    await q(
      `INSERT INTO sets (user_id, exercise_id, weight, reps, performed_at)
       SELECT $1, id, $2, $3,
              ((now() AT TIME ZONE 'Asia/Seoul')::date - $4::int + time '19:00' + make_interval(mins => $5 * 3)) AT TIME ZONE 'Asia/Seoul'
         FROM exercises WHERE name = $6`, [demo.id, weight, reps, ago, i, name]);
  }
}
const [{ n }] = await q('SELECT count(*)::int AS n FROM exercises');
console.log(`DB 준비 완료: 종목 ${n}개, 데모 계정 demo`);
await db.end();

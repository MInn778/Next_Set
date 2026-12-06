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
await q('DELETE FROM day_notes WHERE user_id = $1', [demo.id]);

// 가슴 → 등 → 어깨 → 하체 4분할 2주치. [며칠 전, 노트(제목, 내용, 특이사항), [종목, 무게, 횟수들]...]
// 마지막 벤치(4일 전 60kg×12,12,12)와 스쿼트(1일 전 80kg×12,11,10)가 스펙 F3 테스트 케이스 2·3
const chest = (bench, dips, pec, curl) => [['벤치프레스', ...bench], ['딥스', 0, dips], ['펙 덱 플라이', ...pec], ['인클라인 벤치 바벨 컬', ...curl]];
const back = (lat, row, one, curl) => [['랫풀다운', ...lat], ['바벨로우', ...row], ['원 암 덤벨 로우', ...one], ['덤벨컬', ...curl]];
const shoulder = (press, side, rev, push) => [['덤벨숄더프레스', ...press], ['원 암 사이드 레터럴 레이즈', ...side], ['리버스 플라이', ...rev], ['케이블푸시다운', ...push]];
const legs = (squat, press, ext, curl) => [['스쿼트', ...squat], ['레그프레스', ...press], ['레그 익스텐션', ...ext], ['라잉 레그 컬', ...curl]];
const x4 = r => [r, r, r, r];
const log = [
  [13, ['가슴 + 이두', '벤치 3세트째부터 9회로 떨어짐. 딥스는 맨몸으로 4세트', ''],
    chest([57.5, [10, 9, 9]], x4(10), [20, x4(15)], [20, x4(8)])],
  [12, ['등 + 이두', '랫풀다운 마지막 세트에서 반동을 씀', ''],
    back([45, [12, 11, 10]], [40, [12, 10, 10]], [14, x4(12)], [10, [12, 12, 10, 10]])],
  [11, ['어깨 + 삼두', '', '오른쪽 어깨 앞쪽이 살짝 뻐근함'],
    shoulder([12, [12, 10, 9]], [6, x4(15)], [6, [15, 15, 12, 12]], [20, x4(12)])],
  [10, ['하체', '스쿼트 75kg 12회 3세트 성공. 다음엔 77.5kg', ''],
    legs([75, [12, 12, 12]], [100, [12, 12, 12]], [30, x4(15)], [25, x4(12)])],
  [8, ['가슴 + 이두', '', ''],
    chest([57.5, [12, 12, 12]], [12, 11, 10, 10], [22.5, [15, 15, 12, 12]], [20, [10, 10, 9, 8]])],
  [7, ['등 + 이두', '', ''],
    back([45, [12, 12, 12]], [40, [12, 12, 11]], [16, [12, 12, 10, 10]], [10, x4(12)])],
  [6, ['어깨 + 삼두', '', ''],
    shoulder([12, [12, 12, 11]], [6, x4(15)], [6, x4(15)], [22.5, [12, 12, 10, 10]])],
  [5, ['하체', '', '잠을 5시간밖에 못 자서 컨디션이 별로였음'],
    legs([77.5, [12, 12, 12]], [110, [12, 11, 10]], [30, x4(15)], [25, x4(12)])],
  [4, ['가슴 + 이두', '벤치 60kg 12회 3세트 성공!', ''],
    chest([60, [12, 12, 12]], [12, 12, 12, 11], [22.5, x4(15)], [20, [12, 11, 10, 10]])],
  [3, ['등 + 이두', '', ''],
    back([47.5, [9, 8, 8]], [42.5, [10, 9, 9]], [16, x4(12)], [12, [10, 10, 9, 8]])],
  [2, ['어깨 + 삼두', '레터럴 레이즈는 가볍게만 함', '오른쪽 어깨 뻐근함이 다시 느껴짐'],
    shoulder([14, [10, 9, 8]], [6, x4(15)], [6, x4(15)], [22.5, x4(12)])],
  [1, ['하체', '스쿼트 80kg 첫 도전, 마지막 세트 10회', ''],
    legs([80, [12, 11, 10]], [110, [12, 12, 12]], [32.5, x4(15)], [27.5, x4(12)])],
];
const names = [...new Set(log.flatMap(([, , exs]) => exs.map(e => e[0])))];
const found = await q('SELECT name FROM exercises WHERE name = ANY($1)', [names]);
if (found.length !== names.length) throw new Error(`없는 종목: ${names.filter(n => !found.some(f => f.name === n))}`);
for (const [ago, [title, body, remark], exs] of log) {
  let i = 0; // 그날 세트 순서: 19:00부터 3분 간격
  for (const [name, weight, repsList] of exs) {
    for (const reps of repsList) {
      await q(
        `INSERT INTO sets (user_id, exercise_id, weight, reps, performed_at)
         SELECT $1, id, $2, $3,
                ((now() AT TIME ZONE 'Asia/Seoul')::date - $4::int + time '19:00' + make_interval(mins => $5 * 3)) AT TIME ZONE 'Asia/Seoul'
           FROM exercises WHERE name = $6`, [demo.id, weight, reps, ago, i++, name]);
    }
  }
  await q(`INSERT INTO day_notes (user_id, day, title, body, remark)
           VALUES ($1, (now() AT TIME ZONE 'Asia/Seoul')::date - $2::int, $3, $4, $5)`, [demo.id, ago, title, body, remark]);
}
const [{ n }] = await q('SELECT count(*)::int AS n FROM exercises');
console.log(`DB 준비 완료: 종목 ${n}개, 데모 계정 demo`);
await db.end();

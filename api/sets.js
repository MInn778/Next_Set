import { route, body, q, send, url, validWeight, validReps } from '../lib/api.js';
import { todayKST } from '../lib/progression.js';

const validCount = c => Number.isInteger(c) && c >= 1 && c <= 10; // 운동 후 몰아서 입력
// 빠뜨린 기록 추가: 오늘부터 1년 전까지
const validDate = (d, today) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && d <= today &&
  d >= new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10);

export default route({
  // 그날(한국 시간) 본인 세트 목록, 기록 순
  GET: async (req, res, user) => {
    const date = url(req).searchParams.get('date') ?? todayKST();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return send(res, 400, { error: '날짜 형식은 YYYY-MM-DD입니다' });
    send(res, 200, await q(
      `SELECT s.id, s.exercise_id, e.name, s.weight, s.reps, s.performed_at
         FROM sets s JOIN exercises e ON e.id = s.exercise_id
        WHERE s.user_id = $1 AND (s.performed_at AT TIME ZONE 'Asia/Seoul')::date = $2
        ORDER BY s.performed_at, s.id`, [user.id, date]));
  },
  POST: async (req, res, user) => {
    const { exercise_id, weight, reps, count = 1, date } = await body(req);
    const today = todayKST();
    if (!Number.isInteger(exercise_id)) return send(res, 400, { error: '종목을 선택하세요' });
    if (!validWeight(weight)) return send(res, 400, { error: '무게는 0~500kg, 0.5kg 단위입니다' });
    if (!validReps(reps)) return send(res, 400, { error: '횟수는 1~100 사이 정수입니다' });
    if (!validCount(count)) return send(res, 400, { error: '세트 수는 1~10 사이 정수입니다' });
    if (date !== undefined && !validDate(date, today)) return send(res, 400, { error: '날짜는 오늘부터 1년 전까지 고를 수 있습니다' });
    const past = date && date !== today ? date : null; // 지난 날짜는 그날 정오(한국 시간)로 저장
    try {
      const sets = await q(
        `INSERT INTO sets (user_id, exercise_id, weight, reps, performed_at)
         SELECT $1, $2, $3, $4, COALESCE(($6::date + time '12:00') AT TIME ZONE 'Asia/Seoul', now()) FROM generate_series(1, $5)
         RETURNING id, exercise_id, weight, reps, performed_at`, [user.id, exercise_id, weight, reps, count, past]);
      send(res, 201, count === 1 ? sets[0] : sets); // 1세트는 예전처럼 객체 하나
    } catch (e) {
      if (e.code === '23503') return send(res, 400, { error: '없는 종목입니다' });
      throw e;
    }
  },
  // 오늘(한국 시간) 본인 세트 전체 삭제. 하나씩 지우기는 /api/sets/[id]
  DELETE: async (req, res, user) => {
    const rows = await q(
      `DELETE FROM sets WHERE user_id = $1 AND (performed_at AT TIME ZONE 'Asia/Seoul')::date = $2 RETURNING id`,
      [user.id, todayKST()]);
    send(res, 200, { deleted: rows.length });
  },
});

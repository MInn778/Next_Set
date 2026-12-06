import { route, body, q, send, url, validDate } from '../lib/api.js';
import { todayKST } from '../lib/progression.js';

const LIMITS = { title: 50, body: 1000, remark: 300 };

export default route({
  // 최근 N일 기록을 날짜 → 종목 → 세트로 묶어 최신 날짜부터. 그날 노트가 있으면 note로 붙인다
  GET: async (req, res, user) => {
    const p = url(req).searchParams;
    const days = Math.min(Math.max(Number(p.get('days')) || 30, 1), 365);
    const exId = p.get('exercise_id') ? Number(p.get('exercise_id')) : null;
    const [rows, notes] = await Promise.all([q(
      `SELECT to_char(s.performed_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS date,
              s.id, s.exercise_id, e.name, s.weight, s.reps
         FROM sets s JOIN exercises e ON e.id = s.exercise_id
        WHERE s.user_id = $1 AND s.performed_at >= now() - make_interval(days => $2)
          AND ($3::int IS NULL OR s.exercise_id = $3)
        ORDER BY s.performed_at DESC, s.id DESC`, [user.id, days, exId]),
      q(`SELECT to_char(day, 'YYYY-MM-DD') AS date, title, body, remark FROM day_notes
          WHERE user_id = $1 AND day >= (now() AT TIME ZONE 'Asia/Seoul')::date - $2::int`, [user.id, days])]);
    const noteOf = Object.fromEntries(notes.map(({ date, ...n }) => [date, n]));
    const out = [];
    for (const r of rows) {
      let day = out.at(-1);
      if (day?.date !== r.date) out.push(day = { date: r.date, note: noteOf[r.date] ?? null, exercises: [] });
      let ex = day.exercises.find(x => x.exercise_id === r.exercise_id);
      if (!ex) day.exercises.push(ex = { exercise_id: r.exercise_id, name: r.name, sets: [] });
      ex.sets.unshift({ id: r.id, weight: r.weight, reps: r.reps }); // 날짜 안에서는 기록 순
    }
    for (const d of out) d.exercises.reverse(); // 날짜 안 종목도 한 순서대로
    send(res, 200, out);
  },
  // 그날 노트 저장. 세 칸이 모두 비면 삭제
  PUT: async (req, res, user) => {
    const b = await body(req);
    if (!validDate(b.date, todayKST())) return send(res, 400, { error: '날짜는 오늘부터 1년 전까지 고를 수 있습니다' });
    const n = {};
    for (const [k, max] of Object.entries(LIMITS)) {
      n[k] = typeof b[k] === 'string' ? b[k].trim() : '';
      if (n[k].length > max) return send(res, 400, { error: `${{ title: '제목', body: '내용', remark: '특이사항' }[k]}은 ${max}자 이하입니다` });
    }
    if (!n.title && !n.body && !n.remark) {
      await q('DELETE FROM day_notes WHERE user_id = $1 AND day = $2', [user.id, b.date]);
      return send(res, 200, { note: null });
    }
    const [note] = await q(
      `INSERT INTO day_notes (user_id, day, title, body, remark) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, day) DO UPDATE SET title = $3, body = $4, remark = $5
       RETURNING title, body, remark`, [user.id, b.date, n.title, n.body, n.remark]);
    send(res, 200, { note });
  },
});

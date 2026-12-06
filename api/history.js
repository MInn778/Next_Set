import { route, q, send, url } from '../lib/api.js';

export default route({
  // 최근 N일 기록을 날짜 → 종목 → 세트로 묶어 최신 날짜부터
  GET: async (req, res, user) => {
    const p = url(req).searchParams;
    const days = Math.min(Math.max(Number(p.get('days')) || 30, 1), 365);
    const exId = p.get('exercise_id') ? Number(p.get('exercise_id')) : null;
    const rows = await q(
      `SELECT to_char(s.performed_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS date,
              s.id, s.exercise_id, e.name, s.weight, s.reps
         FROM sets s JOIN exercises e ON e.id = s.exercise_id
        WHERE s.user_id = $1 AND s.performed_at >= now() - make_interval(days => $2)
          AND ($3::int IS NULL OR s.exercise_id = $3)
        ORDER BY s.performed_at DESC, s.id DESC`, [user.id, days, exId]);
    const out = [];
    for (const r of rows) {
      let day = out.at(-1);
      if (day?.date !== r.date) out.push(day = { date: r.date, exercises: [] });
      let ex = day.exercises.find(x => x.exercise_id === r.exercise_id);
      if (!ex) day.exercises.push(ex = { exercise_id: r.exercise_id, name: r.name, sets: [] });
      ex.sets.unshift({ id: r.id, weight: r.weight, reps: r.reps }); // 날짜 안에서는 기록 순
    }
    send(res, 200, out);
  },
});

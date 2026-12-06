import { route, q, send, url } from '../../../lib/api.js';
import { lastSession, nextTarget, startWeight, todayKST } from '../../../lib/progression.js';

export default route({
  GET: async (req, res, user) => {
    const id = Number(url(req).pathname.split('/').at(-2)); // /api/exercises/:id/next
    const [ex] = await q('SELECT * FROM exercises WHERE id = $1', [id]);
    if (!ex) return send(res, 404, { error: '없는 종목입니다' });
    // ponytail: 최근 200세트만 본다. 한 종목을 하루 200세트 넘게 하지 않는 한 충분
    const rows = await q(
      `SELECT weight, reps, to_char(performed_at AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD') AS date
         FROM sets WHERE user_id = $1 AND exercise_id = $2
        ORDER BY performed_at DESC LIMIT 200`, [user.id, id]);
    const last = lastSession(rows.reverse(), todayKST());
    if (last) {
      const next = nextTarget(last.sets, ex); // F3
      return send(res, 200, { last, next: { weight: next.weight, reps: next.reps }, reason: next.reason, source: 'progression' });
    }
    const [profile] = await q('SELECT weight_kg, sex FROM users WHERE id = $1', [user.id]);
    const start = startWeight(profile, ex); // F6
    if (start) return send(res, 200, { last: null, next: { weight: start.weight, reps: start.reps }, reason: start.reason, source: 'start' });
    send(res, 200, {
      last: null, next: null, source: null,
      reason: profile?.weight_kg
        ? `첫 기록입니다. 편하게 ${ex.target_max_reps}회 할 수 있는 무게로 시작하세요`
        : '내 정보를 입력하면 시작 무게를 추천해 드려요',
    });
  },
});

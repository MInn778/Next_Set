// 종목 API (F2·F8). 함수 개수 제한(Vercel 무료 12개) 때문에 목록·최근·상세를 쿼리로 나눈다.
import { route, q, send, url } from '../lib/api.js';

export const IMG = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/';
const PARTS = ['chest', 'back', 'shoulders', 'arms', 'legs', 'abs'];
const LIST = 'e.id, e.name, e.part, e.equipment, e.level';

export default route({
  GET: async (req, res, user) => {
    const p = url(req).searchParams;

    if (p.has('id')) { // 상세: 동작 보기 카드
      const [ex] = await q(
        `SELECT id, name, name_en, part, primary_muscles, secondary_muscles, equipment, level, instructions, images
           FROM exercises WHERE id = $1`, [Number(p.get('id')) || 0]);
      if (!ex) return send(res, 404, { error: '없는 종목입니다' });
      return send(res, 200, { ...ex, images: (ex.images ?? []).map(i => IMG + i) });
    }

    if (p.has('recorded')) { // 내가 기록한 종목, 최근 순
      return send(res, 200, await q(
        `SELECT ${LIST} FROM exercises e JOIN sets s ON s.exercise_id = e.id
          WHERE s.user_id = $1 GROUP BY e.id ORDER BY max(s.performed_at) DESC`, [user.id]));
    }

    const part = PARTS.includes(p.get('part')) ? p.get('part') : null;
    const text = (p.get('q') ?? '').trim().slice(0, 30);
    const all = p.get('level') === 'all';
    send(res, 200, await q(
      `SELECT ${LIST} FROM exercises e
        WHERE ($1::text IS NULL OR e.part = $1)
          AND ($2 = '' OR replace(e.name, ' ', '') ILIKE '%' || replace($2, ' ', '') || '%' OR e.name_en ILIKE '%' || $2 || '%')
          AND ($3 OR e.level IS DISTINCT FROM 'intermediate')
        ORDER BY e.id <= 10 DESC, e.name LIMIT 500`, [part, text, all]));
  },
});

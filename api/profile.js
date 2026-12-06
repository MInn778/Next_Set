import { route, body, q, send } from '../lib/api.js';

const COLS = 'height_cm, weight_kg, sex, goal';
const inRange = (v, lo, hi) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export default route({
  GET: async (req, res, user) => send(res, 200, (await q(`SELECT ${COLS} FROM users WHERE id = $1`, [user.id]))[0]),
  PUT: async (req, res, user) => {
    const { height_cm, weight_kg, sex, goal } = await body(req);
    if (!inRange(height_cm, 100, 250)) return send(res, 400, { error: '키는 100~250cm입니다' });
    if (!inRange(weight_kg, 30, 250)) return send(res, 400, { error: '몸무게는 30~250kg입니다' });
    if (!['male', 'female'].includes(sex)) return send(res, 400, { error: '성별을 선택하세요' });
    if (!['strength', 'muscle', 'fat_loss'].includes(goal)) return send(res, 400, { error: '목표를 선택하세요' });
    const [p] = await q(
      `UPDATE users SET height_cm = $2, weight_kg = round($3::numeric, 1), sex = $4, goal = $5 WHERE id = $1 RETURNING ${COLS}`,
      [user.id, height_cm, weight_kg, sex, goal]);
    send(res, 200, p);
  },
});

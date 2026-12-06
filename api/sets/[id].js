import { route, body, q, send, url, validWeight, validReps } from '../../lib/api.js';

const setId = req => Number(url(req).pathname.split('/').at(-1));

// 본인 세트만 수정·삭제. 남의 세트나 없는 세트는 404
export default route({
  PATCH: async (req, res, user) => {
    const { weight, reps } = await body(req);
    if (!validWeight(weight)) return send(res, 400, { error: '무게는 0~500kg, 0.5kg 단위입니다' });
    if (!validReps(reps)) return send(res, 400, { error: '횟수는 1~100 사이 정수입니다' });
    const [set] = await q('UPDATE sets SET weight = $3, reps = $4 WHERE id = $1 AND user_id = $2 RETURNING id, weight, reps',
      [setId(req), user.id, weight, reps]);
    if (!set) return send(res, 404, { error: '세트를 찾을 수 없습니다' });
    send(res, 200, set);
  },
  DELETE: async (req, res, user) => {
    const rows = await q('DELETE FROM sets WHERE id = $1 AND user_id = $2 RETURNING id', [setId(req), user.id]);
    if (!rows.length) return send(res, 404, { error: '세트를 찾을 수 없습니다' });
    send(res, 200, { ok: true });
  },
});

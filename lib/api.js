// API 공통: DB 연결, JSON 입출력, 로그인 토큰(쿠키), 오류 처리
import pg from 'pg';
import jwt from 'jsonwebtoken';

pg.types.setTypeParser(1700, Number); // NUMERIC(무게)을 문자열 대신 숫자로

const local = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL ?? '');
export const db = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: local ? false : { rejectUnauthorized: false }, // Neon은 SSL 필수
  max: 1, // 서버리스 함수 하나당 연결 하나
});
export const q = async (text, params) => (await db.query(text, params)).rows;

export const send = (res, status, data) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
};

// Vercel은 req.body를 미리 파싱해 주고, 로컬 dev 서버는 스트림을 직접 읽는다
export async function body(req) {
  if ('body' in req) return req.body ?? {};
  let raw = '';
  for await (const chunk of req) raw += chunk;
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

// 지난 날짜 기록·노트: 오늘(YYYY-MM-DD)부터 1년 전까지
export const validDate = (d, today) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && d <= today &&
  d >= new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10);

export const url = req => new URL(req.url, 'http://x');

const COOKIE = 'token';
const WEEK = 7 * 24 * 3600;

export function login(res, user) {
  const token = jwt.sign({ id: user.id, username: user.username }, process.env.JWT_SECRET, { expiresIn: WEEK });
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${WEEK}`);
}

export const logout = res =>
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`);

export function currentUser(req) {
  const m = (req.headers.cookie ?? '').match(/(?:^|;\s*)token=([^;]+)/);
  if (!m) return null;
  try {
    const { id, username } = jwt.verify(m[1], process.env.JWT_SECRET);
    return { id, username };
  } catch { return null; }
}

// methods: { GET: fn, POST: fn }, auth: 로그인 필요 여부
export const route = (methods, { auth = true } = {}) => async (req, res) => {
  const fn = methods[req.method];
  if (!fn) return send(res, 405, { error: '허용되지 않은 요청입니다' });
  const user = currentUser(req);
  if (auth && !user) return send(res, 401, { error: '로그인이 필요합니다' });
  try {
    await fn(req, res, user);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: '서버 오류가 발생했습니다' });
  }
};

// 세트 입력 검증 (POST /api/sets, PATCH /api/sets/[id] 공용)
export const validWeight = w => Number.isFinite(w) && w >= 0 && w <= 500 && Number.isInteger(w * 2); // 0.5kg 단위
export const validReps = r => Number.isInteger(r) && r >= 1 && r <= 100;

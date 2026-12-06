import bcrypt from 'bcryptjs';
import { route, body, q, send, login } from '../lib/api.js';

export default route({
  POST: async (req, res) => {
    const { username = '', password = '' } = await body(req);
    if (!/^[a-z0-9]{4,20}$/.test(username)) return send(res, 400, { error: '아이디는 영문 소문자·숫자 4~20자입니다' });
    if (typeof password !== 'string' || password.length < 8) return send(res, 400, { error: '비밀번호는 8자 이상입니다' });
    try {
      const [user] = await q('INSERT INTO users (username, password_hash) VALUES ($1, $2) RETURNING id, username',
        [username, await bcrypt.hash(password, 10)]);
      login(res, user);
      send(res, 201, user);
    } catch (e) {
      if (e.code === '23505') return send(res, 409, { error: '이미 사용 중인 아이디입니다' });
      throw e;
    }
  },
}, { auth: false });

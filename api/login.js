import bcrypt from 'bcryptjs';
import { route, body, q, send, login } from '../lib/api.js';

export default route({
  POST: async (req, res) => {
    const { username = '', password = '' } = await body(req);
    const [user] = await q('SELECT id, username, password_hash FROM users WHERE username = $1', [username]);
    // 아이디가 없을 때와 비밀번호가 틀릴 때 같은 메시지 (아이디 존재 여부를 알려 주지 않음)
    if (!user || !(await bcrypt.compare(String(password), user.password_hash))) {
      return send(res, 401, { error: '아이디 또는 비밀번호가 틀렸습니다' });
    }
    login(res, user);
    send(res, 200, { id: user.id, username: user.username });
  },
}, { auth: false });

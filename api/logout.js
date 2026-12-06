import { route, send, logout } from '../lib/api.js';

export default route({ POST: (req, res) => { logout(res); send(res, 200, { ok: true }); } }, { auth: false });

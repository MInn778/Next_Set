import { route, send } from '../lib/api.js';

export default route({ GET: (req, res, user) => send(res, 200, user) });

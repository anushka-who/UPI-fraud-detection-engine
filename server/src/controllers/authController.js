import bcrypt from 'bcryptjs';
import { User } from '../models/index.js';
import { HttpError } from '../middleware/error.js';
import { signToken } from '../middleware/auth.js';

// Compared against when the email is unknown so the response time does not reveal which
// emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const publicUser = (u) => ({ id: String(u._id), email: u.email, name: u.name, role: u.role });

export async function login(req, res) {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
  res.json({ token: signToken(user), user: publicUser(user) });
}

export async function me(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) throw new HttpError(401, 'UNAUTHENTICATED', 'User no longer exists');
  res.json({ user: publicUser(user) });
}

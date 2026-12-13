import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from './error.js';

export const TOKEN_TTL = '1h';

export function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, name: user.name, email: user.email },
    env.JWT_SECRET,
    {
      expiresIn: TOKEN_TTL,
      algorithm: 'HS256',
    },
  );
}

/** Require a valid `Authorization: Bearer <jwt>` header and expose the caller as req.user. */
export function authenticate(req, _res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new HttpError(401, 'UNAUTHENTICATED', 'Missing or malformed Authorization header'));
  }
  try {
    const p = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { id: p.sub, role: p.role, name: p.name, email: p.email };
    return next();
  } catch {
    return next(new HttpError(401, 'UNAUTHENTICATED', 'Invalid or expired token'));
  }
}

/** Role checks live here, in middleware, so they cannot be skipped by a UI change. */
export const requireRole =
  (...roles) =>
  (req, _res, next) =>
    roles.includes(req.user?.role)
      ? next()
      : next(new HttpError(403, 'FORBIDDEN', 'You do not have permission to do this'));

import { env } from '../config/env.js';

/** Throw this from anywhere; the error handler turns it into the standard error shape. */
export class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function notFound(_req, _res, next) {
  next(new HttpError(404, 'NOT_FOUND', 'Route not found'));
}

// Express recognises error handlers by their 4-argument signature, so `next` must stay.
export function errorHandler(err, _req, res, next) {
  const status = err.status && err.status < 600 ? err.status : 500;
  if (status >= 500 && env.NODE_ENV !== 'test') console.error(err); // never log request bodies/tokens
  const body = {
    error: {
      code: err.code || (status === 500 ? 'INTERNAL_ERROR' : 'ERROR'),
      // Hide internals from clients in production for unexpected errors.
      message:
        status === 500 && env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    },
  };
  if (err.details) body.error.details = err.details;
  res.status(status).json(body);
}

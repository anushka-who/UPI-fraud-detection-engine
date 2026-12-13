import { HttpError } from './error.js';

/**
 * Validate req.body / req.query / req.params with zod schemas and store the parsed result in
 * req.valid. zod's string/number types reject objects, which is what blocks NoSQL operator
 * injection such as `?status[$ne]=x` or `{ "email": { "$gt": "" } }`.
 */
export const validate = (schemas) => (req, _res, next) => {
  req.valid = {};
  for (const part of ['params', 'query', 'body']) {
    if (!schemas[part]) continue;
    const result = schemas[part].safeParse(req[part] ?? {});
    if (!result.success) {
      const details = result.error.issues.map((i) => ({
        path: [part, ...i.path].join('.'),
        message: i.message,
      }));
      return next(new HttpError(400, 'VALIDATION_ERROR', 'Request validation failed', details));
    }
    req.valid[part] = result.data;
  }
  return next();
};

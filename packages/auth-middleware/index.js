import jwt from 'jsonwebtoken';

/**
 * Express middleware — verifies the JWT from the Authorization header.
 * Attaches `req.user` with the decoded payload on success.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export const authenticate = (req, res, next) => {
  const secret = process.env.JWT_SECRET || 'supersecret_fallback';
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.split(' ')[1];
  try {
    req.user = jwt.verify(token, secret);
    next();
  } catch {
    return res.status(401).json({ error: 'Token expired or invalid' });
  }
};

/**
 * Express middleware factory — restricts access to specific roles.
 * Must be used AFTER `authenticate`.
 *
 * @param  {...string} allowedRoles - e.g. 'Admin', 'Author'
 * @returns {import('express').RequestHandler}
 *
 * @example
 *   router.post('/articles', authenticate, authorizeRoles('Admin', 'Author'), handler);
 */
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Forbidden: Requires one of the following roles: ${allowedRoles.join(', ')}`,
      });
    }
    next();
  };
};

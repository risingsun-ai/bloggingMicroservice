import { jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { authenticate, authorizeRoles } from '../index.js';

const JWT_SECRET = 'test_secret';

// Helper to create mock req/res/next
const createMocks = (overrides = {}) => {
  const req = { headers: {}, ...overrides };
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
  const next = jest.fn();
  return { req, res, next };
};

describe('authenticate middleware', () => {
  beforeAll(() => {
    process.env.JWT_SECRET = JWT_SECRET;
  });

  test('returns 401 when no Authorization header', () => {
    const { req, res, next } = createMocks();

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Missing or invalid Authorization header' });
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 401 for malformed header (no "Bearer" prefix)', () => {
    const { req, res, next } = createMocks({
      headers: { authorization: 'Basic some-token' },
    });

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  test('returns 401 for expired/invalid token', () => {
    const { req, res, next } = createMocks({
      headers: { authorization: 'Bearer invalid.token.here' },
    });

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: 'Token expired or invalid' });
    expect(next).not.toHaveBeenCalled();
  });

  test('attaches req.user and calls next() for valid token', () => {
    const payload = { id: 'uuid-123', email: 'test@test.com', role: 'Author' };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });

    const { req, res, next } = createMocks({
      headers: { authorization: `Bearer ${token}` },
    });

    authenticate(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.user).toBeDefined();
    expect(req.user.id).toBe('uuid-123');
    expect(req.user.role).toBe('Author');
    expect(req.user.email).toBe('test@test.com');
  });
});

describe('authorizeRoles middleware', () => {
  test('allows user with matching role', () => {
    const middleware = authorizeRoles('Admin', 'Author');
    const { req, res, next } = createMocks();
    req.user = { id: 'uuid-1', role: 'Admin' };

    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  test('blocks user without matching role', () => {
    const middleware = authorizeRoles('Admin');
    const { req, res, next } = createMocks();
    req.user = { id: 'uuid-1', role: 'Reader' };

    middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  test('blocks when req.user is missing', () => {
    const middleware = authorizeRoles('Admin');
    const { req, res, next } = createMocks();

    middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });
});

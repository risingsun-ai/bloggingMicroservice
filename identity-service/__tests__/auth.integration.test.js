import { jest } from '@jest/globals';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_STORAGE = ':memory:';
process.env.PORT = '3000'; // arbitrary port for tests

// Import AFTER setting env vars
const { createApp } = await import('../src/index.js');
const { sequelize } = await import('../src/models/index.js');

const mockRabbit = {
  publishMessage: jest.fn().mockResolvedValue(true),
  connect: jest.fn().mockResolvedValue(true),
};

describe('Identity Service API Integration', () => {
  let app;

  beforeAll(async () => {
    app = createApp();
    app.locals.rabbit = mockRabbit;
    await sequelize.sync({ force: true });
  });

  afterAll(async () => {
    await sequelize.close();
  });

  beforeEach(async () => {
    mockRabbit.publishMessage.mockClear();
    await sequelize.truncate({ cascade: true });
  });

  describe('POST /api/auth/register', () => {
    it('returns 201, gets token+user, publishes event', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'test@example.com', password: 'password123', firstName: 'John' });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.email).toBe('test@example.com');
      expect(res.body.user.Profile.firstName).toBe('John');

      expect(mockRabbit.publishMessage).toHaveBeenCalledWith('user.created', expect.objectContaining({
        email: 'test@example.com',
        firstName: 'John',
      }));
    });

    it('returns 409 on duplicate email', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: 'duplicate@test.com', password: 'password123' });

      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'duplicate@test.com', password: 'password123' });

      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/Email already in use/);
    });

    it('returns 400 on missing fields', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'incomplete@test.com' });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Email and password are required/);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app)
        .post('/api/auth/register')
        .send({ email: 'login@test.com', password: 'password123' });
    });

    it('returns 200 + token for valid creds', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'login@test.com', password: 'password123' });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeDefined();
    });

    it('returns 401 for wrong password', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'login@test.com', password: 'wrong' });

      expect(res.status).toBe(401);
      expect(res.body.error).toMatch(/Invalid email or password/);
    });
  });

  describe('Profile Routes', () => {
    let token;
    let userId;

    beforeEach(async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'profile@test.com', password: 'pass', firstName: 'Jane' });
      token = res.body.token;
      userId = res.body.user.id;
    });

    it('GET /api/profile with token -> 200', async () => {
      const res = await request(app)
        .get('/api/profile')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.firstName).toBe('Jane');
    });

    it('GET /api/profile without token -> 401', async () => {
      const res = await request(app).get('/api/profile');
      expect(res.status).toBe(401);
    });

    it('PUT /api/profile -> 200, updates DB, publishes event', async () => {
      const res = await request(app)
        .put('/api/profile')
        .set('Authorization', `Bearer ${token}`)
        .send({ firstName: 'Janet', bio: 'Developer' });

      expect(res.status).toBe(200);
      expect(res.body.profile.firstName).toBe('Janet');

      expect(mockRabbit.publishMessage).toHaveBeenCalledWith('user.updated', expect.objectContaining({
        userId,
        firstName: 'Janet',
      }));
    });
  });
});

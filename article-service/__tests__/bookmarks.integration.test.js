import { jest } from '@jest/globals';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_STORAGE = ':memory:';

const { createApp } = await import('../src/index.js');
const { sequelize } = await import('../src/models/index.js');

const mockRabbit = { connect: jest.fn().mockResolvedValue() };

const authorToken = jwt.sign({ id: 'author-123', email: 'author@test.com', role: 'Author' }, 'test-secret');
const readerToken = jwt.sign({ id: 'reader-123', email: 'reader@test.com', role: 'Reader' }, 'test-secret');

describe('Article Service - Bookmarks Integration', () => {
  let app;
  let articleId;

  beforeAll(async () => {
    app = createApp();
    app.locals.rabbit = mockRabbit;
    await sequelize.sync({ force: true });
  });

  afterAll(async () => {
    await sequelize.close();
  });

  beforeEach(async () => {
    await sequelize.truncate({ cascade: true });
    
    // Create an article to bookmark
    const postRes = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'Bookmark Me', content: 'Testing bookmarks' });
    
    articleId = postRes.body.id;
  });

  it('POST /api/bookmarks/:articleId -> 201, duplicate -> 409', async () => {
    const res = await request(app)
      .post(`/api/bookmarks/${articleId}`)
      .set('Authorization', `Bearer ${readerToken}`);

    expect(res.status).toBe(201);
    expect(res.body.articleId).toBe(articleId);

    const duplicateRes = await request(app)
      .post(`/api/bookmarks/${articleId}`)
      .set('Authorization', `Bearer ${readerToken}`);

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.error).toBe('Bookmark already exists');
  });

  it('GET /api/bookmarks -> returns user specific bookmarks', async () => {
    await request(app)
      .post(`/api/bookmarks/${articleId}`)
      .set('Authorization', `Bearer ${readerToken}`);

    const res = await request(app)
      .get('/api/bookmarks')
      .set('Authorization', `Bearer ${readerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.bookmarks).toHaveLength(1);
    expect(res.body.bookmarks[0].articleId).toBe(articleId);
  });
});

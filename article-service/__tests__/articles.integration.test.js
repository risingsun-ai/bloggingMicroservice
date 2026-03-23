import { jest } from '@jest/globals';
import request from 'supertest';
import jwt from 'jsonwebtoken';

process.env.JWT_SECRET = 'test-secret';
process.env.DB_DIALECT = 'sqlite';
process.env.DB_STORAGE = ':memory:';

const { createApp } = await import('../src/index.js');
const { sequelize } = await import('../src/models/index.js');

const mockRabbit = {
  publishMessage: jest.fn().mockResolvedValue(true),
  connect: jest.fn().mockResolvedValue(true),
};

const authorToken = jwt.sign({ id: 'author-123', email: 'author@test.com', role: 'Author' }, 'test-secret');
const readerToken = jwt.sign({ id: 'reader-123', email: 'reader@test.com', role: 'Reader' }, 'test-secret');

describe('Article Service - Articles Integration', () => {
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

  it('POST /api/articles (Author) -> 201 Draft', async () => {
    const res = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'My First Post', content: 'Hello World' });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('Draft');
    expect(res.body.title).toBe('My First Post');
    expect(res.body.slug).toMatch(/my-first-post/);
  });

  it('POST /api/articles (Reader) -> 403', async () => {
    const res = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${readerToken}`)
      .send({ title: 'Hacked', content: 'Nope' });

    expect(res.status).toBe(403); // RBAC
  });

  it('GET /api/articles -> returns only Published by default', async () => {
    await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'Draft Post', content: 'Not done' });

    const article2 = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'Published Post', content: 'Done' });

    await request(app)
      .patch(`/api/articles/${article2.body.id}/publish`)
      .set('Authorization', `Bearer ${authorToken}`);

    const res = await request(app).get('/api/articles');
    expect(res.status).toBe(200);
    expect(res.body.articles).toHaveLength(1);
    expect(res.body.articles[0].title).toBe('Published Post');
  });

  it('PATCH /api/articles/:id/publish -> 200, publishes event', async () => {
    const postRes = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'Ready to Publish', content: 'YAY' });

    const articleId = postRes.body.id;

    const res = await request(app)
      .patch(`/api/articles/${articleId}/publish`)
      .set('Authorization', `Bearer ${authorToken}`);

    expect(res.status).toBe(200);
    expect(res.body.article.status).toBe('Published');

    expect(mockRabbit.publishMessage).toHaveBeenCalledWith('article.published', expect.objectContaining({
      articleId,
      title: 'Ready to Publish'
    }));
  });

  it('PATCH /api/articles/:id/publish already published -> 400', async () => {
    const postRes = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'Ready', content: 'YAY' });

    const articleId = postRes.body.id;
    await request(app)
      .patch(`/api/articles/${articleId}/publish`)
      .set('Authorization', `Bearer ${authorToken}`);

    const duplicateRes = await request(app)
      .patch(`/api/articles/${articleId}/publish`)
      .set('Authorization', `Bearer ${authorToken}`);

    expect(duplicateRes.status).toBe(400);
    expect(duplicateRes.body.error).toBe('Article is already published');
  });

  it('DELETE /api/articles/:id non-owner -> 403', async () => {
    const postRes = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`) // owner
      .send({ title: 'Mine', content: 'YAY' });

    const articleId = postRes.body.id;

    const evilAuthorToken = jwt.sign({ id: 'author-evil', email: 'evil@test.com', role: 'Author' }, 'test-secret');

    const delRes = await request(app)
      .delete(`/api/articles/${articleId}`)
      .set('Authorization', `Bearer ${evilAuthorToken}`);

    expect(delRes.status).toBe(403); // Forbidden
  });
});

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

describe('Article Service - Comments Integration', () => {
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
    
    // Create an article to comment on
    const postRes = await request(app)
      .post('/api/articles')
      .set('Authorization', `Bearer ${authorToken}`)
      .send({ title: 'Test Article', content: 'Testing comments' });
    
    articleId = postRes.body.id;
  });

  it('POST /api/articles/:id/comments -> 201', async () => {
    const res = await request(app)
      .post(`/api/articles/${articleId}/comments`)
      .set('Authorization', `Bearer ${readerToken}`)
      .send({ content: 'Nice article!' });

    expect(res.status).toBe(201);
    expect(res.body.content).toBe('Nice article!');
    expect(res.body.userId).toBe('reader-123'); // From token
  });

  it('POST /api/comments/:id/like -> 201, duplicate -> 409', async () => {
    const commentRes = await request(app)
      .post(`/api/articles/${articleId}/comments`)
      .set('Authorization', `Bearer ${readerToken}`)
      .send({ content: 'Like me' });
    
    const commentId = commentRes.body.id;

    const likeRes = await request(app)
      .post(`/api/comments/${commentId}/like`)
      .set('Authorization', `Bearer ${authorToken}`);

    expect(likeRes.status).toBe(201);
    expect(likeRes.body.message).toBe('Comment liked');

    const duplicateRes = await request(app)
      .post(`/api/comments/${commentId}/like`)
      .set('Authorization', `Bearer ${authorToken}`);

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.error).toBe('Already liked');
  });

  it('DELETE /api/comments/:id/like -> 200', async () => {
    const commentRes = await request(app)
      .post(`/api/articles/${articleId}/comments`)
      .set('Authorization', `Bearer ${readerToken}`)
      .send({ content: 'Unlike me' });
    
    const commentId = commentRes.body.id;

    await request(app)
      .post(`/api/comments/${commentId}/like`)
      .set('Authorization', `Bearer ${authorToken}`);

    const unlikeRes = await request(app)
      .delete(`/api/comments/${commentId}/like`)
      .set('Authorization', `Bearer ${authorToken}`);

    expect(unlikeRes.status).toBe(200);
    expect(unlikeRes.body.message).toBe('Like removed');
  });
});

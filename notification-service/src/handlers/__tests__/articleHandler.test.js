import { jest } from '@jest/globals';
import { handleArticleEvent } from '../articleHandler.js';

describe('handleArticleEvent', () => {
  let consoleSpy;

  beforeEach(() => {
    consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  test('article.published — logs follower notification with title', async () => {
    const message = {
      data: {
        articleId: 'art-uuid',
        authorId: 'auth-uuid',
        title: 'My Great Article',
        slug: 'my-great-article-123',
        publishedAt: '2026-03-19T12:00:00Z',
      },
    };

    await handleArticleEvent(message, 'article.published');

    const allOutput = consoleSpy.mock.calls.map((c) => c[0]).join('\n');
    expect(allOutput).toContain('FOLLOWER NOTIFICATION');
    expect(allOutput).toContain('My Great Article');
    expect(allOutput).toContain('auth-uuid');
  });

  test('unknown routing key — logs unhandled event', async () => {
    const message = { data: { id: 1 } };

    await handleArticleEvent(message, 'article.drafted');

    const allOutput = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(allOutput).toContain('Unhandled article event');
    expect(allOutput).toContain('article.drafted');
  });
});

import { jest } from '@jest/globals';

// Mock the Event model before importing the handler
const mockCreate = jest.fn();
jest.unstable_mockModule('../../models/index.js', () => ({
  Event: { create: mockCreate },
  sequelize: {},
}));

const { handleEvent } = await import('../eventHandler.js');

describe('handleEvent', () => {
  beforeEach(() => {
    mockCreate.mockReset();
  });

  test('persists event to DB with correct shape', async () => {
    mockCreate.mockResolvedValue({ id: 'event-uuid' });

    const message = {
      version: '1.0',
      timestamp: '2026-03-19T12:00:00Z',
      data: { userId: 'u1', email: 'test@blog.com' },
    };

    await handleEvent(message, 'user.created');

    expect(mockCreate).toHaveBeenCalledWith({
      eventType: 'created',
      routingKey: 'user.created',
      payload: message,
      receivedAt: expect.any(Date),
    });
  });

  test('re-throws on DB failure so message goes to DLX', async () => {
    mockCreate.mockRejectedValue(new Error('DB connection lost'));

    const message = { data: { id: 1 } };

    await expect(handleEvent(message, 'article.published'))
      .rejects
      .toThrow('DB connection lost');
  });
});

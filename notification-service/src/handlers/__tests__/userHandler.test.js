import { jest } from '@jest/globals';
import { handleUserEvent } from '../userHandler.js';

describe('handleUserEvent', () => {
  let consoleSpy;

  beforeEach(() => {
    consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  test('user.created — logs welcome email with user email', async () => {
    const message = {
      data: { email: 'newuser@blog.com', role: 'Reader', userId: 'uuid-1' },
    };

    await handleUserEvent(message, 'user.created');

    const allOutput = consoleSpy.mock.calls.map((c) => c[0]).join('\n');
    expect(allOutput).toContain('WELCOME EMAIL');
    expect(allOutput).toContain('newuser@blog.com');
    expect(allOutput).toContain('Reader');
  });

  test('user.updated — logs profile update notification', async () => {
    const message = {
      data: { userId: 'uuid-1', firstName: 'John', lastName: 'Doe' },
    };

    await handleUserEvent(message, 'user.updated');

    const allOutput = consoleSpy.mock.calls.map((c) => c[0]).join('\n');
    expect(allOutput).toContain('PROFILE UPDATE NOTIFICATION');
    expect(allOutput).toContain('uuid-1');
    expect(allOutput).toContain('John');
  });

  test('unknown routing key — logs unhandled event', async () => {
    const message = { data: { foo: 'bar' } };

    await handleUserEvent(message, 'user.deleted');

    const allOutput = consoleSpy.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(allOutput).toContain('Unhandled user event');
    expect(allOutput).toContain('user.deleted');
  });
});

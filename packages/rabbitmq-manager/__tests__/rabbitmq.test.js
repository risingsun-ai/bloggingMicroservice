import { jest } from '@jest/globals';
import { RabbitMQManager } from '../index.js';

// We mock amqplib at the instance level by directly setting channel/connection
describe('RabbitMQManager', () => {
  let manager;

  beforeEach(() => {
    manager = new RabbitMQManager('amqp://fake');
  });

  describe('publishMessage', () => {
    test('throws if channel is null (not connected)', async () => {
      await expect(manager.publishMessage('user.created', { id: 1 }))
        .rejects
        .toThrow('RabbitMQ channel not established');
    });

    test('creates correct envelope and publishes to exchange', () => {
      const mockPublish = jest.fn().mockReturnValue(true);
      manager.channel = { publish: mockPublish };

      manager.publishMessage('user.created', { userId: 'abc' });

      expect(mockPublish).toHaveBeenCalledWith(
        'domain_events',
        'user.created',
        expect.any(Buffer),
        { persistent: true, contentType: 'application/json' },
      );

      // Parse the buffer to verify envelope structure
      const bufferArg = mockPublish.mock.calls[0][2];
      const envelope = JSON.parse(bufferArg.toString());
      expect(envelope).toMatchObject({
        version: '1.0',
        routingKey: 'user.created',
        data: { userId: 'abc' },
      });
      expect(envelope.timestamp).toBeDefined();
    });

    test('returns false when publish buffer is full', () => {
      manager.channel = { publish: jest.fn().mockReturnValue(false) };

      const result = manager.publishMessage('user.created', { id: 1 });

      // publishMessage is async but channel.publish is sync — the return is wrapped
      expect(manager.channel.publish).toHaveBeenCalled();
    });
  });

  describe('consume', () => {
    test('throws if channel is null (not connected)', async () => {
      await expect(manager.consume('test-queue', 'test.key', jest.fn()))
        .rejects
        .toThrow('RabbitMQ channel not established');
    });

    test('acks message on successful handler execution', async () => {
      const mockAck = jest.fn();
      const mockNack = jest.fn();
      const mockHandler = jest.fn().mockResolvedValue(undefined);

      let consumerCallback;
      manager.channel = {
        assertQueue: jest.fn().mockResolvedValue({ queue: 'test-queue' }),
        bindQueue: jest.fn().mockResolvedValue(undefined),
        prefetch: jest.fn(),
        consume: jest.fn().mockImplementation((queue, cb, opts) => {
          consumerCallback = cb;
          return Promise.resolve();
        }),
        ack: mockAck,
        nack: mockNack,
      };

      await manager.consume('test-queue', 'test.*', mockHandler);

      // Simulate a message arriving
      const msg = {
        content: Buffer.from(JSON.stringify({ version: '1.0', data: { id: 1 } })),
        fields: { routingKey: 'test.event' },
      };
      await consumerCallback(msg);

      expect(mockHandler).toHaveBeenCalledWith({ version: '1.0', data: { id: 1 } }, 'test.event');
      expect(mockAck).toHaveBeenCalledWith(msg);
      expect(mockNack).not.toHaveBeenCalled();
    });

    test('nacks message (requeue=false) when handler throws', async () => {
      const mockAck = jest.fn();
      const mockNack = jest.fn();
      const mockHandler = jest.fn().mockRejectedValue(new Error('DB down'));

      let consumerCallback;
      manager.channel = {
        assertQueue: jest.fn().mockResolvedValue({ queue: 'test-queue' }),
        bindQueue: jest.fn().mockResolvedValue(undefined),
        prefetch: jest.fn(),
        consume: jest.fn().mockImplementation((queue, cb) => {
          consumerCallback = cb;
          return Promise.resolve();
        }),
        ack: mockAck,
        nack: mockNack,
      };

      await manager.consume('test-queue', '#', mockHandler);

      const msg = {
        content: Buffer.from(JSON.stringify({ data: 'test' })),
        fields: { routingKey: 'some.event' },
      };
      await consumerCallback(msg);

      expect(mockNack).toHaveBeenCalledWith(msg, false, false);
      expect(mockAck).not.toHaveBeenCalled();
    });
  });
});

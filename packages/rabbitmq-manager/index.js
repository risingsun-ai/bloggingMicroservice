import amqp from 'amqplib';

export class RabbitMQManager {
  /**
   * @param {string} url - AMQP connection URL
   */
  constructor(url = process.env.RABBITMQ_URL || 'amqp://localhost') {
    this.url = url;
    this.connection = null;
    this.channel = null;
    this.exchange = 'domain_events';
    this.dlxExchange = 'domain_events.dlx';
    this._reconnectTimeout = 5000;
  }

  /**
   * Establish connection, declare exchanges and DLQ.
   * Automatically retries on failure.
   */
  async connect() {
    try {
      this.connection = await amqp.connect(this.url);
      this.channel = await this.connection.createChannel();

      // ── Dead Letter Exchange & Queue ──
      await this.channel.assertExchange(this.dlxExchange, 'direct', { durable: true });
      const dlq = await this.channel.assertQueue('dead_letters', { durable: true });
      await this.channel.bindQueue(dlq.queue, this.dlxExchange, 'dead_letters.routing.key');

      // ── Main Topic Exchange ──
      await this.channel.assertExchange(this.exchange, 'topic', { durable: true });

      // Graceful shutdown
      this.connection.on('close', () => {
        console.warn('[RabbitMQ] Connection closed. Reconnecting...');
        setTimeout(() => this.connect(), this._reconnectTimeout);
      });

      this.connection.on('error', (err) => {
        console.error('[RabbitMQ] Connection error:', err.message);
      });

      console.log('✅ Connected to RabbitMQ successfully.');
      return this;
    } catch (error) {
      console.error('❌ RabbitMQ Connection Error:', error.message);
      console.log(`   Retrying in ${this._reconnectTimeout / 1000}s...`);
      await new Promise((r) => setTimeout(r, this._reconnectTimeout));
      return this.connect();
    }
  }

  /**
   * Publish a message to the topic exchange.
   * @param {string} routingKey - e.g. 'user.created', 'article.published'
   * @param {object} data - The event payload
   */
  async publishMessage(routingKey, data) {
    if (!this.channel) throw new Error('RabbitMQ channel not established. Call connect() first.');

    const envelope = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      routingKey,
      data,
    };

    const payload = Buffer.from(JSON.stringify(envelope));
    const success = this.channel.publish(this.exchange, routingKey, payload, {
      persistent: true,
      contentType: 'application/json',
    });

    if (success) {
      console.log(`[RabbitMQ] ✉ Published → ${routingKey}`);
    } else {
      console.warn(`[RabbitMQ] ⚠ Publish buffer full for ${routingKey}`);
    }

    return success;
  }

  /**
   * Consume messages from a queue bound to the topic exchange.
   * @param {string} queueName  - e.g. 'notif.user_events'
   * @param {string} routingKey - e.g. 'user.*', '#'
   * @param {(content: object, routingKey: string) => Promise<void>} onMessage
   */
  async consume(queueName, routingKey, onMessage) {
    if (!this.channel) throw new Error('RabbitMQ channel not established. Call connect() first.');

    await this.channel.assertQueue(queueName, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': this.dlxExchange,
        'x-dead-letter-routing-key': 'dead_letters.routing.key',
      },
    });

    await this.channel.bindQueue(queueName, this.exchange, routingKey);
    this.channel.prefetch(10);

    await this.channel.consume(
      queueName,
      async (msg) => {
        if (!msg) return;
        try {
          const content = JSON.parse(msg.content.toString());
          await onMessage(content, msg.fields.routingKey);
          this.channel.ack(msg);
        } catch (error) {
          console.error(`[RabbitMQ] ✗ Error processing message on ${queueName}:`, error.message);
          // nack with requeue=false → routes to DLX
          this.channel.nack(msg, false, false);
        }
      },
      { noAck: false },
    );

    console.log(`[RabbitMQ] 👂 Consuming ${queueName} (key: ${routingKey})`);
  }

  /**
   * Gracefully close the connection.
   */
  async close() {
    try {
      if (this.channel) await this.channel.close();
      if (this.connection) await this.connection.close();
      console.log('[RabbitMQ] Connection closed gracefully.');
    } catch (err) {
      console.error('[RabbitMQ] Error closing connection:', err.message);
    }
  }
}

/**
 * Factory function — makes it easy to create testable instances.
 * @param {string} [url]
 */
export const createRabbitMQManager = (url) => new RabbitMQManager(url);

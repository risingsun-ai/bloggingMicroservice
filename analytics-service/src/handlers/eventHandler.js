import { Event } from '../models/index.js';

/**
 * Persists every incoming domain event to the analytics database.
 *
 * @param {object} message  - The parsed event envelope
 * @param {string} routingKey - e.g. 'user.created', 'article.published'
 */
export const handleEvent = async (message, routingKey) => {
  try {
    await Event.create({
      eventType: routingKey.split('.').pop(),
      routingKey,
      payload: message,
      receivedAt: new Date(),
    });
    console.log(`[Analytics] 📊 Recorded event: ${routingKey}`);
  } catch (error) {
    console.error(`[Analytics] ✗ Failed to persist event ${routingKey}:`, error.message);
    throw error; // Re-throw so RabbitMQManager nacks the message → DLX
  }
};

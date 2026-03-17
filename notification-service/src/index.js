import express from 'express';
import cors from 'cors';
import { RabbitMQManager } from '../packages/rabbitmq-manager/index.js';
import { handleUserEvent } from './handlers/userHandler.js';
import { handleArticleEvent } from './handlers/articleHandler.js';

export const createApp = () => {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'notification-service' }));

  return app;
};

const start = async () => {
  const app = createApp();
  const PORT = process.env.PORT || 3003;

  // ── RabbitMQ ──
  const rabbit = new RabbitMQManager();
  await rabbit.connect();

  // Subscribe to user events  (routing key: user.*)
  await rabbit.consume('notif.user_events', 'user.*', handleUserEvent);

  // Subscribe to article events (routing key: article.published)
  await rabbit.consume('notif.article_events', 'article.published', handleArticleEvent);

  // Health endpoint only — no public API
  app.listen(PORT, () => {
    console.log(`🚀 Notification Service (consumer) on http://localhost:${PORT}`);
  });
};

start();

import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.js';
import { sequelize } from './models/index.js';
import { RabbitMQManager } from '../packages/rabbitmq-manager/index.js';
import articleRoutes from './routes/articles.js';
import commentRoutes from './routes/comments.js';
import bookmarkRoutes from './routes/bookmarks.js';
import categoryRoutes from './routes/categories.js';

export const createApp = () => {
  const app = express();

  app.use(cors());
  app.use(morgan('dev'));
  app.use(express.json());

  // ── Swagger UI ──
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // ── Routes ──
  app.use('/api/articles', articleRoutes);
  app.use('/api/articles', commentRoutes);   // Nested: /api/articles/:articleId/comments
  app.use('/api/bookmarks', bookmarkRoutes);
  app.use('/api/categories', categoryRoutes);

  // ── Health Check ──
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'article-service' }));

  return app;
};

const start = async () => {
  const app = createApp();
  const PORT = process.env.PORT || 3002;

  // ── Database ──
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });
    console.log('✅ Article DB connected & synced.');
  } catch (err) {
    console.error('❌ DB connection failed:', err.message);
    process.exit(1);
  }

  // ── RabbitMQ ──
  try {
    const rabbit = new RabbitMQManager();
    await rabbit.connect();
    app.locals.rabbit = rabbit;
  } catch (err) {
    console.error('⚠ RabbitMQ connection failed (non-fatal):', err.message);
  }

  app.listen(PORT, () => {
    console.log(`🚀 Article Service on http://localhost:${PORT}`);
    console.log(`📄 Swagger docs: http://localhost:${PORT}/api-docs`);
  });
};

start();

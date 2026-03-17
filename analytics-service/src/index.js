import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { swaggerSpec } from './config/swagger.js';
import { sequelize } from './models/index.js';
import { RabbitMQManager } from '../packages/rabbitmq-manager/index.js';
import { handleEvent } from './handlers/eventHandler.js';
import eventsRoutes from './routes/events.js';

export const createApp = () => {
  const app = express();

  app.use(cors());
  app.use(morgan('dev'));
  app.use(express.json());

  // ── Swagger UI ──
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // ── Routes ──
  app.use('/api/events', eventsRoutes);

  // ── Health Check ──
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'analytics-service' }));

  return app;
};

const start = async () => {
  const app = createApp();
  const PORT = process.env.PORT || 3004;

  // ── Database ──
  try {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });
    console.log('✅ Analytics DB connected & synced.');
  } catch (err) {
    console.error('❌ DB connection failed:', err.message);
    process.exit(1);
  }

  // ── RabbitMQ — wildcard consumer (#) ──
  const rabbit = new RabbitMQManager();
  await rabbit.connect();
  await rabbit.consume('analytics.all_events', '#', handleEvent);

  app.listen(PORT, () => {
    console.log(`🚀 Analytics Service on http://localhost:${PORT}`);
    console.log(`📄 Swagger docs: http://localhost:${PORT}/api-docs`);
  });
};

start();

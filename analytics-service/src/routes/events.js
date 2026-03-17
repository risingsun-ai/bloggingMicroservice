import { Router } from 'express';
import { Event } from '../models/index.js';
import { Op } from 'sequelize';

const router = Router();

/**
 * @openapi
 * /events:
 *   get:
 *     tags: [Events]
 *     summary: Query recorded analytics events
 *     parameters:
 *       - in: query
 *         name: routingKey
 *         schema: { type: string }
 *         description: Filter by routing key (e.g. user.created)
 *       - in: query
 *         name: from
 *         schema: { type: string, format: date-time }
 *         description: Start date filter
 *       - in: query
 *         name: to
 *         schema: { type: string, format: date-time }
 *         description: End date filter
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *     responses:
 *       200:
 *         description: Paginated list of events
 */
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const offset = (page - 1) * limit;

    const where = {};

    if (req.query.routingKey) {
      where.routingKey = req.query.routingKey;
    }
    if (req.query.from || req.query.to) {
      where.receivedAt = {};
      if (req.query.from) where.receivedAt[Op.gte] = new Date(req.query.from);
      if (req.query.to) where.receivedAt[Op.lte] = new Date(req.query.to);
    }

    const { count, rows } = await Event.findAndCountAll({
      where,
      order: [['receivedAt', 'DESC']],
      limit,
      offset,
    });

    return res.json({
      events: rows,
      pagination: { total: count, page, limit, totalPages: Math.ceil(count / limit) },
    });
  } catch (error) {
    console.error('List events error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /events/summary:
 *   get:
 *     tags: [Events]
 *     summary: Get aggregated event counts by routing key
 *     responses:
 *       200:
 *         description: Summary of event counts
 */
router.get('/summary', async (_req, res) => {
  try {
    const summary = await Event.findAll({
      attributes: [
        'routingKey',
        [Event.sequelize.fn('COUNT', Event.sequelize.col('id')), 'count'],
      ],
      group: ['routingKey'],
      order: [[Event.sequelize.fn('COUNT', Event.sequelize.col('id')), 'DESC']],
    });

    return res.json(summary);
  } catch (error) {
    console.error('Event summary error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

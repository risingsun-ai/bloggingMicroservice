import { Router } from 'express';
import { authenticate } from '../../packages/auth-middleware/index.js';
import { Bookmark, Article } from '../models/index.js';

const router = Router();

/**
 * @openapi
 * /bookmarks:
 *   get:
 *     tags: [Bookmarks]
 *     summary: List current user's bookmarks
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: List of bookmarked articles
 */
router.get('/', authenticate, async (req, res) => {
  try {
    const bookmarks = await Bookmark.findAll({
      where: { userId: req.user.id },
      include: [{ model: Article, attributes: ['id', 'title', 'slug', 'status', 'publishedAt'] }],
      order: [['createdAt', 'DESC']],
    });
    return res.json(bookmarks);
  } catch (error) {
    console.error('List bookmarks error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /bookmarks/{articleId}:
 *   post:
 *     tags: [Bookmarks]
 *     summary: Bookmark an article
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Bookmark created
 *       409:
 *         description: Already bookmarked
 */
router.post('/:articleId', authenticate, async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.articleId);
    if (!article) {
      return res.status(404).json({ error: 'Article not found' });
    }

    const existing = await Bookmark.findOne({
      where: { articleId: req.params.articleId, userId: req.user.id },
    });

    if (existing) {
      return res.status(409).json({ error: 'Already bookmarked' });
    }

    const bookmark = await Bookmark.create({
      articleId: req.params.articleId,
      userId: req.user.id,
    });

    return res.status(201).json(bookmark);
  } catch (error) {
    console.error('Create bookmark error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /bookmarks/{articleId}:
 *   delete:
 *     tags: [Bookmarks]
 *     summary: Remove a bookmark
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Bookmark removed
 *       404:
 *         description: Bookmark not found
 */
router.delete('/:articleId', authenticate, async (req, res) => {
  try {
    const bookmark = await Bookmark.findOne({
      where: { articleId: req.params.articleId, userId: req.user.id },
    });

    if (!bookmark) {
      return res.status(404).json({ error: 'Bookmark not found' });
    }

    await bookmark.destroy();
    return res.json({ message: 'Bookmark removed' });
  } catch (error) {
    console.error('Remove bookmark error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

import { Router } from 'express';
import { authenticate } from '../../packages/auth-middleware/index.js';
import { Comment, CommentLike, Article } from '../models/index.js';

const router = Router();

/**
 * @openapi
 * /articles/{articleId}/comments:
 *   get:
 *     tags: [Comments]
 *     summary: List comments for an article
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: List of comments
 */
router.get('/:articleId/comments', async (req, res) => {
  try {
    const comments = await Comment.findAll({
      where: { articleId: req.params.articleId },
      include: [{ model: CommentLike }],
      order: [['createdAt', 'DESC']],
    });
    return res.json(comments);
  } catch (error) {
    console.error('List comments error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{articleId}/comments:
 *   post:
 *     tags: [Comments]
 *     summary: Add a comment to an article
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [content]
 *             properties:
 *               content: { type: string }
 *     responses:
 *       201:
 *         description: Comment created
 */
router.post('/:articleId/comments', authenticate, async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.articleId);
    if (!article) {
      return res.status(404).json({ error: 'Article not found' });
    }

    const { content } = req.body;
    if (!content) {
      return res.status(400).json({ error: 'Content is required' });
    }

    const comment = await Comment.create({
      articleId: req.params.articleId,
      userId: req.user.id,
      content,
    });

    return res.status(201).json(comment);
  } catch (error) {
    console.error('Create comment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{articleId}/comments/{commentId}:
 *   put:
 *     tags: [Comments]
 *     summary: Update a comment
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: commentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Comment updated
 */
router.put('/:articleId/comments/:commentId', authenticate, async (req, res) => {
  try {
    const comment = await Comment.findOne({
      where: { id: req.params.commentId, articleId: req.params.articleId },
    });

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    if (comment.userId !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Not authorized to update this comment' });
    }

    await comment.update({ content: req.body.content });
    return res.json(comment);
  } catch (error) {
    console.error('Update comment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{articleId}/comments/{commentId}:
 *   delete:
 *     tags: [Comments]
 *     summary: Delete a comment
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: commentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Comment deleted
 */
router.delete('/:articleId/comments/:commentId', authenticate, async (req, res) => {
  try {
    const comment = await Comment.findOne({
      where: { id: req.params.commentId, articleId: req.params.articleId },
    });

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found' });
    }

    if (comment.userId !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Not authorized to delete this comment' });
    }

    await comment.destroy();
    return res.json({ message: 'Comment deleted' });
  } catch (error) {
    console.error('Delete comment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{articleId}/comments/{commentId}/like:
 *   post:
 *     tags: [Comments]
 *     summary: Like a comment
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: commentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       201:
 *         description: Comment liked
 *       409:
 *         description: Already liked
 */
router.post('/:articleId/comments/:commentId/like', authenticate, async (req, res) => {
  try {
    const existing = await CommentLike.findOne({
      where: { commentId: req.params.commentId, userId: req.user.id },
    });

    if (existing) {
      return res.status(409).json({ error: 'Already liked' });
    }

    const like = await CommentLike.create({
      commentId: req.params.commentId,
      userId: req.user.id,
    });

    return res.status(201).json(like);
  } catch (error) {
    console.error('Like comment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{articleId}/comments/{commentId}/like:
 *   delete:
 *     tags: [Comments]
 *     summary: Unlike a comment
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: articleId
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - in: path
 *         name: commentId
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Like removed
 *       404:
 *         description: Like not found
 */
router.delete('/:articleId/comments/:commentId/like', authenticate, async (req, res) => {
  try {
    const like = await CommentLike.findOne({
      where: { commentId: req.params.commentId, userId: req.user.id },
    });

    if (!like) {
      return res.status(404).json({ error: 'Like not found' });
    }

    await like.destroy();
    return res.json({ message: 'Like removed' });
  } catch (error) {
    console.error('Unlike comment error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

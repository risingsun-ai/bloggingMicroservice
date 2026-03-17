import { Router } from 'express';
import slugify from 'slugify';
import { authenticate, authorizeRoles } from '../../packages/auth-middleware/index.js';
import { Article, Category, Comment, Bookmark } from '../models/index.js';

const router = Router();

/**
 * @openapi
 * /articles:
 *   get:
 *     tags: [Articles]
 *     summary: List all published articles
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10 }
 *     responses:
 *       200:
 *         description: Paginated articles list
 */
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const offset = (page - 1) * limit;

    const { count, rows } = await Article.findAndCountAll({
      where: { status: 'Published' },
      include: [{ model: Category, through: { attributes: [] } }],
      order: [['publishedAt', 'DESC']],
      limit,
      offset,
    });

    return res.json({
      articles: rows,
      pagination: { total: count, page, limit, totalPages: Math.ceil(count / limit) },
    });
  } catch (error) {
    console.error('List articles error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/my:
 *   get:
 *     tags: [Articles]
 *     summary: List current author's articles (all statuses)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Author's articles
 */
router.get('/my', authenticate, async (req, res) => {
  try {
    const articles = await Article.findAll({
      where: { authorId: req.user.id },
      include: [{ model: Category, through: { attributes: [] } }],
      order: [['createdAt', 'DESC']],
    });
    return res.json(articles);
  } catch (error) {
    console.error('My articles error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{id}:
 *   get:
 *     tags: [Articles]
 *     summary: Get a single article by ID
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Article details
 *       404:
 *         description: Not found
 */
router.get('/:id', async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id, {
      include: [
        { model: Category, through: { attributes: [] } },
        { model: Comment, order: [['createdAt', 'DESC']] },
        { model: Bookmark },
      ],
    });

    if (!article) {
      return res.status(404).json({ error: 'Article not found' });
    }
    return res.json(article);
  } catch (error) {
    console.error('Get article error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles:
 *   post:
 *     tags: [Articles]
 *     summary: Create a new article (Draft)
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateArticle'
 *     responses:
 *       201:
 *         description: Article created
 *       403:
 *         description: Forbidden
 */
router.post('/', authenticate, authorizeRoles('Admin', 'Author'), async (req, res) => {
  try {
    const { title, content, categoryIds } = req.body;

    if (!title || !content) {
      return res.status(400).json({ error: 'Title and content are required' });
    }

    const slug = slugify(title, { lower: true, strict: true }) + '-' + Date.now();

    const article = await Article.create({
      authorId: req.user.id,
      title,
      slug,
      content,
      status: 'Draft',
    });

    // Link categories if provided
    if (categoryIds && categoryIds.length > 0) {
      const categories = await Category.findAll({ where: { id: categoryIds } });
      await article.setCategories(categories);
    }

    const result = await Article.findByPk(article.id, {
      include: [{ model: Category, through: { attributes: [] } }],
    });

    return res.status(201).json(result);
  } catch (error) {
    console.error('Create article error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{id}:
 *   put:
 *     tags: [Articles]
 *     summary: Update an article
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateArticle'
 *     responses:
 *       200:
 *         description: Article updated
 *       404:
 *         description: Not found
 */
router.put('/:id', authenticate, authorizeRoles('Admin', 'Author'), async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id);
    if (!article) {
      return res.status(404).json({ error: 'Article not found' });
    }

    // Only the author or admin can update
    if (article.authorId !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Not authorized to update this article' });
    }

    const { title, content, categoryIds } = req.body;
    const updates = {};
    if (title) {
      updates.title = title;
      updates.slug = slugify(title, { lower: true, strict: true }) + '-' + Date.now();
    }
    if (content) updates.content = content;

    await article.update(updates);

    if (categoryIds) {
      const categories = await Category.findAll({ where: { id: categoryIds } });
      await article.setCategories(categories);
    }

    const result = await Article.findByPk(article.id, {
      include: [{ model: Category, through: { attributes: [] } }],
    });

    return res.json(result);
  } catch (error) {
    console.error('Update article error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{id}/publish:
 *   patch:
 *     tags: [Articles]
 *     summary: Publish a draft article
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Article published — emits article.published event
 *       400:
 *         description: Already published
 *       404:
 *         description: Not found
 */
router.patch('/:id/publish', authenticate, authorizeRoles('Admin', 'Author'), async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id);
    if (!article) {
      return res.status(404).json({ error: 'Article not found' });
    }

    if (article.authorId !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Not authorized' });
    }

    if (article.status === 'Published') {
      return res.status(400).json({ error: 'Article is already published' });
    }

    await article.update({ status: 'Published', publishedAt: new Date() });

    // ── Emit article.published event ──
    if (req.app.locals.rabbit) {
      await req.app.locals.rabbit.publishMessage('article.published', {
        articleId: article.id,
        authorId: article.authorId,
        title: article.title,
        slug: article.slug,
        publishedAt: article.publishedAt,
      });
    }

    return res.json({ message: 'Article published', article });
  } catch (error) {
    console.error('Publish article error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @openapi
 * /articles/{id}:
 *   delete:
 *     tags: [Articles]
 *     summary: Delete an article
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Article deleted
 *       404:
 *         description: Not found
 */
router.delete('/:id', authenticate, authorizeRoles('Admin', 'Author'), async (req, res) => {
  try {
    const article = await Article.findByPk(req.params.id);
    if (!article) {
      return res.status(404).json({ error: 'Article not found' });
    }

    if (article.authorId !== req.user.id && req.user.role !== 'Admin') {
      return res.status(403).json({ error: 'Not authorized to delete this article' });
    }

    await article.destroy();
    return res.json({ message: 'Article deleted' });
  } catch (error) {
    console.error('Delete article error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;

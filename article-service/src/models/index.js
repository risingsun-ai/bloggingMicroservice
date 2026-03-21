import { Sequelize, DataTypes } from 'sequelize';

const sequelize = new Sequelize(
  process.env.DB_NAME || 'article_db',
  process.env.DB_USER || 'root',
  process.env.DB_PASSWORD || 'rootpassword',
  {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 3306,
    dialect: process.env.DB_DIALECT || 'mysql',
    storage: process.env.DB_STORAGE, // used for sqlite
    logging: false,
  },
);

// ── Article ──
const Article = sequelize.define('Article', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  authorId: { type: DataTypes.UUID, allowNull: false },
  title: { type: DataTypes.STRING, allowNull: false },
  slug: { type: DataTypes.STRING, unique: true, allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false },
  status: {
    type: DataTypes.ENUM('Draft', 'Published'),
    defaultValue: 'Draft',
  },
  publishedAt: { type: DataTypes.DATE, allowNull: true },
}, { timestamps: true });

// ── Category ──
const Category = sequelize.define('Category', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name: { type: DataTypes.STRING, unique: true, allowNull: false },
  slug: { type: DataTypes.STRING, unique: true, allowNull: false },
}, { timestamps: false });

// ── ArticleCategory (join table) ──
const ArticleCategory = sequelize.define('ArticleCategory', {}, { timestamps: false });

// ── Comment ──
const Comment = sequelize.define('Comment', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  articleId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false },
}, { timestamps: true });

// ── CommentLike ──
const CommentLike = sequelize.define('CommentLike', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  commentId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
}, {
  timestamps: true,
  indexes: [{ unique: true, fields: ['commentId', 'userId'] }],
});

// ── Bookmark ──
const Bookmark = sequelize.define('Bookmark', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  articleId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
}, {
  timestamps: true,
  indexes: [{ unique: true, fields: ['articleId', 'userId'] }],
});

// ── Associations ──
Article.belongsToMany(Category, { through: ArticleCategory });
Category.belongsToMany(Article, { through: ArticleCategory });

Article.hasMany(Comment, { foreignKey: 'articleId', onDelete: 'CASCADE' });
Comment.belongsTo(Article, { foreignKey: 'articleId' });

Comment.hasMany(CommentLike, { foreignKey: 'commentId', onDelete: 'CASCADE' });
CommentLike.belongsTo(Comment, { foreignKey: 'commentId' });

Article.hasMany(Bookmark, { foreignKey: 'articleId', onDelete: 'CASCADE' });
Bookmark.belongsTo(Article, { foreignKey: 'articleId' });

export { sequelize, Article, Category, ArticleCategory, Comment, CommentLike, Bookmark };

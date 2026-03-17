# Event-Driven Article Blogging System Blueprint

As requested, here is the technical blueprint and implementation guide for your distributed blogging system. This design emphasizes high decoupling between services through an event-driven architecture using RabbitMQ.

## 1. System Architecture

The architecture consists of four distinct microservices, each with its own single-responsibility boundary. Synchronous calls (e.g., REST/HTTP) are entirely avoided between the core business services. Instead, communication flows asynchronously via RabbitMQ.

```mermaid
flowchart TD
    Client(("Client App"))

    subgraph "API Gateway"
        Gateway["API Gateway"]
    end

    Client --> Gateway

    subgraph "Microservices (Node.js/Express ESM)"
        Identity["Identity Service<br>(Port: 3001)"]
        Article["Article Service<br>(Port: 3002)"]
        Notification["Notification Service<br>(Consumer Only)"]
        Analytics["Analytics Service<br>(Consumer Only)"]
    end

    Gateway -->|"Auth/Profile Routes"| Identity
    Gateway -->|"Blog/Comment Routes"| Article

    subgraph "Databases (MySQL 8)"
        DB_Identity[("Identity DB")]
        DB_Article[("Article DB")]
        DB_Analytics[("Analytics DB")]
    end

    Identity <--> DB_Identity
    Article <--> DB_Article
    Analytics <--> DB_Analytics

    subgraph "RabbitMQ Message Broker"
        Exchange_Domain["Exchange: domain_events<br>(Topic)"]
        DLX["Exchange: domain_events.dlx<br>(Direct)"]
        
        Q_Notif_User["Queue: notif.user_events"]
        Q_Notif_Article["Queue: notif.article_events"]
        Q_Analyt_All["Queue: analytics.all_events"]
        Q_DLQ["Queue: dead_letters"]
        
        Exchange_Domain -- "user.#" --> Q_Notif_User
        Exchange_Domain -- "article.published" --> Q_Notif_Article
        Exchange_Domain -- "#" --> Q_Analyt_All
        
        DLX --> Q_DLQ
    end

    Identity -- "Publish: user.created<br>user.updated" --> Exchange_Domain
    Article -- "Publish: article.published" --> Exchange_Domain

    Q_Notif_User -. "Consume" .-> Notification
    Q_Notif_Article -. "Consume" .-> Notification
    Q_Analyt_All -. "Consume" .-> Analytics
```

---

## 2. Database Schema (MySQL + Sequelize)

Each service manages its own strictly isolated database.

### Identity Service Schema
```typescript
// Users Table
const User = sequelize.define('User', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  email: { type: DataTypes.STRING, unique: true, allowNull: false },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  role: { 
    type: DataTypes.ENUM('Admin', 'Author', 'Reader'), 
    defaultValue: 'Reader' 
  }
}, { timestamps: true });

// Profiles Table
const Profile = sequelize.define('Profile', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  userId: { type: DataTypes.UUID, allowNull: false, unique: true },
  firstName: { type: DataTypes.STRING },
  lastName: { type: DataTypes.STRING },
  bio: { type: DataTypes.TEXT },
  avatarUrl: { type: DataTypes.STRING }
}, { timestamps: true });

User.hasOne(Profile, { foreignKey: 'userId', onDelete: 'CASCADE' });
Profile.belongsTo(User, { foreignKey: 'userId' });
```

### Article Service Schema
```typescript
// Articles Table
const Article = sequelize.define('Article', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  authorId: { type: DataTypes.UUID, allowNull: false }, // References Identity DB conceptually, NOT a strict FK
  title: { type: DataTypes.STRING, allowNull: false },
  slug: { type: DataTypes.STRING, unique: true, allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false },
  status: { 
    type: DataTypes.ENUM('Draft', 'Published'), 
    defaultValue: 'Draft' 
  },
  publishedAt: { type: DataTypes.DATE, allowNull: true }
}, { timestamps: true });

// Categories Table
const Category = sequelize.define('Category', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  name: { type: DataTypes.STRING, unique: true },
  slug: { type: DataTypes.STRING, unique: true }
}, { timestamps: false });

const ArticleCategory = sequelize.define('ArticleCategory', {}, { timestamps: false });
Article.belongsToMany(Category, { through: ArticleCategory });
Category.belongsToMany(Article, { through: ArticleCategory });

// Comments Table
const Comment = sequelize.define('Comment', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  articleId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false }
}, { timestamps: true });

// CommentLikes Table
const CommentLike = sequelize.define('CommentLike', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  commentId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false }
}, { timestamps: true, indexes: [{ unique: true, fields: ['commentId', 'userId'] }] });

// Bookmarks Table
const Bookmark = sequelize.define('Bookmark', {
  id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  articleId: { type: DataTypes.UUID, allowNull: false },
  userId: { type: DataTypes.UUID, allowNull: false }
}, { timestamps: true, indexes: [{ unique: true, fields: ['articleId', 'userId'] }] });

Article.hasMany(Comment, { foreignKey: 'articleId' });
Comment.belongsTo(Article, { foreignKey: 'articleId' });
Comment.hasMany(CommentLike, { foreignKey: 'commentId' });
```

---

## 3. RabbitMQ Strategy

> [!TIP]
> A **Topic Exchange** (`domain_events`) allows for flexible and granular routing based on wildcard keys (`#` matches zero or more words, `*` matches exactly one word).

### Architecture
- **Main Exchange:** `domain_events` (Type: `topic`, Durable: true)
- **DLX Exchange:** `domain_events.dlx` (Type: `direct`, Durable: true)

### Queues & Bindings
1. **`notif.user_events`**
   - Bound to `domain_events` via routing key: `user.*` (captures `user.created`, `user.updated`).
   - Consumer: Notification Service (sends welcome emails, profile updates).
2. **`notif.article_events`**
   - Bound to `domain_events` via routing key: `article.published` (ignores `article.drafted`).
   - Consumer: Notification Service (notifies followers regarding new articles).
3. **`analytics.all_events`**
   - Bound to `domain_events` via routing key: `#` (captures absolutely everything).
   - Consumer: Analytics Service (records metrics to its DB).

### Dead Letter Logic & Retries
Every main queue is declared with specific `x-dead-letter-exchange` arguments pointing to `domain_events.dlx`. 
If consumer logic throws an exception (e.g. SMTP server down), the consumer will `nack` (negative-acknowledge) the message. You can attempt transient retries in-memory, but once it fails permanently and is 'nacked' with `requeue: false`, RabbitMQ routes the message to the DLQ (`dead_letters`). An operator can then inspect the payload and replay it once the issue is fixed.

---

## 4. Code Samples (ESM)

### JWT & RBAC Middleware (`middleware/auth.js`)
```javascript
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'supersecret_fallback';

/**
 * Authenticate incoming requests
 */
export const authenticate = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload; // e.g. { id: 'uuid', role: 'Author', iat: ..., exp: ... }
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Token expired or invalid' });
  }
};

/**
 * Role-Based Access Control (RBAC) middleware factory
 * Example usage: authorizeRoles('Admin', 'Author')
 */
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        error: `Forbidden: Requires one of following roles: ${allowedRoles.join(', ')}` 
      });
    }
    next();
  };
};
```

### Robust RabbitMQ Manager (`utils/rabbitmq.js`)
```javascript
import amqp from 'amqplib';

export class RabbitMQManager {
  constructor(url = process.env.RABBITMQ_URL || 'amqp://localhost') {
    this.url = url;
    this.connection = null;
    this.channel = null;
    this.exchange = 'domain_events';
    this.dlxExchange = 'domain_events.dlx';
  }

  async connect() {
    try {
      this.connection = await amqp.connect(this.url);
      this.channel = await this.connection.createChannel();
      
      // Setup DLX
      await this.channel.assertExchange(this.dlxExchange, 'direct', { durable: true });
      const dlq = await this.channel.assertQueue('dead_letters', { durable: true });
      await this.channel.bindQueue(dlq.queue, this.dlxExchange, 'dead_letters.routing.key');

      // Setup Main Exchange
      await this.channel.assertExchange(this.exchange, 'topic', { durable: true });
      
      console.log('✅ Connected to RabbitMQ successfully.');
    } catch (error) {
      console.error('❌ RabbitMQ Connection Error:', error);
      setTimeout(() => this.connect(), 5000); // Retry logic
    }
  }

  async publishMessage(routingKey, message) {
    if (!this.channel) throw new Error('RabbitMQ channel not established');
    
    const payload = Buffer.from(JSON.stringify({
      version: '1.0',
      timestamp: new Date().toISOString(),
      data: message
    }));

    const success = this.channel.publish(this.exchange, routingKey, payload, { persistent: true });
    if (success) {
      console.log(`[x] Published to ${routingKey}`);
    } else {
      console.warn(`[!] Publish buffer full. Message to ${routingKey} failed.`);
    }
  }

  async consume(queueName, routingKey, onMessage) {
    if (!this.channel) throw new Error('RabbitMQ channel not established');

    // Assert Queue with DLX arguments
    await this.channel.assertQueue(queueName, {
      durable: true,
      arguments: {
        'x-dead-letter-exchange': this.dlxExchange,
        'x-dead-letter-routing-key': 'dead_letters.routing.key'
      }
    });

    // Bind queue to topic exchange
    await this.channel.bindQueue(queueName, this.exchange, routingKey);

    // Number of unacknowledged messages the channel can process at once
    this.channel.prefetch(10); 

    await this.channel.consume(queueName, async (msg) => {
      if (!msg) return;
      try {
        const content = JSON.parse(msg.content.toString());
        await onMessage(content, msg.fields.routingKey);
        this.channel.ack(msg); // Processing succeeded
      } catch (error) {
        console.error(`[!] Error processing message on ${queueName}:`, error);
        // Nack the message. Requeue=false sends it to DLX.
        this.channel.nack(msg, false, false); 
      }
    }, { noAck: false });
    
    console.log(`[*] Waiting for messages in ${queueName}. To exit press CTRL+C`);
  }
}

// Singleton Instance
export const rabbitMQ = new RabbitMQManager();
```

---

## 5. Docker Orchestration (`docker-compose.yml`)

This orchestrates the entire localized development environment including RabbitMQ instance, databases, and microservices.

```yaml
version: '3.8'

services:
  rabbitmq:
    image: rabbitmq:3-management-alpine
    container_name: mqc_rabbitmq
    ports:
      - "5672:5672" # AMQP Protocol
      - "15672:15672" # Management UI
    environment:
      RABBITMQ_DEFAULT_USER: admin
      RABBITMQ_DEFAULT_PASS: password
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "-q", "ping"]
      interval: 10s
      timeout: 5s
      retries: 5

  # ----- MySQL Databases ----- #
  mysql-identity:
    image: mysql:8.0
    container_name: db_identity
    environment:
      MYSQL_ROOT_PASSWORD: rootpassword
      MYSQL_DATABASE: identity_db
    ports:
      - "33061:3306"
    volumes:
      - identity_data:/var/lib/mysql

  mysql-article:
    image: mysql:8.0
    container_name: db_article
    environment:
      MYSQL_ROOT_PASSWORD: rootpassword
      MYSQL_DATABASE: article_db
    ports:
      - "33062:3306"
    volumes:
      - article_data:/var/lib/mysql

  mysql-analytics:
    image: mysql:8.0
    container_name: db_analytics
    environment:
      MYSQL_ROOT_PASSWORD: rootpassword
      MYSQL_DATABASE: analytics_db
    ports:
      - "33063:3306"
    volumes:
      - analytics_data:/var/lib/mysql

  # ----- Microservices ----- #
  identity-service:
    build: ./identity-service
    container_name: identity_service
    ports:
      - "3001:3001"
    environment:
      - PORT=3001
      - DB_URL=mysql://root:rootpassword@mysql-identity:3306/identity_db
      - RABBITMQ_URL=amqp://admin:password@rabbitmq:5672
      - JWT_SECRET=super_secret_dev_key
    depends_on:
      rabbitmq:
        condition: service_healthy
      mysql-identity:
        condition: service_started

  article-service:
    build: ./article-service
    container_name: article_service
    ports:
      - "3002:3002"
    environment:
      - PORT=3002
      - DB_URL=mysql://root:rootpassword@mysql-article:3306/article_db
      - RABBITMQ_URL=amqp://admin:password@rabbitmq:5672
      - JWT_SECRET=super_secret_dev_key
    depends_on:
      rabbitmq:
        condition: service_healthy
      mysql-article:
        condition: service_started

  notification-service:
    build: ./notification-service
    container_name: notification_service
    ports:
      - "3003:3003" # Optional if it exposes any health-checks
    environment:
      - PORT=3003
      - RABBITMQ_URL=amqp://admin:password@rabbitmq:5672
      - SMTP_SERVER=fake_smtp_server
    depends_on:
      rabbitmq:
        condition: service_healthy

  analytics-service:
    build: ./analytics-service
    container_name: analytics_service
    ports:
      - "3004:3004"
    environment:
      - PORT=3004
      - DB_URL=mysql://root:rootpassword@mysql-analytics:3306/analytics_db
      - RABBITMQ_URL=amqp://admin:password@rabbitmq:5672
    depends_on:
      rabbitmq:
        condition: service_healthy
      mysql-analytics:
        condition: service_started

volumes:
  identity_data:
  article_data:
  analytics_data:
```

## Summary
By enforcing that the Article Service only publishes `article.published` events and never explicitly connects to the Notification service's API, you have built a decoupled, inherently scalable design. The analytics module can evolve independently downstream by collecting events through its wildcard topic connection (`#`), without causing any compute drag on your synchronous, client-facing services.

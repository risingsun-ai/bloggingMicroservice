# Event-Driven Article Blogging System

This is a polyglot microservices-based blogging platform built with Node.js, Express, and RabbitMQ. The system demonstrates event-driven architecture, domain events, and inter-service communication.

## 📂 Project Structure

```
bloggingMicroservice/
├── article-service/        # Article management, categories, comments
├── identity-service/       # User authentication and profiles
├── notification-service/   # Email/SMS/Push notifications
├── analytics-service/      # Event tracking and metrics
├── packages/               # Shared libraries
│   ├── auth-middleware/    # JWT authentication and role-based access
│   └── rabbitmq-manager/   # RabbitMQ client and event publisher/consumer
├── docker-compose.yml      # Multi-container Docker setup
└── README.md
```

## 🚀 Quick Start

### Prerequisites

- Docker
- Docker Compose

### 1. Start the Application

```bash
docker-compose up --build
```

This will start:
- RabbitMQ (port 5672)
- MySQL (port 3306)
- All four microservices on their respective ports:
  - Article Service: 3000
  - Identity Service: 3001
  - Notification Service: 3003
  - Analytics Service: 3004

### 2. Create Admin User

Run the following command to create an admin user:

```bash
docker exec -it bloggingmicroservice-identity-service-1 node src/scripts/createAdmin.js
```

Default credentials:
- Email: [EMAIL_ADDRESS]`
- Password: `admin123`

### 3. Test the API

#### Create a Category

```bash
curl -X POST http://localhost:3000/api/categories \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <admin_token>" \
  -d '{"name": "Technology"}'
```

#### Create an Article

```bash
curl -X POST http://localhost:3000/api/articles \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <author_token>" \
  -d '{
    "title": "Getting Started with Microservices",
    "content": "Microservices are great...",
    "categoryId": "<category_id>"
  }'
```

#### Publish an Article

```bash
curl -X PATCH http://localhost:3000/api/articles/<article_id>/publish \
  -H "Authorization: Bearer <author_token>"
```

## 🛠️ Services Overview

### Article Service (port 3000)

**Features:**
- Article CRUD operations
- Category management
- Comment system
- Image upload (local storage)
- Event publishing (article.created, article.published, comment.added)

**Endpoints:**
- `POST /api/articles` - Create article
- `GET /api/articles` - List articles
- `GET /api/articles/:id` - Get article by ID
- `PATCH /api/articles/:id/publish` - Publish article
- `POST /api/articles/:id/comments` - Add comment
- `GET /api/categories` - List categories
- `POST /api/categories` - Create category (Admin)

### Identity Service (port 3001)

**Features:**
- User registration (Admin, Author, Reader)
- Login with JWT
- Profile management
- Role-based access control

**Endpoints:**
- `POST /api/auth/register` - Register user
- `POST /api/auth/login` - Login user
- `GET /api/users/me` - Get current user
- `GET /api/users/:id` - Get user by ID
- `PUT /api/users/:id` - Update user
- `GET /api/profiles/me` - Get user profile
- `PUT /api/profiles/me` - Update user profile

### Notification Service (port 3003)

**Features:**
- Consumes domain events from RabbitMQ
- Logs events to console
- Sends mock notifications (email/SMS/push)

**Events Consumed:**
- `article.published` - Notify followers
- `comment.added` - Notify article author
- `user.created` - Welcome notification

### Analytics Service (port 3004)

**Features:**
- Consumes all domain events
- Persists events to analytics database
- Provides API for event retrieval

**Endpoints:**
- `GET /api/events` - List all events
- `GET /api/events/:type` - Filter by event type

## 📦 Shared Packages

### @blog/auth-middleware

```javascript
import { authenticate, authorizeRoles } from '@blog/auth-middleware';

// Usage in Express
router.get('/protected', authenticate, (req, res) => {
  // req.user contains decoded JWT payload
  res.json({ message: 'Protected data', user: req.user });
});

router.get('/admin', authenticate, authorizeRoles('Admin'), (req, res) => {
  res.json({ message: 'Admin only' });
});
```

### @blog/rabbitmq-manager

```javascript
import { RabbitMQManager } from '@blog/rabbitmq-manager';

const manager = new RabbitMQManager({
  url: 'amqp://guest:guest@localhost:5672',
  exchange: 'blog_exchange',
  queue: 'article_queue',
  routingKey: 'article.created',
});

// Publish event
await manager.publishEvent({
  type: 'article.created',
  data: { id: '123', title: 'New Article' },
});

// Consume events
manager.consumeEvents(async (message, routingKey) => {
  console.log(`Received ${routingKey}:`, message);
});
```

## ⚙️ Environment Variables

Create a `.env` file in the root directory:

```env
# MySQL
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=rootpassword

# RabbitMQ
RABBITMQ_URL=amqp://guest:guest@localhost:5672
```

## 🧪 Testing

Run tests for each service:

```bash
# Article Service
docker exec -it bloggingmicroservice-article-service-1 npm test

# Identity Service
docker exec -it bloggingmicroservice-identity-service-1 npm test
```

## 📚 Documentation

### API Documentation

Each service exposes Swagger documentation:
- Article Service: http://localhost:3000/api/docs
- Identity Service: http://localhost:3001/api/docs
- Notification Service: http://localhost:3003/api/docs
- Analytics Service: http://localhost:3004/api/docs

### Event Flow

```
Article Service → RabbitMQ → Notification Service
                                  ↓
                              Analytics Service
```

## 🛠️ Development

To run services locally (without Docker):

```bash
# Install dependencies
npm install

# Start services
cd article-service && npm run dev
cd identity-service && npm run dev
cd notification-service && npm run dev
cd analytics-service && npm run dev
```

## 🤝 Contributing

1. Create a feature branch
2. Make changes in the appropriate service
3. Test your changes
4. Submit a pull request

## 📝 License

MIT

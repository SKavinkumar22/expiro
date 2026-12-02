# Expiro — Product Expiry Tracking & Waste Prevention API

![Node.js](https://img.shields.io/badge/Node.js-Runtime-339933)
![Express.js](https://img.shields.io/badge/Express.js-REST_API-000000)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748)
![JavaScript](https://img.shields.io/badge/JavaScript-ES_Modules-F7DF1E)
![Swagger](https://img.shields.io/badge/Swagger-OpenAPI-85EA2D)
![Postman](https://img.shields.io/badge/Postman-API_Testing-FF6C37)
![Vitest](https://img.shields.io/badge/Vitest-Automated_Testing-6E9F18)

## 1. Project Overview

Expiro is a secure RESTful backend application designed to help businesses track product expiry dates, manage batch-level inventory, identify expiring stock, and reduce avoidable inventory waste.

The application combines inventory management, expiry analytics, stock adjustment controls, and First-Expire-First-Out (FEFO) recommendations within a modular backend architecture.

Expiro provides 32 documented API operations with JWT authentication, role-based access control, user-level data isolation, automated testing, and interactive API documentation.

## 2. Problem Statement

Businesses that manage perishable or expiry-sensitive products frequently encounter challenges such as:

- Products expiring before they are sold or consumed.
- Lack of visibility into upcoming expiry dates.
- Manual inventory tracking errors.
- Financial losses caused by expired stock.
- Inefficient batch selection during stock distribution.
- Inaccurate stock quantities.
- Difficulty monitoring inventory across multiple product categories.

Expiro addresses these problems by providing a centralized API for inventory tracking and expiry-based decision support.

## 3. Target Use Cases

- Grocery stores and supermarkets
- Food distribution businesses
- Retail inventory management
- Pharmaceutical inventory tracking
- Warehouse management
- Small and medium-sized businesses
- FMCG distributors

Industry-specific regulatory compliance and specialized workflows are outside the current implementation scope.

## 4. Key Features

### Authentication and Authorization

- User registration and login
- Secure password hashing using bcrypt
- JWT-based authentication
- Role-based access control
- USER and ADMIN roles
- Protected API endpoints
- User-level resource ownership and isolation

### Category Management

- Create, retrieve, update and delete categories
- Search and pagination
- User-specific category uniqueness
- Prevention of category deletion when products exist

### Product Management

- Product CRUD operations
- SKU-based identification
- Category association
- Search and category filtering
- Product-level inventory summaries
- Prevention of product deletion when batches exist

### Batch and Inventory Management

- Batch-level inventory tracking
- Manufacturing and expiry date management
- Unique batch numbers per product
- Atomic stock increases and decreases
- Prevention of negative stock quantities
- Integer overflow protection
- Prevention of deleting batches containing stock
- Database-level integrity constraints

### Expiry Analytics

- Expired inventory reports
- Near-expiry inventory reports
- Custom expiry date ranges
- Inventory dashboard
- Product-level analytics
- Category-level analytics
- Expiry-based stock summaries
- At-risk inventory percentages

### FEFO Recommendations

First-Expire-First-Out recommendations prioritize eligible inventory batches based on their expiry dates.

- Earliest expiry date prioritization
- Exclusion of expired and zero-stock batches
- Required quantity recommendations
- Available stock calculations
- Shortage quantity identification
- Read-only allocation recommendations

FEFO recommendations do not automatically reserve or deduct inventory.

### Expiry Alerts

- High, medium and low severity classifications
- Expired stock identification
- Upcoming expiry identification
- Affected inventory quantity summaries
- Product and category filtering

Alerts are currently available through API responses. Email, SMS and scheduled notification delivery are future enhancements.

## 5. Technology Stack

| Technology | Purpose |
|---|---|
| JavaScript | Primary programming language |
| Node.js | Server-side JavaScript runtime |
| Express.js | REST API framework |
| PostgreSQL | Relational database |
| Prisma ORM | Database access and migrations |
| Prisma PostgreSQL Adapter | PostgreSQL driver integration |
| JSON Web Token | Stateless authentication |
| bcryptjs | Password hashing |
| Zod | Request and environment validation |
| Helmet | HTTP security headers |
| CORS | Cross-origin access control |
| express-rate-limit | Request rate limiting |
| dotenv | Environment configuration |
| Vitest | Automated testing |
| Supertest | HTTP integration testing |
| V8 Coverage | Code coverage reporting |
| Swagger UI | Interactive API documentation |
| OpenAPI 3.0.3 | API specification |
| Postman | API testing and collections |
| Nodemon | Development server monitoring |
| npm | Dependency and script management |

## 6. System Architecture

Expiro follows a modular layered backend architecture.

```text
Client / Postman / Swagger UI
              |
              v
        Express REST API
              |
              v
 Security and Request Middleware
              |
              v
          API Routes
              |
              v
          Controllers
              |
              v
     Business Logic / Services
              |
              v
          Prisma ORM
              |
              v
      PostgreSQL Database
```

### Architecture Responsibilities

- **Routes:** Define API endpoints and HTTP methods.
- **Controllers:** Handle requests and responses.
- **Services:** Implement expiry analytics and business logic.
- **Validators:** Validate request bodies, parameters and query strings.
- **Middleware:** Handle authentication, authorization, security and logging.
- **Utilities:** Provide reusable JWT and expiry calculation functions.
- **Database:** Store persistent application data and enforce integrity constraints.

## 7. Project Structure

```text
Expiro/
├── docs/
│   ├── openapi.js
│   └── postman/
│       ├── Expiro.postman_collection.json
│       └── Expiro-Local.postman_environment.json
├── prisma/
│   ├── migrations/
│   └── schema.prisma
├── scripts/
│   └── generate-postman.js
├── src/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── utils/
│   ├── validators/
│   ├── app.js
│   └── server.js
├── tests/
│   ├── helpers/
│   ├── integration/
│   ├── setup/
│   └── unit/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── prisma.config.ts
├── vitest.config.js
└── README.md
```

Local environment files, installed dependencies and generated coverage reports are not intended for source control.

## 8. Database Design

Expiro uses PostgreSQL with four primary entities.

| Entity | Responsibility |
|---|---|
| User | Account information and authorization role |
| Category | User-owned product classification |
| Product | Product information and SKU |
| Batch | Quantity, batch number and expiry information |

### Entity Relationships

- One User can own multiple Categories.
- One User can own multiple Products.
- One Category can contain multiple Products.
- One Product can contain multiple Batches.

### Database Integrity

- Unique user email addresses.
- Unique category names per user.
- Unique product SKUs per user.
- Unique batch numbers per product.
- Foreign key relationship enforcement.
- Cross-user category association prevention.
- Nonnegative inventory quantity constraints.
- Expiry date must follow manufacturing date when provided.

## 9. Expiry Classification Rules

All expiry calculations use UTC calendar dates.

| Status | Days Remaining |
|---|---|
| EXPIRED | Less than 0 |
| EXPIRING_TODAY | 0 |
| CRITICAL | 1–7 |
| NEAR_EXPIRY | 8–30 |
| SAFE | 31 or more |

The SAFE classification indicates that the expiry date falls outside the warning window. It does not certify product quality or safety for consumption.

Zero-stock batches are excluded from actionable expiry alerts by default.

## 10. API Endpoints

Expiro provides 32 documented API operations across eight documentation modules.

### System

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | API welcome |
| GET | `/api/health` | Application health check |

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register user |
| POST | `/api/auth/login` | Login and obtain JWT |
| GET | `/api/auth/me` | Get authenticated profile |
| GET | `/api/auth/admin` | Verify administrator access |

### Categories

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/categories` | Create category |
| GET | `/api/categories` | List categories |
| GET | `/api/categories/:id` | Get category |
| PATCH | `/api/categories/:id` | Update category |
| DELETE | `/api/categories/:id` | Delete empty category |

### Products

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/products` | Create product |
| GET | `/api/products` | List products |
| GET | `/api/products/:id` | Get product |
| PATCH | `/api/products/:id` | Update product |
| DELETE | `/api/products/:id` | Delete product without batches |
| GET | `/api/products/:id/inventory` | Product inventory totals |

### Batches

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/batches` | Create batch |
| GET | `/api/batches` | List batches |
| GET | `/api/batches/:id` | Get batch |
| PATCH | `/api/batches/:id` | Update batch metadata |
| DELETE | `/api/batches/:id` | Delete zero-stock batch |
| PATCH | `/api/batches/:id/stock` | Adjust stock |

### Expiry Analytics

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/expiry/expired` | Expired inventory |
| GET | `/api/expiry/near-expiry` | Near-expiry inventory |
| GET | `/api/expiry/date-range` | Expiry date range |
| GET | `/api/expiry/dashboard` | Inventory dashboard |
| GET | `/api/expiry/products` | Product analytics |
| GET | `/api/expiry/categories` | Category analytics |
| GET | `/api/expiry/stock-summary` | Stock summary |

### FEFO

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/expiry/fefo` | FEFO recommendations |

### Alerts

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/expiry/alerts` | Expiry alerts |

## 11. Installation and Local Setup

### Prerequisites

- Node.js compatible with the installed dependencies
- npm
- PostgreSQL
- Git
- VS Code or another code editor
- Postman (optional)

A supported Node.js LTS release is recommended.

### Install Dependencies

Open a terminal inside the Expiro project directory.

```bash
npm ci
```

Windows PowerShell users can use `npm.cmd` if PowerShell execution policies block npm scripts.

### Configure Environment Variables

Create a local `.env` file using `.env.example`.

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Linux or macOS:

```bash
cp .env.example .env
```

Create a PostgreSQL database named `expiro_db` and update the database connection string with your local credentials.

Generate a secure random JWT secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Store the generated value in `JWT_SECRET` inside `.env`.

Never commit or share actual environment credentials.

### Generate Prisma Client

```bash
npx prisma generate
```

### Apply Database Migrations

```bash
npx prisma migrate deploy
```

### Start Development Server

```bash
npm run dev
```

### Start Application

```bash
npm start
```

Default local API URL:

```text
http://localhost:5000
```

## 12. Environment Configuration

| Variable | Purpose |
|---|---|
| NODE_ENV | Application environment |
| PORT | HTTP server port |
| DATABASE_URL | PostgreSQL connection string |
| JWT_SECRET | JWT signing secret |
| JWT_EXPIRES_IN | Token validity duration |
| JWT_ISSUER | Expected token issuer |
| JWT_AUDIENCE | Expected token audience |
| CORS_ORIGINS | Allowed browser origins |
| REQUEST_BODY_LIMIT | Maximum JSON request size |
| RATE_LIMIT_WINDOW_MS | Global rate limit window |
| RATE_LIMIT_MAX | Global request limit |
| AUTH_RATE_LIMIT_WINDOW_MS | Authentication rate limit window |
| AUTH_RATE_LIMIT_MAX | Authentication request limit |
| TRUST_PROXY_HOPS | Trusted reverse proxy configuration |

See `.env.example` for configuration placeholders and development defaults.

## 13. Authentication Workflow

```text
## Architecture Documentation

- [System Architecture](docs/architecture.md)
- [Database ER Diagram](docs/database-erd.md)
- [OpenAPI Specification](docs/openapi.js)


## Automated Testing and Coverage Results

| Metric | Result |
|---|---:|
| Automated tests | 258/258 passed |
| Test files | 10/10 passed |
| Test success rate | 100% |
| Statement coverage | 89.97% |
| Branch coverage | 80.57% |
| Function coverage | 96% |
| Line coverage | 89.91% |

All four established code coverage targets were achieved.


## 14. API Usage Examples

- POST /api/auth/register
- POST /api/auth/login
- POST /api/categories
- POST /api/products
- POST /api/batches
- PATCH /api/batches/:id/stock
- GET /api/expiry/dashboard
- GET /api/expiry/fefo

Protected endpoints require JWT Bearer authentication.

## 15. HTTP Response Codes

| Code | Description |
|---|---|
| 200 | Success |
| 201 | Resource created |
| 400 | Validation failed |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Resource not found |
| 409 | Conflict |
| 413 | Payload too large |
| 414 | URL too long |
| 415 | Unsupported media type |
| 429 | Rate limit exceeded |
| 500 | Internal server error |

## 16. Security Features

- JWT authentication and role-based authorization
- bcrypt password hashing
- User-level data isolation
- Zod request validation
- Helmet security headers
- CORS restrictions
- API rate limiting
- Sanitized error responses
- Request ID tracking
- Database integrity constraints
- Atomic stock adjustments

## 17. Swagger API Documentation

Local URL: http://localhost:5000/api-docs/

Interactive documentation covering 32 API operations.

## 18. Postman Collection

Import the following files:

- docs/postman/Expiro.postman_collection.json
- docs/postman/Expiro-Local.postman_environment.json

Configure your local credentials before executing requests.

## 19. Automated Testing

Testing frameworks: Vitest and Supertest.

Commands:

- npm test
- npm run test:unit
- npm run test:integration
- npm run test:coverage

Tests require a dedicated expiro_test_db database.
Never execute automated tests against production.

## 20. Verification Results

| Metric | Result |
|---|---|
| Automated tests | 258/258 passed |
| Test files | 10/10 passed |
| Test success rate | 100% |
| Statement coverage | 89.97% |
| Branch coverage | 80.57% |
| Function coverage | 96% |
| Line coverage | 89.91% |
| Postman verification | 16/16 passed |

## 21. Inventory Business Rules

- Stock quantity cannot be negative.
- Stock adjustments must use positive integer quantities.
- Concurrent stock deductions are atomic.
- Expiry dates must follow manufacturing dates when provided.
- Products containing batches cannot be deleted.
- Batches containing stock cannot be deleted.
- FEFO recommendations are read-only.
- Expiry calculations use UTC dates.

## 22. Current Limitations

- Backend-only application
- No frontend dashboard
- No email or SMS notifications
- No stock transaction ledger
- No refresh token or token revocation system
- In-memory rate limiting
- No organization-level multi-tenancy
- No independent penetration testing

## 23. Future Enhancements

- React frontend dashboard
- Barcode and QR code integration
- Multi-warehouse inventory
- Supplier management
- Automated expiry notifications
- Redis-backed rate limiting
- Inventory reports and exports
- Production monitoring and observability


## 24. Project Status

The Expiro backend has been implemented, tested and deployed.

| Component | Status |
|---|---|
| Backend development | Completed |
| PostgreSQL database design | Completed |
| Authentication and authorization | Completed |
| Inventory management | Completed |
| Expiry analytics and FEFO | Completed |
| Security and validation | Completed |
| Automated testing | 258/258 passed |
| GitHub Actions CI | Passed |
| Swagger documentation | Completed |
| Postman collection | Completed |
| Docker containerization | Completed |
| Neon cloud database | Configured |
| Render deployment | Live |
| Live API verification batch | 20/20 passed |
| Stock and cleanup verification | 15/15 passed |

### Live Deployment

- Live API: https://expiro.onrender.com
- Health Check: https://expiro.onrender.com/api/health
- GitHub: https://github.com/SKavinkumar22/expiro
- CI Pipeline: https://github.com/SKavinkumar22/expiro/actions

### Deployment Architecture

GitHub → GitHub Actions → Render → Neon PostgreSQL

### Hosting

- Application hosting: Render
- Database hosting: Neon PostgreSQL
- Container runtime: Docker
- Continuous integration: GitHub Actions

The application is a backend-only REST API.
The free hosting instance may experience cold starts after inactivity.

Future database schema changes require a migration deployment strategy.

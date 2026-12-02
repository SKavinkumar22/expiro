# Expiro System Architecture

```mermaid
flowchart TD
    A[Client / Postman / Swagger] --> B[Express REST API]
    B --> C[Request ID and Logging]
    C --> D[Helmet and CORS]
    D --> E[Rate Limiting]
    E --> F[Request Validation]
    F --> G[API Routes]
    G --> H[JWT Authentication and RBAC]
    G --> I[Public Controllers]
    H --> J[Protected Controllers]
    I --> K[Prisma ORM]
    J --> K
    J --> L[Expiry Analytics Service]
    L --> M[Expiry and FEFO Utilities]
    L --> K
    K --> N[PostgreSQL Database]
```

## Architecture Layers

- Presentation: REST API and Swagger UI
- Security: Authentication, authorization and middleware
- Application: Routes and controllers
- Business logic: Inventory and expiry services
- Data access: Prisma ORM
- Persistence: PostgreSQL
- Quality assurance: Vitest and Supertest

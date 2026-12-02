# Expiro Database Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ CATEGORY : owns
    USER ||--o{ PRODUCT : owns
    CATEGORY ||--o{ PRODUCT : contains
    PRODUCT ||--o{ BATCH : contains

    USER {
        string id PK
        string name
        string email UK
        string password
        string role
        datetime createdAt
        datetime updatedAt
    }

    CATEGORY {
        string id PK
        string name
        string description
        string userId FK
        datetime createdAt
        datetime updatedAt
    }

    PRODUCT {
        string id PK
        string name
        string sku
        string description
        string categoryId FK
        string userId FK
        datetime createdAt
        datetime updatedAt
    }

    BATCH {
        string id PK
        string batchNumber
        int quantity
        datetime manufactureDate
        datetime expiryDate
        string productId FK
        datetime createdAt
        datetime updatedAt
    }
```

## Database Constraints

- Unique user email
- Unique category name per user
- Unique SKU per user
- Unique batch number per product
- Nonnegative stock quantity
- Expiry date after manufacturing date
- Foreign key integrity
- User-specific category ownership
- Expiry date indexing

# Meridian Cargo — Backend

A standalone, modular backend for the Meridian Cargo logistics platform.

- **Node.js + Express + TypeScript**
- **MongoDB + Mongoose**
- **GraphQL via Apollo Server**
- **JWT auth with secure HttpOnly cookies**
- **bcrypt password hashing**
- **Role-based authorization (ADMIN / CUSTOMER)**
- **Rate limiting, CORS, input validation, NoSQL-injection sanitization**

## Architecture

```
server/
├── src/
│   ├── config/        # env loading + MongoDB connection
│   ├── models/        # Mongoose schemas (User, Package, Message, Payment, Setting)
│   ├── graphql/       # typeDefs, resolvers, context, authorization guards
│   ├── middleware/    # auth, error handling, rate limiting
│   ├── services/      # business logic (auth, user, package, message, payment, setting)
│   ├── utils/         # token, password, tracking number, validators
│   ├── scripts/       # seedAdmin.ts
│   └── index.ts       # Express + Apollo entrypoint
├── .env / .env.example
├── package.json
└── tsconfig.json
```

Layers: `GraphQL resolver → service → Mongoose model`. Authorization is enforced in resolvers via reusable guards (`requireAuth`, `requireAdmin`, `requireCustomer`) and again inside services (ownership checks), so a client cannot read or mutate another customer's data by changing an ID.

## Installation

```bash
cd server
npm install
```

## MongoDB connection

Set `MONGODB_URI` in `server/.env` to a running MongoDB instance, e.g.:

```env
MONGODB_URI=mongodb://localhost:27017/meridian-cargo
```

The server validates required environment variables at startup and exits if any are missing.

## Environment configuration

Copy `.env.example` to `.env` and fill in real values:

```env
NODE_ENV=development
PORT=4000
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=1d
FRONTEND_URL=http://localhost:5173
ADMIN_EMAIL=admin@meridiancargo.com
ADMIN_PASSWORD=
COOKIE_SECRET=
```

- `JWT_SECRET` and `COOKIE_SECRET` must be strong, non-default secrets in production.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` are used **only** by the seed script.
- `FRONTEND_URL` is used for CORS.

`.env` is git-ignored.

## Running the server

| Script | Purpose |
| --- | --- |
| `npm run dev` | Start the dev server with hot reload (ts-node-dev) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled production build |
| `npm run typecheck` | Type-check without emitting |
| `npm run seed:admin` | Provision / update the administrator |

GraphQL endpoint: `http://localhost:4000/graphql`
Health check: `http://localhost:4000/health`

Apollo Sandbox / introspection is enabled in development only.

## Seeding the administrator

1. Set `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` in `.env`.
2. Run:

```bash
npm run seed:admin
```

The script hashes the password with bcrypt and creates (or upgrades) an `ADMIN` user. Admins are **never** created through the public registration flow — every registration receives the `CUSTOMER` role.

## Authentication

- `register` — creates a CUSTOMER account. Duplicate emails are rejected. Passwords are validated and hashed.
- `login` — verifies credentials, returns a JWT, and sets a secure HttpOnly `token` cookie.
- `logout` — clears the cookie.
- `me` — returns the current authenticated user.
- `updateProfile` — updates the authenticated user's profile fields.
- `changePassword` — verifies the current password and sets a new one.

Tokens can be supplied either as `Authorization: Bearer <token>` or via the HttpOnly cookie. Password hashes are never returned by any operation.

## Authorization

| Capability | ADMIN | CUSTOMER |
| --- | --- | --- |
| Manage all packages | ✅ | ❌ |
| Create shipment bookings | ✅ | ✅ (own) |
| Update own package fields | ✅ | ✅ (limited; no pricing/method/weight) |
| Update shipment status / delete | ✅ | ❌ |
| Track package by tracking number | ✅ | ✅ |
| Manage customers | ✅ | ❌ |
| View payment records | ✅ (all) | ✅ (own) |
| Send / receive messages | ✅ (inbox + replies) | ✅ (own conversations only) |
| Manage company settings | ✅ | ❌ |
| Dashboard statistics | ✅ (full) | ✅ (own) |

Customers can only message administrators. Conversation ownership is enforced — a customer cannot read another customer's conversation.

## Packages

- `packages(page, limit, status, method, search)` — paginated list, scoped by role.
- `package(id)` — by ID, ownership-checked.
- `trackPackage(trackingNumber)` — public tracking lookup.
- `createPackage(input)` — server-generated unique tracking number; initial `Pending` event appended.
- `updatePackage(id, input)` — customers may edit contact/description fields only; admins may also edit method/weight/dimensions/pricing.
- `updatePackageStatus(id, input)` — ADMIN only; appends a tracking event `{ date, location, description, status }`.
- `cancelPackage(id)` — owner or admin; appends a `Cancelled` event.
- `deletePackage(id)` — ADMIN only.

Tracking numbers look like `MRC<9 chars>` (e.g. `MRCABCDEFGHJK`).

Shipment statuses: `Pending`, `Confirmed`, `Processing`, `In Transit`, `Arrived`, `Delivered`, `Cancelled`. In GraphQL the value with a space is `In_Transit`.

## Customers (admin only)

- `customers(page, limit, search)` — paginated, searchable list.
- `customer(id)` — single customer.
- `searchCustomers(term)` — quick search.
- `customerShipmentHistory(customerId)` — packages for a customer.
- `customerStats(customerId)` — total / active / completed counts.
- `setCustomerActive(customerId, isActive)` — activate or deactivate an account (admin accounts cannot be deactivated).

## Messaging

- `sendMessage(input)` — create a message; customers can only message admins; conversation IDs are deterministic and ownership-checked.
- `conversations` — list the caller's conversations with last message + unread count.
- `conversationMessages(conversationId)` — messages in a conversation (ownership-checked for customers).
- `markConversationRead(conversationId)` — mark all messages in a conversation as read.
- `adminInbox` — ADMIN only; all conversations that include messages sent to the admin.

## Payments

Payment **records** are managed here; actual payment processing is intentionally not implemented. A modular `paymentService` exposes an `initiatePaystackPayment` placeholder that throws until a real Paystack integration is wired up. **No card numbers or CVVs are ever stored.**

- `createPayment(input)` — creates a `PENDING` record with a server-generated reference (`PAY-<16 hex>`).
- `payment(id)` — single record, ownership-checked.
- `customerPayments(customerId, page, limit)` — customer-scoped list.
- `payments(page, limit, status)` — ADMIN only; all records.
- `updatePayment(id, input)` — ADMIN only; updates status / payment method; sets `paidAt` when status becomes `PAID`.

Payment statuses: `PENDING`, `PAID`, `FAILED`, `REFUNDED`.

## Company settings (admin only for mutations)

- `settings` — returns the single settings document (seeded with defaults on first read).
- `updateSettings(input)` — ADMIN only; updates company contact details and currency.

## Dashboard statistics

Computed live from MongoDB.

Admin (`adminDashboard`):
- `totalPackages`, `totalCustomers`, `inTransitPackages`, `deliveredPackages`, `pendingPackages`
- `totalPayments`, `paidPayments`, `outstandingPayments`

Customer (`customerDashboard`):
- `totalPackages`, `activePackages`, `deliveredPackages`, `pendingPackages`, `totalPayments`

## Security

- bcrypt password hashing (12 rounds); password hashes are never selected into responses.
- JWT signed with `JWT_SECRET`; verified on every request in the GraphQL context.
- Secure HttpOnly cookies (`secure` + `sameSite=none` in production, `lax` in development).
- CORS locked to `FRONTEND_URL`.
- Rate limiting on the `/graphql` route (and a stricter limiter reserved for auth routes).
- Input validation (email, password length, required fields) in services.
- Object sanitization strips keys starting with `$` or containing `.` to reduce NoSQL-injection surface.
- No hardcoded secrets; required env vars validated at startup.
- Authorization enforced in resolvers **and** services — defense in depth.

## Available GraphQL operations

### Queries
`me`, `customers`, `customer`, `searchCustomers`, `customerShipmentHistory`, `customerStats`, `packages`, `package`, `trackPackage`, `conversations`, `conversationMessages`, `adminInbox`, `payments`, `customerPayments`, `payment`, `settings`, `adminDashboard`, `customerDashboard`.

### Mutations
`register`, `login`, `logout`, `updateProfile`, `changePassword`, `setCustomerActive`, `createPackage`, `updatePackage`, `updatePackageStatus`, `cancelPackage`, `deletePackage`, `sendMessage`, `markConversationRead`, `createPayment`, `updatePayment`, `updateSettings`.

## Notes

- This is a **backend-only** deliverable. Frontend integration is handled separately.
- Paystack integration is scaffolded but not enabled; do not treat payments as processed.

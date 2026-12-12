# Goodfolk backend

## Overview

The backend provides the MongoDB catalog, authenticated demo store, streamed
chatbot, chat-session history, and semantic product recommendations.

## Setup

Install dependencies and make sure MongoDB is running:

```sh
npm install
cp .env.example .env
npm run seed
npm start
```

The default database is `mongodb://127.0.0.1:27017/dummy_ecommerce`. The seed
creates 100 embedded products across 6 categories plus the demo account, cart,
wishlist, addresses, orders, and refund records.

Configure `backend/.env`:

```env
MONGO_URI=mongodb://127.0.0.1:27017/dummy_ecommerce
PORT=3000
CLIENT_URL=http://localhost:5173
AUTH_TOKEN_SECRET=replace-with-a-long-random-secret
GROQ_API_KEY=your-groq-api-key
GOOGLE_API_KEY=your-google-api-key
QDRANT_URL=http://localhost:6333
QDRANT_API_KEY=
QDRANT_COLLECTION=products
```

Node.js 20 or newer is required for the Google embedding SDK.
Qdrant must be running with a `products` collection configured for 1,536
Cosine-distance dimensions; the application creates this collection if it does
not exist. Run `npm run seed` to populate or refresh catalog vectors in Qdrant.

Demo account:

- Username: `admin`
- Password: `admin@123`

## Chatbot

`POST /api/chat` streams an assistant response with Server-Sent Events. The
chatbot can:

- Search live MongoDB products and return current prices and stock.
- Read the active user's cart, wishlist, order history, profile, addresses,
  and demo refund records.
- Use account tools only when the caller supplies a valid bearer token.
- Create or update store data for an authenticated admin.
- Explain checkout and refund status without performing real transactions.

Chat history is stored in the `chatsessions` collection. Guest conversations
are not persisted. Signed-in users can start or resume their own chat sessions:

- `POST /api/chat/sessions`
- `GET /api/chat/sessions`
- `GET /api/chat/sessions/:sessionId`
- `DELETE /api/chat/sessions/:sessionId`

Starting a new chat creates a clean session for the active account. Resuming a
session restores its messages. Session operations are scoped to the bearer-token
owner, so one user's session data cannot be accessed by another user.

## Embeddings and recommendations

Product vectors generated from their name, description, category, and tags are
stored in Qdrant. MongoDB stores catalog and order data; recommendation ranking
and purchase-history vectors are handled by Qdrant. Recommendation endpoints
return up to three products by default.

Three recommendation modes are available:

- `GET /api/recommendations/history?k=6`: averages Qdrant vectors from the
  active user's recent orders, excludes already-ordered products, and retrieves
  recommendations from Qdrant.
- `POST /api/recommendations/search`: converts free text into a query vector and
  retrieves ranked products from Qdrant.
- `POST /api/recommendations/product`: retrieves Qdrant vectors similar to the
  selected product's name, description, category, and tags.

The history route requires authentication. Recommendations follow the active
session: after login or checkout, the frontend invalidates cached history
recommendations and fetches them again with the current user's token.

## API routes

| Resource | Routes |
| --- | --- |
| Health | `GET /api/health` |
| Products | `GET /api/products`, `POST /api/products` |
| Categories | `GET /api/categories` |
| Orders | `GET /api/orders`, `GET /api/orders/refunds` |
| Payments | `POST /api/payments/checkout` |
| User | `POST /api/user/login`, `POST /api/user/logout`, `GET/PATCH /api/user/profile` |
| Cart | `GET/PUT /api/user/cart` |
| Wishlist | `GET /api/user/wishlist`, `PUT/DELETE /api/user/wishlist/:productId` |
| Addresses | `GET/POST /api/user/addresses`, `DELETE /api/user/addresses/:addressId` |
| Chat | `POST /api/chat`, `/api/chat/sessions*` |
| Recommendations | `/api/recommendations/history`, `/search`, `/product` |

Legacy `/api/auth`, `/api/profile`, `/api/cart`, `/api/wishlist`, `/api/addresses`,
`/api/orders`, `/api/refunds`, `/api/checkout`, and `/api/recommand` routes remain
available for compatibility, while new clients should use the resource routes
above.

Authenticated endpoints require `Authorization: Bearer <token>`.
`AUTH_TOKEN_SECRET` should be changed outside local development. Payments and
refund requests are simulated demo operations.

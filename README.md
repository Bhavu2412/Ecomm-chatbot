# Goodfolk

Goodfolk is a small demo e-commerce storefront with a React frontend and an
Express/MongoDB backend. Browse a sample catalog, manage a demo cart and
wishlist, save delivery addresses, and explore simulated checkout, order, and
refund flows. A Groq-powered chat assistant can answer product questions and,
when signed in, help with the current user's account.

> This project is for local demonstration. Payments and refunds are simulated;
> no real financial transactions are made.

## Features

- Product catalog with categories, search, product details, and tags
- Admin-only product creation
- Demo account with cart, wishlist, addresses, orders, and refund requests
- Bearer-token login and logout
- Demo checkout and order history
- Chat assistant with product/account tools and saved conversations
- New chat clears the previous saved chat; resuming continues the selected chat
- Semantic search, product-related recommendations, and order-history recommendations
- Session-aware home recommendations based on the signed-in user's recent orders

## Requirements

- Node.js and npm
- MongoDB running locally, or a MongoDB connection string
- A Groq API key to use the chatbot
- A Google API key to generate embeddings and recommendations

## Setup

### 1. Configure the backend

```sh
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and set `GROQ_API_KEY` to a valid key. Set a private
`AUTH_TOKEN_SECRET` for local sessions, and update `MONGO_URI` if MongoDB is not
using the default local database:

```env
MONGO_URI=mongodb://127.0.0.1:27017/dummy_ecommerce
PORT=3000
CLIENT_URL=http://localhost:5173
AUTH_TOKEN_SECRET=replace-with-a-long-random-secret
GROQ_API_KEY=your-groq-api-key
GOOGLE_API_KEY=your-google-api-key
```

Keep `.env` private and never commit API keys or other secrets.

### 2. Configure the frontend

```sh
cd frontend
npm install
```

The Vite development server proxies `/api` requests to `http://localhost:3000`.
To use a different backend URL, set `VITE_API_URL` in the frontend environment.

### 3. Seed demo data

With MongoDB running:

```sh
cd backend
npm run seed
```

The seed command creates sample categories and products, and populates the
demo admin account with a cart, wishlist, address, orders, and pending refund
requests.

### 4. Start the app

Run these in separate terminals from the project root:

```sh
npm run start:backend
npm run start:frontend
```

Or start them directly from their directories:

```sh
cd backend && npm start
cd frontend && npm run dev
```

Open the frontend URL printed by Vite (by default `http://localhost:5173`).

## Demo account

- **Username:** `admin`
- **Password:** `admin@123`

This is a demo credential. Do not use it or the default development secrets in
a deployed or public environment.

## Useful commands

From the project root:

```sh
npm run start:backend
npm run start:frontend
```

From `frontend/`:

```sh
npm run build
npm run lint
```

From `backend/`:

```sh
npm start
npm run dev
npm run seed
```

## API and implementation notes

The backend API is served under `/api`. It includes authentication, catalog,
profile, cart, wishlist, addresses, orders, refunds, admin product creation,
checkout, and chat endpoints. For the endpoint list and additional backend
details, see [backend/README.md](./backend/README.md).

Chat history is stored in the MongoDB `chatsessions` collection and scoped to
the signed-in user. Guest conversations are not persisted. Starting a new
signed-in chat replaces that user's previous saved chat; selecting an existing
chat continues it.

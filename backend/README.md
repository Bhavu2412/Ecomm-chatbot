# Dummy e-commerce backend

## Setup

Install dependencies and make sure MongoDB is running. The default database is
`mongodb://127.0.0.1:27017/dummy_ecommerce`; set `MONGO_URI` to use another
MongoDB instance.

Seed six sample categories, 26 products, the admin profile, a three-item cart,
a five-product wishlist, ten demo orders, and five pending demo refund requests:

```sh
npm run seed
```

By default, the seeded account is:

- Username: `admin`
- Password: `admin@123`
- Name: `Admin`
- Email: `patelbhavya2412@gmail.com`

Set `ADMIN_EMAIL` or `ADMIN_PASSWORD` before seeding to override those defaults.
Passwords are stored as bcrypt hashes.
Sessions use signed bearer tokens. Set `AUTH_TOKEN_SECRET` to a private random
value outside local demo use; the built-in secret is for local development only.
The seed is repeatable and refreshes the demo admin's sample cart, wishlist,
address, orders, and refund records.

Copy `.env.example` to `.env` and set a new `GROQ_API_KEY` there to enable chat.
Never commit `.env` or reuse a key that has been exposed. The chatbot can search
products, read live product details, and—when signed in—read/update the current
user's cart and wishlist, review that user's demo orders, and create products
for an admin. When explicitly requested, it can also look up that user's own
profile details or saved addresses, and can read their demo refund records. It
cannot issue real charges or refunds; order and refund records are explicitly
simulated. Product and account data are obtained from the database, and account
tool access is scoped to the authenticated user.
Chat requests use the same signed bearer token as the rest of the account API.
The backend validates the token on each request and supplies only that user's
cart, wishlist, recent demo orders, and refund requests as private assistant
context; it does not send a global product catalog to the model. Public product questions use
targeted product search tools, while personal account questions require sign-in.
Signing out invalidates that token and the frontend clears the conversation so
it cannot be carried into another account session.
Signed-in chat history is stored separately in the `chatsessions` collection.
Opening the assistant asks whether to resume one of the user's saved sessions
or start a new one. Starting a new session deletes that user's previous chat
sessions; resuming a session keeps its conversation. Session list, create, and
read endpoints are under `/api/chat/sessions` and are scoped to the
bearer-token owner. Guest chats are not persisted.

Start the API with `npm start`. Available endpoints:

- `GET /api/health`
- `POST /api/auth/login` with `{ "username": "admin", "password": "admin@123" }`
- `POST /api/auth/logout`
- `GET /api/categories`
- `GET /api/products`
- `POST /api/admin/products` (admin only; accepts optional `tags` array)
- `GET/PATCH /api/profile`
- `GET/PUT /api/cart`
- `GET /api/wishlist`, `PUT/DELETE /api/wishlist/:productId`
- `GET/POST /api/addresses`, `DELETE /api/addresses/:addressId`
- `GET /api/orders`
- `GET /api/refunds` (authenticated user's demo refund records)
- `GET/POST /api/chat/sessions` and `GET /api/chat/sessions/:sessionId` (signed-in user's chat sessions)
- `POST /api/checkout` with a saved `addressId` (simulated payment only)

Authenticated endpoints require `Authorization: Bearer <token>` from login.
Only the seeded admin account is available in this demo. Logout invalidates the
current account's active tokens. The floating storefront assistant uses
`POST /api/chat`, streams responses, and reads current product prices and stock from MongoDB. Configure `GROQ_API_KEY` in
`backend/.env` to enable it; without the key, the endpoint responds with a setup
error.

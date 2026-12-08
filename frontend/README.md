# Goodfolk storefront

Start MongoDB, seed the backend, and run it by following
[`../backend/README.md`](../backend/README.md). Then start the frontend:

```sh
npm run dev
```

Vite proxies `/api` requests to `http://localhost:3000`. To use another backend
URL, set `VITE_API_URL` in the frontend environment.

The storefront has separate Home, Shop, Profile, Bag, and Wishlist views. Sign
in with the demo admin account to save cart items and favourites, manage profile
details and delivery addresses, view orders, and add products at the admin-only
`#/admin/products/new` route. Each product has a detail page at
`#/products/<product-slug>` with its description and tags. Admins can add
comma-separated tags when creating a product. Demo checkout creates a sample
order and adjusts stock; it does not connect to a payment provider or make real
charges. The floating chat helper uses the backend chat API.

const express = require('express');
const storeController = require('../controller/store.controller');
const { requireAdmin, requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

router.post('/auth/login', storeController.login);
router.get('/categories', storeController.listCategories);
router.get('/products', storeController.listProducts);
router.post('/admin/products', requireAuth, requireAdmin, storeController.createProduct);
router.get('/profile', requireAuth, storeController.getProfile);
router.patch('/profile', requireAuth, storeController.updateProfile);
router.post('/auth/logout', requireAuth, storeController.logout);
router.get('/cart', requireAuth, storeController.getCart);
router.put('/cart', requireAuth, storeController.setCartItem);
router.get('/wishlist', requireAuth, storeController.getWishlist);
router.put('/wishlist/:productId', requireAuth, storeController.addToWishlist);
router.delete('/wishlist/:productId', requireAuth, storeController.removeFromWishlist);
router.get('/addresses', requireAuth, storeController.getAddresses);
router.post('/addresses', requireAuth, storeController.addAddress);
router.delete('/addresses/:addressId', requireAuth, storeController.deleteAddress);
router.get('/orders', requireAuth, storeController.listOrders);
router.get('/refunds', requireAuth, storeController.listRefunds);
router.post('/checkout', requireAuth, storeController.checkout);

module.exports = router;

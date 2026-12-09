const express = require('express');
const storeController = require('../controller/store.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

router.post('/login', storeController.login);
router.post('/logout', requireAuth, storeController.logout);
router.get('/profile', requireAuth, storeController.getProfile);
router.patch('/profile', requireAuth, storeController.updateProfile);
router.get('/cart', requireAuth, storeController.getCart);
router.put('/cart', requireAuth, storeController.setCartItem);
router.get('/wishlist', requireAuth, storeController.getWishlist);
router.put('/wishlist/:productId', requireAuth, storeController.addToWishlist);
router.delete('/wishlist/:productId', requireAuth, storeController.removeFromWishlist);
router.get('/addresses', requireAuth, storeController.getAddresses);
router.post('/addresses', requireAuth, storeController.addAddress);
router.delete('/addresses/:addressId', requireAuth, storeController.deleteAddress);

module.exports = router;

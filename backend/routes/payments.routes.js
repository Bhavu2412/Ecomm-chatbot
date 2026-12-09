const express = require('express');
const storeController = require('../controller/store.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

router.post('/checkout', requireAuth, storeController.checkout);

module.exports = router;

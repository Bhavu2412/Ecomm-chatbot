const express = require('express');
const storeController = require('../controller/store.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', requireAuth, storeController.listOrders);
router.get('/refunds', requireAuth, storeController.listRefunds);

module.exports = router;

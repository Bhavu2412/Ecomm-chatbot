const express = require('express');
const storeController = require('../controller/store.controller');
const { requireAdmin, requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/', storeController.listProducts);
router.post('/', requireAuth, requireAdmin, storeController.createProduct);

module.exports = router;

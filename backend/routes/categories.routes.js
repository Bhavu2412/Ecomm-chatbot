const express = require('express');
const storeController = require('../controller/store.controller');

const router = express.Router();

router.get('/', storeController.listCategories);

module.exports = router;

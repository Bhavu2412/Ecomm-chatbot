const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const recomandController = require('../controller/recomendaion.controller');
const router = express.Router();

router.post('/', recomandController.recommandProducts);
router.post('/search', recomandController.searchProducts);
router.post('/product', recomandController.recommandSimilarProducts);
router.get('/history', requireAuth, recomandController.recommandFromHistory);

module.exports = router;
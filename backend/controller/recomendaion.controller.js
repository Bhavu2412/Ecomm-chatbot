const mongoose = require('mongoose');
const Product = require('../models/product.model.js');
const Order = require('../models/order.model.js');
const { createQueryEmbedding } = require('../services/embedding.service');
const { getProductVectors, searchProductVectors } = require('../services/qdrant.service');

function averageEmbeddings(embeddings) {
    const valid = embeddings.filter((embedding) => Array.isArray(embedding) && embedding.length);
    if (!valid.length) return null;

    const dimension = valid[0].length;
    if (valid.some((embedding) => embedding.length !== dimension)) return null;

    return valid[0].map((_, index) =>
        valid.reduce((sum, embedding) => sum + embedding[index], 0) / valid.length
    );
}

async function getProductsByVector(vector, { k, excludeIds = [] }) {
    const ids = await searchProductVectors(vector, k, excludeIds);
    if (!ids.length) return [];

    const products = await Product.find({ _id: { $in: ids } })
        .populate('category', 'name slug');
    const productsById = new Map(products.map((product) => [product._id.toString(), product]));
    return ids.map((id) => productsById.get(id)).filter(Boolean);
}

async function recommandProducts(req, res, next) {
    try {
        const input = typeof req.body.input === 'string' ? req.body.input.trim() : '';
        if (!input) return res.status(400).json({ status: false, error: 'Search input is required' });

        const k = Math.min(3, Math.max(1, Number(req.body.k) || 3));
        const embedding = await createQueryEmbedding(input);
        const data = await getProductsByVector(embedding, { k });
        return res.json({ status: true, data });
    } catch (error) {
        next(error);
    }
}

async function searchProducts(req, res, next) {
    return recommandProducts(req, res, next);
}

async function recommandSimilarProducts(req, res, next) {
    try {
        const { productId } = req.body;
        if (!mongoose.Types.ObjectId.isValid(productId)) {
            return res.status(400).json({ status: false, error: 'Valid product ID is required' });
        }

        const product = await Product.findById(productId).populate('category', 'name slug');
        if (!product) return res.status(404).json({ status: false, error: 'Product not found' });

        const k = Math.min(3, Math.max(1, Number(req.body.k) || 3));
        const text = [
            product.name,
            product.description,
            product.category?.name,
            ...(product.tags || []),
        ].filter(Boolean).join(' - ');

        const [storedVector] = await getProductVectors([productId]);
        const embedding = storedVector || await createQueryEmbedding(text);
        const data = await getProductsByVector(embedding, { k, excludeIds: [productId] });
        return res.json({ status: true, data });
    } catch (error) {
        next(error);
    }
}

async function recommandFromHistory(req, res, next) {
    try {
        const orders = await Order.find({ user: req.user._id })
            .sort({ createdAt: -1 })
            .limit(10)
            .select('items.product');
        const orderedIds = new Set(orders.flatMap((order) =>
            order.items.map((item) => item.product?.toString()).filter(Boolean)
        ));
        const orderedVectors = await getProductVectors([...orderedIds]);
        const embedding = averageEmbeddings(orderedVectors);
        if (!embedding) return res.json({ status: true, data: [], empty: true });

        const k = Math.min(3, Math.max(1, Number(req.query.k) || 3));
        const freshData = await getProductsByVector(embedding, { k, excludeIds: [...orderedIds] });

        return res.json({ status: true, data: freshData });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    recommandProducts,
    searchProducts,
    recommandSimilarProducts,
    recommandFromHistory,
};

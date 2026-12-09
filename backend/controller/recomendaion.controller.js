const mongoose = require('mongoose');
const Product = require('../models/product.model.js');
const Order = require('../models/order.model.js');
const { createQueryEmbedding } = require('../services/embedding.service');

function cosineSimilarity(left, right) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length || !left.length) return 0;

    let dot = 0;
    let leftMagnitude = 0;
    let rightMagnitude = 0;
    for (let index = 0; index < left.length; index += 1) {
        dot += left[index] * right[index];
        leftMagnitude += left[index] * left[index];
        rightMagnitude += right[index] * right[index];
    }

    const denominator = Math.sqrt(leftMagnitude) * Math.sqrt(rightMagnitude);
    return denominator === 0 ? 0 : dot / denominator;
}

async function getTopSimilarProducts(embedding, { k = 5, excludeId = null } = {}) {
    const filter = {};
    if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) {
        filter._id = { $ne: excludeId };
    }

    const candidates = await Product.find(filter, 'name slug description tags price stock imageUrl category embedding')
        .populate('category', 'name slug');

    return candidates
        .map((product) => ({
            product,
            similarity: cosineSimilarity(embedding, product.embedding),
        }))
        .filter(({ similarity }) => Number.isFinite(similarity))
        .sort((left, right) => right.similarity - left.similarity)
        .slice(0, k)
        .map(({ product }) => {
            const publicProduct = product.toObject();
            delete publicProduct.embedding;
            return publicProduct;
        });
}

function averageEmbeddings(embeddings) {
    const valid = embeddings.filter((embedding) => Array.isArray(embedding) && embedding.length);
    if (!valid.length) return null;

    const dimension = valid[0].length;
    if (valid.some((embedding) => embedding.length !== dimension)) return null;

    return valid[0].map((_, index) =>
        valid.reduce((sum, embedding) => sum + embedding[index], 0) / valid.length
    );
}

async function recommandProducts(req, res, next) {
    try {
        const input = typeof req.body.input === 'string' ? req.body.input.trim() : '';
        if (!input) return res.status(400).json({ status: false, error: 'Search input is required' });

        const k = Math.min(20, Math.max(1, Number(req.body.k) || 5));
        const embedding = await createQueryEmbedding(input);
        const data = await getTopSimilarProducts(embedding, { k });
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

        const k = Math.min(12, Math.max(1, Number(req.body.k) || 5));
        const text = [
            product.name,
            product.description,
            product.category?.name,
            ...(product.tags || []),
        ].filter(Boolean).join(' - ');

        const embedding = await createQueryEmbedding(text);
        const data = await getTopSimilarProducts(embedding, { k, excludeId: productId });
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
            .populate({ path: 'items.product', select: 'name embedding', populate: { path: 'category', select: 'name' } });

        const orderedEmbeddings = orders.flatMap((order) =>
            order.items
                .filter((item) => item.product?.embedding?.length)
                .map((item) => item.product.embedding)
        );

        const embedding = averageEmbeddings(orderedEmbeddings);
        if (!embedding) return res.json({ status: true, data: [], empty: true });

        const k = Math.min(12, Math.max(1, Number(req.query.k) || 6));
        const orderedIds = new Set(orders.flatMap((order) =>
            order.items.map((item) => item.product?._id?.toString()).filter(Boolean)
        ));
        const data = await getTopSimilarProducts(embedding, { k: k + orderedIds.size });
        const freshData = data.filter((product) => !orderedIds.has(product._id.toString())).slice(0, k);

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



// const mongoose = require("mongoose");


// async function createEmbedding(text) {
//     const response = await ai.models.embedContent({
//         model: "gemini-embedding-2",
//         contents: text,
//         config: {
//             taskType: "RETRIEVAL_DOCUMENT"
//         }
//     });

//     return response.embeddings[0].values;
// }

// async function generateProductEmbeddings() {
//     const products = await Product.find(
//         {},
//         "productName description tags category"
//     );

//     const operations = [];

//     for (const product of products) {
//         const text = [
//             product.productName,
//             product.description,
//             product.tags?.join(", "),
//             product.category
//         ].filter(Boolean).join(" - ");

//         const embedding = await createEmbedding(text);

//         operations.push({
//             updateOne: {
//                 filter: { _id: product._id },
//                 update: {
//                     $set: { embedding }
//                 }
//             }
//         });
//     }

//     if (operations.length) {
//         await Product.bulkWrite(operations);
//     }

//     console.log(`Generated embeddings for ${operations.length} products`);
// }

// async function main() {
//     try {

//         await generateProductEmbeddings();

//     } catch (error) {
//         console.error(error);
//     } finally {
//         await mongoose.disconnect();
//     }
// }

// main();

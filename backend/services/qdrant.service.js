const crypto = require('crypto');
const { connectQdrant } = require('../config/database');

const collectionName = process.env.QDRANT_COLLECTION || 'products';
const policyCollectionName = process.env.QDRANT_POLICY_COLLECTION || 'policy';

function toPointId(productId) {
	const hex = String(productId).replace(/-/g, '').padEnd(32, '0');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function ensureCollection(name, vectorSize) {
	const client = await connectQdrant();
	try {
		await client.getCollection(name);
	} catch (error) {
		if (error.status !== 404 && error.response?.status !== 404) throw error;
		try {
			await client.createCollection(name, {
				vectors: { size: vectorSize, distance: 'Cosine' },
			});
		} catch (createError) {
			try {
				await client.getCollection(name);
			} catch {
				throw createError;
			}
		}
	}
	return client;
}

async function recreateCollection(name, vectorSize) {
	const client = await connectQdrant();
	try {
		await client.deleteCollection(name);
	} catch (error) {
		if (error.status !== 404 && error.response?.status !== 404) throw error;
	}
	await client.createCollection(name, {
		vectors: { size: vectorSize, distance: 'Cosine' },
	});
	return client;
}

async function upsertCollectionPoints(name, points, vectorSize) {
	if (!Array.isArray(points) || points.length === 0) return;
	const client = await ensureCollection(name, vectorSize);
	await client.upsert(name, { wait: true, points });
}

async function searchCollectionVectors(name, vector, limit = 5, filter) {
	const client = await ensureCollection(name, vector.length);
	const result = await client.query(name, {
		query: vector,
		limit,
		filter,
		with_payload: true,
	});
	return result.points || [];
}

function stablePointId(...parts) {
	const hash = crypto.createHash('sha256')
		.update(parts.map((part) => String(part)).join(':'))
		.digest('hex');
	return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`;
}

async function upsertProductVector(product, vector, categoryName = '') {
	const client = await ensureCollection(collectionName, vector.length);
	await client.upsert(collectionName, {
		wait: true,
		points: [{
			id: toPointId(product._id),
			vector,
			payload: {
				productId: product._id.toString(),
				name: product.name,
				slug: product.slug,
				description: product.description,
				tags: product.tags,
				category: categoryName,
			},
		}],
	});
}

async function searchProductVectors(vector, limit, excludedProductIds = []) {
	const client = await ensureCollection(collectionName, vector.length);
	const filter = excludedProductIds.length
		? { must_not: [{ key: 'productId', match: { any: excludedProductIds } }] }
		: undefined;
	const result = await client.query(collectionName, {
		query: vector,
		limit,
		filter,
		with_payload: ['productId'],
	});
	return (result.points || [])
		.map((point) => point.payload?.productId)
		.filter((productId) => typeof productId === 'string');
}

async function getProductVectors(productIds) {
	if (!productIds.length) return [];
	const client = await connectQdrant();
	try {
		await client.getCollection(collectionName);
	} catch (error) {
		if (error.status === 404 || error.response?.status === 404) return [];
		throw error;
	}
	const points = await client.retrieve(collectionName, {
		ids: productIds.map(toPointId),
		with_payload: false,
		with_vector: true,
	});
	return points
		.map((point) => point.vector)
		.filter((vector) => Array.isArray(vector) && vector.length);
}

async function upsertPolicyChunks(chunks, vectors, source) {
	if (chunks.length !== vectors.length) {
		throw new Error('Policy chunks and embeddings must have the same length');
	}
	if (!vectors.length) return;
	const points = chunks.map((chunk, index) => ({
		id: stablePointId(source, chunk.index),
		vector: vectors[index],
		payload: {
			text: chunk.content,
			source,
			chunkIndex: chunk.index,
			totalChunks: chunk.metadata.totalChunks,
			chunkSize: chunk.metadata.chunkSize,
			overlap: chunk.metadata.overlap,
		},
	}));
	await upsertCollectionPoints(policyCollectionName, points, vectors[0].length);
}

async function searchPolicyVectors(vector, limit = 5) {
	return searchCollectionVectors(policyCollectionName, vector, limit);
}

module.exports = {
	ensureCollection,
	recreateCollection,
	upsertCollectionPoints,
	searchCollectionVectors,
	stablePointId,
	getProductVectors,
	searchProductVectors,
	upsertProductVector,
	upsertPolicyChunks,
	searchPolicyVectors,
	policyCollectionName,
};
const { connectQdrant } = require('../config/database');

const collectionName = process.env.QDRANT_COLLECTION || 'products';

function toPointId(productId) {
	const hex = String(productId).replace(/-/g, '').padEnd(32, '0');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function getCollectionClient(vectorSize) {
	const client = await connectQdrant();
	try {
		await client.getCollection(collectionName);
	} catch (error) {
		if (error.status !== 404 && error.response?.status !== 404) throw error;
		try {
			await client.createCollection(collectionName, {
				vectors: { size: vectorSize, distance: 'Cosine' },
			});
		} catch (createError) {
			try {
				await client.getCollection(collectionName);
			} catch {
				throw createError;
			}
		}
	}
	return client;
}

async function upsertProductVector(product, vector, categoryName = '') {
	const client = await getCollectionClient(vector.length);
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
	const client = await getCollectionClient(vector.length);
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

module.exports = { getProductVectors, searchProductVectors, upsertProductVector };
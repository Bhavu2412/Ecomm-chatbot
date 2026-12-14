const { GoogleGenAI } = require('@google/genai');

let ai;
const embeddingDimensions = 1536;

function getClient() {
	if (!process.env.GOOGLE_API_KEY) {
		throw new Error('GOOGLE_API_KEY is required to generate embeddings');
	}

	ai ||= new GoogleGenAI({ apiKey: process.env.GOOGLE_API_KEY });
	return ai;
}

async function createEmbedding(text, taskType = 'RETRIEVAL_DOCUMENT') {
	if (typeof text !== 'string' || !text.trim()) {
		throw new Error('Embedding text is required');
	}

	let lastError;
	for (let attempt = 1; attempt <= 4; attempt += 1) {
		try {
			const response = await getClient().models.embedContent({
				model: 'gemini-embedding-2',
				contents: text.trim(),
				config: { taskType, outputDimensionality: embeddingDimensions },
			});

			const values = response.embeddings?.[0]?.values;
			if (!Array.isArray(values) || values.length === 0) {
				throw new Error('Embedding provider returned no values');
			}
			return values;
		} catch (error) {
			lastError = error;
			const status = error.status || error.error?.code;
			if (status !== 429 || attempt === 4) break;
			await new Promise((resolve) => setTimeout(resolve, attempt * 25000));
		}
	}

	throw lastError;
}

function buildProductEmbeddingText(product, categoryName = '') {
	return [
		product.name,
		product.description,
		categoryName,
		...(Array.isArray(product.tags) ? product.tags : []),
	].filter((value) => typeof value === 'string' && value.trim()).join(' - ');
}

async function createEmbeddings(texts) {
	if (!Array.isArray(texts) || texts.length === 0) {
		throw new Error('Embedding texts are required');
	}

	const cleanedTexts = texts.map((text) => typeof text === 'string' ? text.trim() : '');
	if (cleanedTexts.some((text) => !text)) {
		throw new Error('Embedding text is required');
	}

	try {
		const response = await getClient().models.embedContent({
			model: 'gemini-embedding-2',
			contents: cleanedTexts,
			config: { taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: embeddingDimensions },
		});

		if (Array.isArray(response.embeddings) && response.embeddings.length === cleanedTexts.length) {
			return response.embeddings.map((embedding) => {
				if (!Array.isArray(embedding.values) || embedding.values.length === 0) {
					throw new Error('Embedding provider returned no values');
				}
				return embedding.values;
			});
		}
	} catch (error) {
		if (error.status === 429) throw error;
	}

	const embeddings = [];
	for (const text of cleanedTexts) {
		embeddings.push(await createEmbedding(text, 'RETRIEVAL_DOCUMENT'));
	}
	return embeddings;
}

async function createQueryEmbedding(text) {
	return createEmbedding(text, 'RETRIEVAL_QUERY');
}

async function createProductEmbedding(product, categoryName = '') {
	return createEmbedding(buildProductEmbeddingText(product, categoryName), 'RETRIEVAL_DOCUMENT');
}

async function createProductEmbeddings(products, categoryNames = []) {
	const texts = products.map((product, index) =>
		buildProductEmbeddingText(product, categoryNames[index] || '')
	);
	return createEmbeddings(texts);
}

module.exports = { createEmbedding, createEmbeddings, createQueryEmbedding, createProductEmbedding, createProductEmbeddings };

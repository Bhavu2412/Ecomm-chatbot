const mongoose = require('mongoose');
const { QdrantClient } = require('@qdrant/js-client-rest');
async function connectDatabase() {
	const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/dummy_ecommerce';
	await mongoose.connect(uri);
	console.log('Connected to MongoDB');
}

module.exports = { connectDatabase };

const qdrantClient = new QdrantClient({
	url: process.env.QDRANT_URL || 'http://localhost:6333',
	apiKey: process.env.QDRANT_API_KEY,
	checkCompatibility: false,
	});


async function connectQdrant(){
	return qdrantClient;
}

module.exports = { connectDatabase, connectQdrant };
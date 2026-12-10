const Groq = require('groq-sdk');

function getClient() {
	if (!process.env.GROQ_API_KEY) {
		const error = new Error('Chat service is not configured');
		error.status = 503;
		throw error;
	}

	return new Groq({ apiKey: process.env.GROQ_API_KEY });
}

module.exports = { getClient };
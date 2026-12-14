require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const fs = require('fs');
const path = require('path');
const { createEmbeddings } = require('../services/embedding.service');
const { readPdfChunks } = require('../services/document.service');
const { recreateCollection, upsertPolicyChunks, policyCollectionName } = require('../services/qdrant.service');

async function listPdfFiles(targetPath) {
	const absolutePath = path.resolve(targetPath);
	const stat = fs.statSync(absolutePath);
	if (stat.isFile()) return absolutePath.toLowerCase().endsWith('.pdf') ? [absolutePath] : [];

	const files = [];
	for (const entry of fs.readdirSync(absolutePath, { withFileTypes: true })) {
		const entryPath = path.join(absolutePath, entry.name);
		if (entry.isDirectory()) {
			files.push(...await listPdfFiles(entryPath));
		} else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) {
			files.push(entryPath);
		}
	}
	return files;
}

async function indexPolicyDocuments(targetPath, options = {}) {
	const chunkSize = options.chunkSize || 1000;
	const overlap = options.overlap ?? 150;
	const pdfFiles = await listPdfFiles(targetPath);
	if (!pdfFiles.length) throw new Error(`No PDF files found at ${path.resolve(targetPath)}`);

	const documents = [];
	for (const pdfFile of pdfFiles) {
		const chunks = await readPdfChunks(pdfFile, { chunkSize, overlap });
		for (const chunk of chunks) {
			documents.push({ source: path.basename(pdfFile), chunk });
		}
	}
	if (!documents.length) throw new Error('No text chunks were extracted from the policy PDFs');

	const vectors = await createEmbeddings(documents.map(({ chunk }) => chunk.content));
	await recreateCollection(policyCollectionName, vectors[0].length);

	let indexed = 0;
	for (const pdfFile of pdfFiles) {
		const source = path.basename(pdfFile);
		const sourceDocuments = documents.filter((document) => document.source === source);
		await upsertPolicyChunks(
			sourceDocuments.map((document) => document.chunk),
			vectors.slice(indexed, indexed + sourceDocuments.length),
			source
		);
		indexed += sourceDocuments.length;
		console.log(`Indexed ${sourceDocuments.length} chunks from ${source}`);
	}

	return { collection: policyCollectionName, files: pdfFiles.length, chunks: documents.length };
}

async function main() {
	const targetPath = process.argv[2]
		? path.resolve(process.argv[2])
		: path.resolve(__dirname, '../resources');
	const result = await indexPolicyDocuments(targetPath, { chunkSize: 1000, overlap: 150 });
	console.log(`Policy index complete: ${JSON.stringify(result)}`);
}

if (require.main === module) {
	main().catch((error) => {
		console.error(`Unable to index policies: ${error.message}`);
		process.exitCode = 1;
	});
}

module.exports = { indexPolicyDocuments, listPdfFiles };
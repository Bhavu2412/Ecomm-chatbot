const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

async function extractTextFromPdf(pdfPath) {
	const absolutePath = path.resolve(pdfPath);
	if (!fs.existsSync(absolutePath)) {
		throw new Error(`PDF not found: ${absolutePath}`);
	}

	const { stdout } = await execFileAsync('pdftotext', ['-layout', absolutePath, '-'], {
		maxBuffer: 20 * 1024 * 1024,
	});
	return stdout;
}

function normalizeText(text) {
	return String(text || '')
		.replace(/\r/g, '')
		.replace(/[\t ]+/g, ' ')
		.replace(/ *\n */g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

function fixedChunkText(text, chunkSize = 1000, overlap = 150) {
	const normalized = normalizeText(text);
	if (!normalized) return [];
	if (!Number.isInteger(chunkSize) || chunkSize <= 0) {
		throw new Error('chunkSize must be a positive integer');
	}
	if (!Number.isInteger(overlap) || overlap < 0 || overlap >= chunkSize) {
		throw new Error('overlap must be a non-negative integer smaller than chunkSize');
	}

	const chunks = [];
	let start = 0;
	while (start < normalized.length) {
		let end = Math.min(start + chunkSize, normalized.length);
		if (end < normalized.length) {
			const whitespace = normalized.lastIndexOf(' ', end);
			if (whitespace > start + Math.floor(chunkSize * 0.6)) end = whitespace;
		}

		const content = normalized.slice(start, end).trim();
		if (content) chunks.push(content);
		if (end >= normalized.length) break;
		start = Math.max(end - overlap, start + 1);
	}
	return chunks;
}

async function readPdfChunks(pdfPath, options = {}) {
	const chunkSize = options.chunkSize || 1000;
	const overlap = options.overlap ?? 150;
	const text = normalizeText(await extractTextFromPdf(pdfPath));
	const chunks = fixedChunkText(text, chunkSize, overlap);
	return chunks.map((content, index) => ({
		index,
		content,
		metadata: {
			sourcePath: path.basename(path.resolve(pdfPath)),
			chunkSize,
			overlap,
			chunkIndex: index,
			totalChunks: chunks.length,
		},
	}));
}

module.exports = { extractTextFromPdf, normalizeText, fixedChunkText, readPdfChunks };

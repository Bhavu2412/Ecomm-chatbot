const mongoose = require('mongoose');

const productSchema = new mongoose.Schema(
	{
		name: { type: String, required: true, trim: true },
		slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
		description: { type: String, default: '' },
		tags: { type: [{ type: String, trim: true, lowercase: true }], default: [] },
		price: { type: Number, required: true, min: 0 },
		stock: { type: Number, required: true, min: 0, default: 0 },
		category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
		imageUrl: { type: String, default: '' },
		embedding: { type: [Number], default: [] },
	},
	{ timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);

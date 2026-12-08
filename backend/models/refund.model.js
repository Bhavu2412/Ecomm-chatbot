const mongoose = require('mongoose');

const refundSchema = new mongoose.Schema(
	{
		refundNumber: { type: String, required: true, unique: true },
		order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true },
		user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
		amount: { type: Number, required: true, min: 0 },
		reason: { type: String, required: true, trim: true },
		status: {
			type: String,
			enum: ['pending', 'approved', 'rejected', 'processed'],
			default: 'pending',
		},
		demoOnly: { type: Boolean, default: true },
	},
	{ timestamps: true }
);

module.exports = mongoose.model('Refund', refundSchema);

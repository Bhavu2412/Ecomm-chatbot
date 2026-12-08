const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema(
	{
		orderNumber: { type: String, required: true, unique: true },
		user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
		items: [
			{
				product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
				quantity: { type: Number, required: true, min: 1 },
				unitPrice: { type: Number, required: true, min: 0 },
			},
		],
		totalAmount: { type: Number, required: true, min: 0 },
		paymentMethod: { type: String, enum: ['demo'], default: 'demo' },
		paymentStatus: { type: String, enum: ['simulated'], default: 'simulated' },
		status: {
			type: String,
			enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'],
			default: 'pending',
		},
		shippingAddress: { type: String, required: true },
	},
	{ timestamps: true }
);

module.exports = mongoose.model('Order', orderSchema);

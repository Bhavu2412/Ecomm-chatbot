const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
	{
		username: { type: String, required: true, unique: true, trim: true },
		name: { type: String, required: true, trim: true },
		password: { type: String, required: true, select: false },
		email: { type: String, required: true, unique: true, lowercase: true, trim: true },
		role: { type: String, enum: ['admin'], default: 'admin' },
		tokenVersion: { type: Number, default: 0 },
		cart: [
			{
				product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
				quantity: { type: Number, min: 1, required: true },
			},
		],
		wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
		addresses: [
			{
				label: { type: String, required: true, trim: true },
				recipient: { type: String, required: true, trim: true },
				line1: { type: String, required: true, trim: true },
				line2: { type: String, default: '', trim: true },
				city: { type: String, required: true, trim: true },
				state: { type: String, required: true, trim: true },
				postalCode: { type: String, required: true, trim: true },
				country: { type: String, required: true, trim: true },
			},
		],
	},
	{ timestamps: true }
);

userSchema.set('toJSON', {
	transform(_document, returned) {
		delete returned.password;
		return returned;
	},
});

module.exports = mongoose.model('User', userSchema);

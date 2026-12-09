const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema(
	{
		role: { type: String, enum: ['user', 'assistant'], required: true },
		content: { type: String, required: true, trim: true, maxlength: 4000 },
	},
	{ _id: false, timestamps: true }
);

const chatSessionSchema = new mongoose.Schema(
	{
		user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
		title: { type: String, default: 'New conversation', trim: true, maxlength: 100 },
		messages: { type: [chatMessageSchema], default: [] },
		summary: { type: String, default: '', trim: true, maxlength: 2500 },
	},
	{ timestamps: true }
);

chatSessionSchema.index({ user: 1, updatedAt: -1 });

module.exports = mongoose.model('ChatSession', chatSessionSchema);

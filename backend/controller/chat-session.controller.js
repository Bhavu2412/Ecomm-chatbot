const mongoose = require('mongoose');
const ChatSession = require('../models/chat-session.model');

async function listSessions(req, res, next) {
	try {
		const sessions = await ChatSession.aggregate([
			{ $match: { user: req.user._id } },
			{ $sort: { updatedAt: -1 } },
			{ $limit: 20 },
			{
				$project: {
					title: 1,
					updatedAt: 1,
					lastMessage: { $ifNull: [{ $arrayElemAt: ['$messages.content', -1] }, ''] },
				},
			},
		]);
		res.json(sessions);
	} catch (error) {
		next(error);
	}
}

async function createSession(req, res, next) {
	try {
		await ChatSession.deleteMany({ user: req.user._id });
		const session = await ChatSession.create({ user: req.user._id });
		res.status(201).json({
			_id: session._id,
			title: session.title,
			updatedAt: session.updatedAt,
			messages: [],
		});
	} catch (error) {
		next(error);
	}
}

async function getSession(req, res, next) {
	try {
		if (!mongoose.Types.ObjectId.isValid(req.params.sessionId)) {
			return res.status(400).json({ error: 'Invalid chat session ID' });
		}
		const session = await ChatSession.findOne({
			_id: req.params.sessionId,
			user: req.user._id,
		}).select('title messages summary updatedAt');
		if (!session) return res.status(404).json({ error: 'Chat session not found' });
		res.json(session);
	} catch (error) {
		next(error);
	}
}

module.exports = { createSession, getSession, listSessions };

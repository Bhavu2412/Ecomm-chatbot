const Groq = require('groq-sdk');
const mongoose = require('mongoose');
const ChatSession = require('../models/chat-session.model');
const Order = require('../models/order.model');
const Refund = require('../models/refund.model');
const User = require('../models/user.model');
const { definitions: storeTools, executeTool } = require('./chat.tools');
const { calculator } = require('../utils');

const baseSystemMessage = `You are Goodfolk's friendly e-commerce assistant. Answer clearly and concisely in 2-3 sentences.
Format every response as a valid HTML fragment, not Markdown and not a full HTML document. Use semantic tags such as <p>, <strong>, <em>, <ul>, <ol>, and <li> for readable formatting. When structured comparisons or multiple fields are clearer as a table, use <table>, <thead>, <tbody>, <tr>, <th>, and <td>. Do not include scripts, styles, or event-handler attributes.
Use live tools for product, cart, wishlist, order/payment, and refund questions; never invent prices, stock, account details, or order records.
Only make changes when the user explicitly asks for that specific change. Account data tools require sign-in, and product creation requires an admin.
Payments are simulated only; no real charge, refund, or financial transaction is made. Never claim that a real payment or refund was processed.
All supplied account context belongs only to the authenticated user for this request. Do not describe it as store-wide information, compare it with other users, or infer other users' data.
If there is no authenticated user context, do not claim to know the shopper's account data; explain that they need to sign in for personal account questions.
For catalog questions, use the product tools to fetch only the requested matching products; do not make broad claims about the store based on account data.`;

const calculatorTool = {
	type: 'function',
	function: {
		name: 'calculator',
		description: 'Calculate a numeric expression.',
		parameters: {
			type: 'object',
			properties: {
				a: { type: 'number' },
				b: { type: 'number' },
				operator: { type: 'string', enum: ['+', '-', '*', '/', '%', '**'] },
			},
			required: ['a', 'b', 'operator'],
		},
	},
};

const tools = [calculatorTool, ...storeTools];

function getClient() {
	if (!process.env.GROQ_API_KEY) {
		const error = new Error('Chat service is not configured');
		error.status = 503;
		throw error;
	}

	return new Groq({ apiKey: process.env.GROQ_API_KEY });
}

function parseConversation(body) {
	const { message, messages } = body || {};
	if (typeof message !== 'string' || !message.trim() || message.length > 2000) {
		return null;
	}

	if (messages === undefined) return [{ role: 'user', content: message.trim() }];
	if (!Array.isArray(messages) || messages.length > 20) return null;

	const history = [];
	for (const entry of messages) {
		if (!entry || !['user', 'assistant'].includes(entry.role)
			|| typeof entry.content !== 'string' || !entry.content.trim() || entry.content.length > 2000) {
			return null;
		}
		history.push({ role: entry.role, content: entry.content.trim() });
	}

	if (history[history.length - 1]?.role !== 'user'
		|| history[history.length - 1].content !== message.trim()) {
		return null;
	}

	return history;
}

async function handleRound(res, messages) {
	let content = '';
	const calls = [];
	const stream = await getClient().chat.completions.create({
		model: 'openai/gpt-oss-20b',
		messages,
		tools,
		stream: true,
	});

	for await (const chunk of stream) {
		const delta = chunk?.choices?.[0]?.delta;
		if (!delta) continue;

		if (delta.content) {
			content += delta.content;
			res.write(`data: ${JSON.stringify(delta.content)}\n\n`);
		}

		for (const call of delta.tool_calls || []) {
			const index = call.index;
			calls[index] ??= { id: '', type: 'function', function: { name: '', arguments: '' } };
			if (call.id) calls[index].id = call.id;
			if (call.type) calls[index].type = call.type;
			if (call.function?.name) calls[index].function.name += call.function.name;
			if (call.function?.arguments) calls[index].function.arguments += call.function.arguments;
		}
	}

	return { content, toolCalls: calls.filter(Boolean) };
}

async function getPersonalContext(user) {
	if (!user) {
		return 'No authenticated account is associated with this chat request.';
	}

	const [account, orders, refunds] = await Promise.all([
		User.findById(user._id)
			.select('username name role cart wishlist')
			.populate('cart.product', 'name price stock')
			.populate('wishlist', 'name price stock')
			.lean(),
		Order.find({ user: user._id })
			.populate('items.product', 'name')
			.select('orderNumber items totalAmount status paymentMethod paymentStatus createdAt')
			.sort({ createdAt: -1 })
			.limit(5)
			.lean(),
		Refund.find({ user: user._id })
			.populate('order', 'orderNumber')
			.select('refundNumber amount reason status demoOnly createdAt order')
			.sort({ createdAt: -1 })
			.limit(5)
			.lean(),
	]);

	if (!account) {
		const error = new Error('The signed-in account is no longer available.');
		error.status = 401;
		throw error;
	}

	return JSON.stringify({
		account: {
			username: account.username,
			name: account.name,
			role: account.role,
		},
		cart: (account.cart || []).filter((item) => item.product).map((item) => ({
			productId: item.product._id,
			name: item.product.name,
			quantity: item.quantity,
			unitPrice: item.product.price,
			stock: item.product.stock,
		})),
		wishlist: (account.wishlist || []).filter(Boolean).map((product) => ({
			productId: product._id,
			name: product.name,
			price: product.price,
			stock: product.stock,
		})),
		recentOrders: orders.map((order) => ({
			orderNumber: order.orderNumber,
			status: order.status,
			totalAmount: order.totalAmount,
			paymentMethod: order.paymentMethod,
			paymentStatus: order.paymentStatus,
			createdAt: order.createdAt,
			items: order.items.map((item) => ({
				name: item.product?.name || 'Removed product',
				quantity: item.quantity,
			})),
		})),
		recentRefunds: refunds.map((refund) => ({
			refundNumber: refund.refundNumber,
			orderNumber: refund.order?.orderNumber || null,
			amount: refund.amount,
			reason: refund.reason,
			status: refund.status,
			demoOnly: refund.demoOnly,
		})),
		demoPaymentsOnly: true,
	}, null, 2);
}

async function sendMessage(req, res, next) {
	const { message, sessionId } = req.body || {};
	if (typeof message !== 'string' || !message.trim() || message.length > 2000) {
		return res.status(400).json({ error: 'Provide a valid chat message' });
	}

	if (!process.env.GROQ_API_KEY) {
		return res.status(503).json({ error: 'Chat service is not configured. Set GROQ_API_KEY in backend/.env.' });
	}

	try {
		let conversation;
		let chatSession = null;
		if (req.user) {
			if (typeof sessionId !== 'string' || !mongoose.Types.ObjectId.isValid(sessionId)) {
				return res.status(400).json({ error: 'Start or resume a chat session before sending a message' });
			}
			chatSession = await ChatSession.findOne({ _id: sessionId, user: req.user._id });
			if (!chatSession) return res.status(404).json({ error: 'Chat session not found' });
			const history = chatSession.messages.slice(-19).map(({ role, content }) => ({ role, content }));
			conversation = [...history, { role: 'user', content: message.trim() }];
		} else {
			conversation = parseConversation(req.body);
			if (!conversation) {
				return res.status(400).json({ error: 'Provide a message and up to 20 valid chat messages' });
			}
		}

		const personalContext = await getPersonalContext(req.user);
		const system = {
			role: 'system',
			content: `${baseSystemMessage}\n\nAuthenticated user's private context (do not reveal unless relevant to their question):\n${personalContext}`,
		};
		const messages = [system, ...conversation];
		res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
		res.setHeader('Cache-Control', 'no-cache, no-transform');
		res.setHeader('X-Accel-Buffering', 'no');
		res.flushHeaders();

		let toolCalls = [];
		let rounds = 0;
		let assistantText = '';
		do {
			const round = await handleRound(res, messages);
			assistantText += round.content;
			toolCalls = round.toolCalls;
			messages.push({
				role: 'assistant',
				content: round.content || null,
				...(toolCalls.length ? { tool_calls: toolCalls } : {}),
			});

			for (const toolCall of toolCalls) {
				let result;
				try {
					const input = JSON.parse(toolCall.function.arguments);
					result = toolCall.function.name === 'calculator'
						? await calculator(input)
						: await executeTool(toolCall.function.name, input, req.user);
				} catch (error) {
					result = { error: error.message || 'Unable to complete that action.' };
				}
				messages.push({
					role: 'tool',
					name: toolCall.function.name,
					tool_call_id: toolCall.id,
					content: JSON.stringify(result),
				});
			}
			rounds += 1;
		} while (toolCalls.length && rounds < 5);

		if (chatSession) {
			if (chatSession.messages.length === 0) {
				chatSession.title = message.trim().slice(0, 100);
			}
			chatSession.messages.push(
				{ role: 'user', content: message.trim() },
				{ role: 'assistant', content: assistantText.trim().slice(0, 4000) || 'I could not complete that response. Please try again.' }
			);
			chatSession.messages = chatSession.messages.slice(-100);
			await chatSession.save();
		}

		res.end();
	} catch (error) {
		if (res.headersSent) {
			console.error('Chat request failed:', error);
			res.write(`event: error\ndata: ${JSON.stringify({ error: 'Chat service encountered an error. Please try again.' })}\n\n`);
			return res.end();
		}
		next(error);
	}
}

module.exports = { sendMessage };

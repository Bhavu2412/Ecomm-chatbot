const mongoose = require('mongoose');
const Category = require('../models/category.model');
const Order = require('../models/order.model');
const Product = require('../models/product.model');
const { createProductEmbedding } = require('../services/embedding.service');
const { upsertProductVector } = require('../services/qdrant.service');
const Refund = require('../models/refund.model');
const User = require('../models/user.model');
const { getClient } = require('../services/groq.service');
const objectIdIsValid = (value) => typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);
function requireUser(user) {
	if (!user) throw new Error('Sign in to manage your account data.');
	return user;
}

function requireAdmin(user) {
	const signedInUser = requireUser(user);
	if (signedInUser.role !== 'admin') throw new Error('Only an admin can create products.');
	return signedInUser;
}

function cleanSearch(value) {
	if (value === undefined || value === null) return null;
	if (typeof value !== 'string') throw new Error('Product search must be text.');
	if (value.length > 100) throw new Error('Product search must be 100 characters or fewer.');
	if (!value.trim()) return null;
	return new RegExp(value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}

async function listProducts(input = {}) {
	const query = input && typeof input === 'object' ? (input.query ?? undefined) : undefined;
	const category = input && typeof input === 'object' ? (input.category ?? undefined) : undefined;
	const filter = {};
	const search = cleanSearch(query);
	if (search) {
		filter.$or = [{ name: search }, { description: search }, { tags: search }];
	}
	if (category !== undefined && category !== null && typeof category !== 'string') {
		throw new Error('Category search must be text.');
	}
	if (typeof category === 'string' && category.trim()) {
		if (category.length > 60) throw new Error('Category search must be 60 characters or fewer.');
		const escapedCategory = category.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const categoryRecord = await Category.findOne({
			$or: [{ slug: category.trim().toLowerCase() }, { name: new RegExp(`^${escapedCategory}$`, 'i') }],
		});
		if (!categoryRecord) return [];
		filter.category = categoryRecord._id;
	}

	const products = await Product.find(filter)
		.populate('category', 'name slug')
		.select('name slug description tags price stock category imageUrl')
		.sort({ name: 1 })
		.limit(20);

	if (!search && !category) {
		return { navigateTo: '/products', products };
	}
	return products;
}

async function getProduct({ product_id: productId }) {
	if (!objectIdIsValid(productId)) throw new Error('Provide a valid product ID.');
	const product = await Product.findById(productId).populate('category', 'name slug');
	if (!product) return { status: 'not_found' };
	return product;
}

async function manageCart(input, user) {
	const signedInUser = requireUser(user);
	const { action, product_id: productId, quantity } = input;

	if (action === 'read') {
		const account = await User.findById(signedInUser._id).populate('cart.product');
		return account.cart.filter((item) => item.product);
	}

	if (!['add', 'set', 'remove'].includes(action)) {
		throw new Error('Cart action must be read, add, set, or remove.');
	}
	if (!objectIdIsValid(productId)) throw new Error('Provide a valid product ID.');
	if (quantity !== undefined && (!Number.isInteger(quantity) || quantity < 1)) {
		throw new Error('Quantity must be a positive whole number.');
	}
	if (action === 'set' && quantity === undefined) {
		throw new Error('Provide the quantity to set.');
	}

	const account = await User.findById(signedInUser._id);
	const item = account.cart.find((entry) => entry.product.toString() === productId);
	if (action === 'remove') {
		if (!item) return { message: 'That product was not in your cart.' };
		if (quantity === undefined || quantity >= item.quantity) account.cart.pull({ product: productId });
		else item.quantity -= quantity;
	} else {
		const product = await Product.findById(productId);
		if (!product) throw new Error('Product not found.');
		const nextQuantity = action === 'add'
			? (item?.quantity || 0) + (quantity || 1)
			: quantity;
		if (nextQuantity > product.stock) throw new Error(`Only ${product.stock} units are in stock.`);
		if (item) item.quantity = nextQuantity;
		else account.cart.push({ product: product._id, quantity: nextQuantity });
	}

	await account.save();
	const updated = await User.findById(signedInUser._id).populate('cart.product');
	return updated.cart.filter((entry) => entry.product);
}

async function manageWishlist(input, user) {
	const signedInUser = requireUser(user);
	const { action, product_id: productId } = input;

	if (action === 'read') {
		const account = await User.findById(signedInUser._id).populate('wishlist');
		return account.wishlist;
	}
	if (!['add', 'remove'].includes(action)) {
		throw new Error('Wishlist action must be read, add, or remove.');
	}
	if (!objectIdIsValid(productId)) throw new Error('Provide a valid product ID.');
	const product = await Product.findById(productId);
	if (!product && action === 'add') throw new Error('Product not found.');

	const update = action === 'add'
		? { $addToSet: { wishlist: product._id } }
		: { $pull: { wishlist: productId } };
	await User.updateOne({ _id: signedInUser._id }, update);
	const account = await User.findById(signedInUser._id).populate('wishlist');
	return account.wishlist;
}

async function listTransactions({ order_number: orderNumber } = {}, user) {
	const signedInUser = requireUser(user);
	if (orderNumber !== undefined && orderNumber !== null && typeof orderNumber !== 'string') {
		throw new Error('Order number must be text.');
	}
	const filter = { user: signedInUser._id };
	if (typeof orderNumber === 'string' && orderNumber.trim()) {
		filter.orderNumber = orderNumber.trim();
	}
	const orders = await Order.find(filter)
		.populate('items.product', 'name')
		.select('orderNumber items totalAmount status paymentMethod paymentStatus createdAt')
		.sort({ createdAt: -1 })
		.limit(20);

	const transactions = orders.map((order) => ({
		transactionId: order.orderNumber,
		status: order.status,
		paymentMethod: order.paymentMethod,
		paymentStatus: order.paymentStatus,
		amount: order.totalAmount,
		createdAt: order.createdAt,
		items: order.items.map((item) => ({
			name: item.product?.name || 'Removed product',
			quantity: item.quantity,
		})),
	}));

	return {
		note: 'These are demo order records. Payment is simulated; no real financial transaction occurred.',
		count: transactions.length,
		totalAmount: transactions.reduce((total, order) => total + order.amount, 0),
		...(!orderNumber ? { navigateTo: '/profile' } : {}),
		transactions,
	};
}

async function getAccountDetails({ section }, user) {
	const signedInUser = requireUser(user);
	if (!['profile', 'addresses'].includes(section)) {
		throw new Error('Account details section must be profile or addresses.');
	}

	const account = await User.findById(signedInUser._id)
		.select('username name email role addresses')
		.lean();
	if (!account) throw new Error('The signed-in account is no longer available.');
	if (section === 'profile') {
		return {
			name: account.name,
			username: account.username,
			email: account.email,
			role: account.role,
		};
	}

	return account.addresses || [];
}

async function listRefunds({ refund_number: refundNumber } = {}, user) {
	const signedInUser = requireUser(user);
	if (refundNumber !== undefined && refundNumber !== null && typeof refundNumber !== 'string') {
		throw new Error('Refund number must be text.');
	}
	const filter = { user: signedInUser._id };
	if (typeof refundNumber === 'string' && refundNumber.trim()) {
		filter.refundNumber = refundNumber.trim();
	}
	const refunds = await Refund.find(filter)
		.populate('order', 'orderNumber status')
		.select('refundNumber amount reason status demoOnly createdAt order')
		.sort({ createdAt: -1 })
		.limit(20);
	const refundRecords = refunds.map((refund) => ({
		refundNumber: refund.refundNumber,
		orderNumber: refund.order?.orderNumber || null,
		amount: refund.amount,
		reason: refund.reason,
		status: refund.status,
		demoOnly: refund.demoOnly,
		createdAt: refund.createdAt,
	}));

	return {
		note: 'These are demo refund records only; no real refund has been issued.',
		count: refundRecords.length,
		totalAmount: refundRecords.reduce((total, refund) => total + refund.amount, 0),
		refunds: refundRecords,
	};
}

function slugify(value) {
	return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function createProduct(input, user) {
	requireAdmin(user);
	const { name, description = '', price, stock, category_id: categoryId, tags = [] } = input;
	if (typeof name !== 'string' || !name.trim() || name.trim().length > 100
		|| typeof description !== 'string' || description.length > 2000
		|| typeof price !== 'number' || !Number.isFinite(price) || price < 0
		|| !Number.isInteger(stock) || stock < 0 || !objectIdIsValid(categoryId)
		|| !Array.isArray(tags) || tags.length > 12
		|| tags.some((tag) => typeof tag !== 'string' || !tag.trim() || tag.trim().length > 30)) {
		throw new Error('Product needs a name, description, valid price, stock, category ID, and up to 12 valid tags.');
	}

	const category = await Category.findById(categoryId);
	if (!category) throw new Error('Choose a valid product category.');
	const baseSlug = slugify(name);
	if (!baseSlug) throw new Error('Product name must contain letters or numbers.');

	let slug = baseSlug;
	let suffix = 2;
	while (await Product.exists({ slug })) slug = `${baseSlug}-${suffix++}`;

	const productFields = {
		name: name.trim(),
		slug,
		description: description.trim(),
		price,
		stock,
		category: category._id,
		tags: [...new Set(tags.map((tag) => tag.trim().toLowerCase()))],
	};
	const embedding = await createProductEmbedding(productFields, category.name);
	const product = await Product.create({
		...productFields,
	});
	await upsertProductVector(product, embedding, category.name);
	return product.populate('category', 'name slug');
}

async function webSearch(query){
	console.log("Performing web search for query:", query);
	const chatCompletion = await getClient().chat.completions.create({
    model: "openai/gpt-oss-120b", // Must be openai/gpt-oss-20b or openai/gpt-oss-120b
    messages: [{ role: "user", content: query }],
    tools: [{ type: "browser_search" }],
  });
  console.log("Web search result:", chatCompletion.choices[0].message.content);
  return chatCompletion.choices[0].message.content;
}
const definitions = [
	{
		type: 'function',
		function: {
			name: 'list_products',
			description: 'Search or list public store products by optional text or category name.',
			parameters: {
				type: 'object',
				properties: {
					query: { type: ['string', 'null'], description: 'Optional words from a product name, description, or tag. Use null when listing all products.' },
					category: { type: ['string', 'null'], description: 'Optional category name or slug. Use null when no category is requested.' },
				},
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'get_product',
			description: 'Get full live details, price, stock, category, and tags for one product ID.',
			parameters: {
				type: 'object',
				properties: { product_id: { type: 'string' } },
				required: ['product_id'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'manage_cart',
			description: 'Read or change the signed-in user cart. Only add/set/remove when the user explicitly asks. Remove deletes the whole item unless quantity is supplied.',
			parameters: {
				type: 'object',
				properties: {
					action: { type: 'string', enum: ['read', 'add', 'set', 'remove'] },
					product_id: { type: 'string', description: 'Required for add, set, and remove.' },
					quantity: { type: 'integer', minimum: 1, description: 'Optional amount for add/remove; required for set.' },
				},
				required: ['action'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'manage_wishlist',
			description: 'Read or change the signed-in user wishlist. Only add/remove when the user explicitly asks.',
			parameters: {
				type: 'object',
				properties: {
					action: { type: 'string', enum: ['read', 'add', 'remove'] },
					product_id: { type: 'string', description: 'Required for add or remove.' },
				},
				required: ['action'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'list_transactions',
			description: 'Read the signed-in user demo order/payment records, optionally filtered by order number. These are not real financial transactions.',
			parameters: {
				type: 'object',
				properties: { order_number: { type: ['string', 'null'], description: 'Optional order number. Use null or omit for all orders.' } },
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'list_refunds',
			description: 'Read the authenticated user’s own demo refund requests and statuses. This does not issue or process refunds.',
			parameters: {
				type: 'object',
				properties: {
					refund_number: { type: ['string', 'null'], description: 'Optional refund number to look up. Use null or omit for all refunds.' },
				},
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'get_account_details',
			description: 'Read the authenticated user’s own profile or saved delivery addresses. Use only when the user explicitly asks about their profile or saved addresses.',
			parameters: {
				type: 'object',
				properties: {
					section: { type: 'string', enum: ['profile', 'addresses'] },
				},
				required: ['section'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'create_product',
			description: 'Create a product in the catalog. Only use when a signed-in admin explicitly asks to create it.',
			parameters: {
				type: 'object',
				properties: {
					name: { type: 'string' },
					description: { type: 'string' },
					price: { type: 'number', minimum: 0 },
					stock: { type: 'integer', minimum: 0 },
					category_id: { type: 'string' },
					tags: { type: 'array', items: { type: 'string' } },
				},
				required: ['name', 'description', 'price', 'stock', 'category_id'],
			},
		},
	},
	{
		type: 'function',
		function: {
			name: 'web_search',
			description: 'Search the web for current external information, such as market prices or product comparisons.',
			parameters: {
				type: 'object',
				properties: {
					query: { type: 'string', description: 'The search query to look up on the web.' },
				},
				required: ['query'],
			},
		},
	},
];

const handlers = {
	list_products: (input) => listProducts(input),
	get_product: (input) => getProduct(input),
	manage_cart: (input, user) => manageCart(input, user),
	manage_wishlist: (input, user) => manageWishlist(input, user),
	list_transactions: (input, user) => listTransactions(input, user),
	list_refunds: (input, user) => listRefunds(input, user),
	get_account_details: (input, user) => getAccountDetails(input, user),
	create_product: (input, user) => createProduct(input, user),
	web_search: ({ query }) => webSearch(query),
}

async function executeTool(name, input, user) {
	const handler = handlers[name];
	if (!handler) throw new Error('Unsupported chat action.');
	return handler(input, user);
}

module.exports = { definitions, executeTool };

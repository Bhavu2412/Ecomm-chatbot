const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Category = require('../models/category.model');
const Order = require('../models/order.model');
const Product = require('../models/product.model');
const Refund = require('../models/refund.model');
const User = require('../models/user.model');
const { issueToken } = require('../middleware/auth.middleware');
const { createProductEmbedding } = require('../services/embedding.service');
const { upsertProductVector } = require('../services/qdrant.service');

function slugify(value) {
	return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function listCategories(_req, res, next) {
	try {
		res.json(await Category.find().sort({ name: 1 }));
	} catch (error) {
		next(error);
	}
}

async function listProducts(_req, res, next) {
	try {
		const products = await Product.find()
			.populate('category', 'name slug')
			.sort({ createdAt: -1 });
		res.json(products);
	} catch (error) {
		next(error);
	}
}

async function createProduct(req, res, next) {
	try {
		const { name, description = '', price, stock, categoryId, imageUrl = '', tags = [] } = req.body;
		if (typeof name !== 'string' || !name.trim()
			|| !Number.isFinite(price) || price < 0
			|| !Number.isInteger(stock) || stock < 0
			|| typeof categoryId !== 'string' || !mongoose.Types.ObjectId.isValid(categoryId)
			|| !Array.isArray(tags) || tags.length > 12
			|| tags.some((tag) => typeof tag !== 'string' || !tag.trim() || tag.trim().length > 30)) {
			return res.status(400).json({ error: 'Name, valid price, stock, category, and up to 12 valid tags are required' });
		}

		const category = await Category.findById(categoryId);
		if (!category) return res.status(400).json({ error: 'Choose a valid category' });

		const baseSlug = slugify(name);
		if (!baseSlug) return res.status(400).json({ error: 'Product name must contain letters or numbers' });
		let slug = baseSlug;
		let suffix = 2;
		while (await Product.exists({ slug })) slug = `${baseSlug}-${suffix++}`;

		const productFields = {
			name: name.trim(),
			slug,
			description: typeof description === 'string' ? description.trim() : '',
			tags: [...new Set(tags.map((tag) => tag.trim().toLowerCase()))],
			price,
			stock,
			category: category._id,
			imageUrl: typeof imageUrl === 'string' ? imageUrl.trim() : '',
		};
		const embedding = await createProductEmbedding(productFields, category.name);
		const product = await Product.create({ ...productFields });
		await upsertProductVector(product, embedding, category.name);
		const createdProduct = await Product.findById(product._id)
			.populate('category', 'name slug');
		res.status(201).json(createdProduct);
	} catch (error) {
		next(error);
	}
}

async function login(req, res, next) {
	try {
		const { username, password } = req.body;
		if (typeof username !== 'string' || typeof password !== 'string') {
			return res.status(400).json({ error: 'Username and password are required' });
		}

		const user = await User.findOne({ username }).select('+password');
		if (!user || !(await bcrypt.compare(password, user.password))) {
			return res.status(401).json({ error: 'Invalid username or password' });
		}

		res.json({ message: 'Login successful', token: issueToken(user), user: user.toJSON() });
	} catch (error) {
		next(error);
	}
}

async function logout(req, res, next) {
	try {
		await User.updateOne({ _id: req.user._id }, { $inc: { tokenVersion: 1 } });
		res.json({ message: 'Signed out' });
	} catch (error) {
		next(error);
	}
}

async function getProfile(req, res) {
	res.json(req.user.toJSON());
}

async function updateProfile(req, res, next) {
	try {
		const { name, email } = req.body;
		if (typeof name !== 'string' || !name.trim()
			|| typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
			return res.status(400).json({ error: 'Enter a name and a valid email address' });
		}

		req.user.name = name.trim();
		req.user.email = email.trim().toLowerCase();
		await req.user.save();
		res.json(req.user.toJSON());
	} catch (error) {
		if (error.code === 11000) return res.status(409).json({ error: 'That email is already in use' });
		next(error);
	}
}

async function getCart(req, res, next) {
	try {
		const user = await User.findById(req.user._id).populate('cart.product');
		res.json(user.cart.filter((item) => item.product));
	} catch (error) {
		next(error);
	}
}

async function setCartItem(req, res, next) {
	try {
		const { productId, quantity } = req.body;
		if (typeof productId !== 'string' || !mongoose.Types.ObjectId.isValid(productId)
			|| !Number.isInteger(quantity) || quantity < 0) {
			return res.status(400).json({ error: 'A product and a non-negative whole quantity are required' });
		}

		const user = await User.findById(req.user._id);
		if (quantity === 0) {
			user.cart = user.cart.filter((item) => item.product.toString() !== productId);
		} else {
			const product = await Product.findById(productId);
			if (!product) return res.status(404).json({ error: 'Product not found' });
			if (quantity > product.stock) return res.status(409).json({ error: 'Quantity exceeds available stock' });
			const item = user.cart.find((entry) => entry.product.toString() === productId);
			if (item) item.quantity = quantity;
			else user.cart.push({ product: productId, quantity });
		}

		await user.save();
		const updated = await User.findById(user._id).populate('cart.product');
		res.json(updated.cart.filter((item) => item.product));
	} catch (error) {
		next(error);
	}
}

async function getWishlist(req, res, next) {
	try {
		const user = await User.findById(req.user._id).populate('wishlist');
		res.json(user.wishlist);
	} catch (error) {
		next(error);
	}
}

async function addToWishlist(req, res, next) {
	try {
		if (!mongoose.Types.ObjectId.isValid(req.params.productId)) {
			return res.status(400).json({ error: 'Invalid product ID' });
		}
		const product = await Product.findById(req.params.productId);
		if (!product) return res.status(404).json({ error: 'Product not found' });
		await User.updateOne({ _id: req.user._id }, { $addToSet: { wishlist: product._id } });
		const user = await User.findById(req.user._id).populate('wishlist');
		res.json(user.wishlist);
	} catch (error) {
		next(error);
	}
}

async function removeFromWishlist(req, res, next) {
	try {
		if (!mongoose.Types.ObjectId.isValid(req.params.productId)) {
			return res.status(400).json({ error: 'Invalid product ID' });
		}
		await User.updateOne({ _id: req.user._id }, { $pull: { wishlist: req.params.productId } });
		const user = await User.findById(req.user._id).populate('wishlist');
		res.json(user.wishlist);
	} catch (error) {
		next(error);
	}
}

async function getAddresses(req, res) {
	res.json(req.user.addresses);
}

async function addAddress(req, res, next) {
	try {
		const fields = ['label', 'recipient', 'line1', 'city', 'state', 'postalCode', 'country'];
		if (fields.some((field) => typeof req.body[field] !== 'string' || !req.body[field].trim())) {
			return res.status(400).json({ error: 'Complete all required address fields' });
		}

		req.user.addresses.push({
			...req.body,
			label: req.body.label.trim(),
			recipient: req.body.recipient.trim(),
			line1: req.body.line1.trim(),
			line2: typeof req.body.line2 === 'string' ? req.body.line2.trim() : '',
			city: req.body.city.trim(),
			state: req.body.state.trim(),
			postalCode: req.body.postalCode.trim(),
			country: req.body.country.trim(),
		});
		await req.user.save();
		res.status(201).json(req.user.addresses);
	} catch (error) {
		next(error);
	}
}

async function deleteAddress(req, res, next) {
	try {
		const address = req.user.addresses.id(req.params.addressId);
		if (!address) return res.status(404).json({ error: 'Address not found' });
		address.deleteOne();
		await req.user.save();
		res.json(req.user.addresses);
	} catch (error) {
		next(error);
	}
}

async function listOrders(req, res, next) {
	try {
		const orders = await Order.find({ user: req.user._id })
			.populate('items.product', 'name price')
			.sort({ createdAt: -1 });
		res.json(orders);
	} catch (error) {
		next(error);
	}
}

async function listRefunds(req, res, next) {
	try {
		const refunds = await Refund.find({ user: req.user._id })
			.populate('order', 'orderNumber status')
			.sort({ createdAt: -1 });
		res.json(refunds);
	} catch (error) {
		next(error);
	}
}

async function checkout(req, res, next) {
	const reserved = [];
	let order;
	try {
		const address = req.user.addresses.id(req.body.addressId);
		if (!address) return res.status(400).json({ error: 'Choose a saved delivery address' });
		if (!req.user.cart.length) return res.status(400).json({ error: 'Your cart is empty' });

		const orderItems = [];
		let totalAmount = 0;
		for (const item of req.user.cart) {
			const product = await Product.findOneAndUpdate(
				{ _id: item.product, stock: { $gte: item.quantity } },
				{ $inc: { stock: -item.quantity } },
				{ new: true }
			);
			if (!product) throw Object.assign(new Error('A cart item is no longer available in that quantity'), { status: 409 });
			reserved.push({ productId: product._id, quantity: item.quantity });
			orderItems.push({ product: product._id, quantity: item.quantity, unitPrice: product.price });
			totalAmount += product.price * item.quantity;
		}

		order = await Order.create({
			orderNumber: `DEMO-${Date.now()}`,
			user: req.user._id,
			items: orderItems,
			totalAmount: Math.round(totalAmount * 100) / 100,
			status: 'processing',
			paymentMethod: 'demo',
			paymentStatus: 'simulated',
			shippingAddress: [
				address.recipient,
				address.line1,
				address.line2,
				address.city,
				address.state,
				address.postalCode,
				address.country,
			].filter(Boolean).join(', '),
		});
		await User.updateOne({ _id: req.user._id }, { $set: { cart: [] } });
		const populatedOrder = await Order.findById(order._id).populate('items.product', 'name price');
		res.status(201).json({ message: 'Demo payment completed; no real charge was made', order: populatedOrder });
	} catch (error) {
		if (order) await Order.deleteOne({ _id: order._id });
		await Promise.all(reserved.map(({ productId, quantity }) => Product.updateOne(
			{ _id: productId },
			{ $inc: { stock: quantity } }
		)));
		next(error);
	}
}

module.exports = {
	addAddress,
	addToWishlist,
	checkout,
	createProduct,
	deleteAddress,
	getAddresses,
	getCart,
	getProfile,
	getWishlist,
	listCategories,
	listOrders,
	listRefunds,
	listProducts,
	login,
	logout,
	removeFromWishlist,
	setCartItem,
	updateProfile,
};

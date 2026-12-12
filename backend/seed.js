require('dotenv').config();

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const { connectDatabase } = require('./config/database');
const Category = require('./models/category.model');
const Order = require('./models/order.model');
const Product = require('./models/product.model');
const Refund = require('./models/refund.model');
const User = require('./models/user.model');
const { createProductEmbedding } = require('./services/embedding.service');
const { upsertProductVector } = require('./services/qdrant.service');

const categoryData = [
	{ name: 'Electronics', slug: 'electronics', description: 'Useful everyday tech for work, travel, and downtime.' },
	{ name: 'Home & Living', slug: 'home-living', description: 'Comfortable, considered essentials for the home.' },
	{ name: 'Kitchen', slug: 'kitchen', description: 'Practical tools for cooking, coffee, and hosting.' },
	{ name: 'Workspace', slug: 'workspace', description: 'Thoughtful accessories for focused work and study.' },
	{ name: 'Wellness', slug: 'wellness', description: 'Small rituals for rest, movement, and self care.' },
	{ name: 'Outdoors', slug: 'outdoors', description: 'Handy companions for picnics, walks, and weekends away.' },
];

const baseProductData = [
	{ slug: 'wireless-headphones', name: 'Wireless Headphones', category: 'electronics', price: 79.99, stock: 25, description: 'Comfortable over-ear headphones with warm sound for commutes, study, and slow evenings.', tags: ['wireless', 'audio', 'commute', 'study'] },
	{ slug: 'usb-c-charger', name: 'USB-C Charger', category: 'electronics', price: 24.5, stock: 40, description: 'A compact 30W charger for topping up a phone or tablet at home or on the go.', tags: ['charging', 'travel', 'phone', 'everyday'] },
	{ slug: 'desk-lamp', name: 'Desk Lamp', category: 'electronics', price: 42, stock: 7, description: 'Warm, focused light for reading, late-night study, and calm desk setups.', tags: ['reading', 'warm light', 'study', 'handmade'] },
	{ slug: 'portable-bluetooth-speaker', name: 'Portable Bluetooth Speaker', category: 'electronics', price: 54, stock: 16, description: 'A small speaker with room-filling sound for kitchen playlists and picnics.', tags: ['music', 'portable', 'picnic', 'bluetooth'] },
	{ slug: 'wireless-charging-pad', name: 'Wireless Charging Pad', category: 'electronics', price: 29, stock: 30, description: 'A tidy charging spot for compatible phones on a nightstand or desk.', tags: ['charging', 'phone', 'desk', 'nightstand'] },
	{ slug: 'noise-reducing-earbuds', name: 'Noise-Reducing Earbuds', category: 'electronics', price: 64, stock: 18, description: 'Lightweight earbuds for focused work, travel, and everyday listening.', tags: ['audio', 'travel', 'focus', 'wireless'] },
	{ slug: 'ceramic-mug', name: 'Ceramic Mug', category: 'home-living', price: 12, stock: 18, description: 'A hand-finished 350ml mug for a favourite coffee or tea.', tags: ['ceramic', 'coffee', 'hand-finished', 'kitchen'] },
	{ slug: 'linen-throw', name: 'Linen Throw', category: 'home-living', price: 68, stock: 12, description: 'A soft, breathable throw for a sofa, reading chair, or cool evening.', tags: ['linen', 'sofa', 'comfort', 'living room'] },
	{ slug: 'soy-candle', name: 'Cedar Soy Candle', category: 'home-living', price: 22, stock: 35, description: 'A small-batch soy candle with a gentle cedar scent for winding down.', tags: ['soy', 'cedar', 'relax', 'small batch'] },
	{ slug: 'woven-storage-basket', name: 'Woven Storage Basket', category: 'home-living', price: 32, stock: 14, description: 'A sturdy woven basket for blankets, toys, or everyday entryway clutter.', tags: ['storage', 'woven', 'organizing', 'living room'] },
	{ slug: 'cotton-cushion-cover', name: 'Cotton Cushion Cover', category: 'home-living', price: 19, stock: 24, description: 'A textured cotton cover to refresh a sofa or favourite reading nook.', tags: ['cotton', 'sofa', 'decor', 'living room'] },
	{ slug: 'glass-water-carafe', name: 'Glass Water Carafe', category: 'home-living', price: 26, stock: 20, description: 'A simple glass carafe for keeping water close at the table or bedside.', tags: ['glass', 'water', 'bedside', 'hosting'] },
	{ slug: 'pour-over-coffee-set', name: 'Pour-Over Coffee Set', category: 'kitchen', price: 38, stock: 15, description: 'A ceramic dripper and server set for an easy, unhurried coffee ritual.', tags: ['coffee', 'pour-over', 'morning', 'ceramic'] },
	{ slug: 'insulated-travel-tumbler', name: 'Insulated Travel Tumbler', category: 'kitchen', price: 28, stock: 28, description: 'A reusable insulated tumbler for coffee and tea on the commute.', tags: ['travel', 'coffee', 'reusable', 'commute'] },
	{ slug: 'bamboo-cutting-board', name: 'Bamboo Cutting Board', category: 'kitchen', price: 31, stock: 11, description: 'A smooth bamboo board for daily chopping, serving, and small kitchens.', tags: ['bamboo', 'cooking', 'serving', 'kitchen'] },
	{ slug: 'cotton-tea-towels', name: 'Cotton Tea Towels', category: 'kitchen', price: 16, stock: 32, description: 'A set of absorbent cotton towels for drying dishes and keeping counters tidy.', tags: ['cotton', 'kitchen', 'cleaning', 'set'] },
	{ slug: 'reusable-food-wraps', name: 'Reusable Food Wraps', category: 'kitchen', price: 18, stock: 26, description: 'Washable wraps for covering snacks, fruit, and leftovers.', tags: ['reusable', 'lunch', 'storage', 'eco'] },
	{ slug: 'adjustable-laptop-stand', name: 'Adjustable Laptop Stand', category: 'workspace', price: 45, stock: 17, description: 'A foldable stand that raises your laptop for a more comfortable desk setup.', tags: ['laptop', 'ergonomic', 'work', 'study'] },
	{ slug: 'recycled-paper-notebook', name: 'Recycled Paper Notebook', category: 'workspace', price: 14, stock: 50, description: 'A lay-flat notebook for meeting notes, journaling, and daily lists.', tags: ['writing', 'journaling', 'recycled', 'planning'] },
	{ slug: 'ceramic-pen-cup', name: 'Ceramic Pen Cup', category: 'workspace', price: 17, stock: 19, description: 'A weighted ceramic holder that keeps pens and desk tools within reach.', tags: ['desk', 'organizing', 'ceramic', 'work'] },
	{ slug: 'felt-desk-mat', name: 'Felt Desk Mat', category: 'workspace', price: 34, stock: 13, description: 'A soft felt surface for a keyboard, mouse, and focused work sessions.', tags: ['desk', 'focus', 'felt', 'workspace'] },
	{ slug: 'eye-rest-pillow', name: 'Eye Rest Pillow', category: 'wellness', price: 21, stock: 23, description: 'A soft weighted eye pillow for a short screen break or bedtime wind-down.', tags: ['rest', 'relax', 'sleep', 'self care'] },
	{ slug: 'stretching-yoga-strap', name: 'Stretching Yoga Strap', category: 'wellness', price: 15, stock: 21, description: 'A simple cotton strap for gentle stretching, mobility, and home yoga.', tags: ['yoga', 'stretch', 'movement', 'cotton'] },
	{ slug: 'insulated-water-bottle', name: 'Insulated Water Bottle', category: 'outdoors', price: 33, stock: 27, description: 'A leak-resistant bottle for hikes, gym sessions, and everyday hydration.', tags: ['hiking', 'hydration', 'reusable', 'outdoors'] },
	{ slug: 'packable-picnic-blanket', name: 'Packable Picnic Blanket', category: 'outdoors', price: 49, stock: 9, description: 'A lightweight blanket that folds into its own carry handle for park days.', tags: ['picnic', 'park', 'weekend', 'travel'] },
	{ slug: 'canvas-market-tote', name: 'Canvas Market Tote', category: 'outdoors', price: 20, stock: 34, description: 'A roomy canvas tote for farmers market finds, library books, and day trips.', tags: ['tote', 'market', 'books', 'everyday'] },
];

const catalogTemplates = {
	electronics: ['Smart Hub', 'HD Monitor', 'Wireless Mouse', 'Mechanical Keyboard', 'Webcam', 'Tablet Stand', 'USB Hub', 'Power Bank', 'Bluetooth Adapter', 'Smart Plug', 'Fitness Watch', 'Digital Thermometer', 'Cable Organizer'],
	'home-living': ['Table Vase', 'Wool Rug', 'Wall Clock', 'Floor Cushion', 'Indoor Planter', 'Bedside Table', 'Cotton Curtains', 'Laundry Hamper', 'Scent Diffuser', 'Picture Frames', 'Door Mat', 'Bedside Shelf'],
	kitchen: ['Electric Kettle', 'Food Storage Set', 'Kitchen Scale', 'Spice Rack', 'Nonstick Fry Pan', 'Wine Glasses', 'Mixing Bowls', 'Silicone Spatula', 'Herb Keeper', 'Coffee Grinder', 'Bread Box', 'Ice Tray', 'Jar Labels'],
	workspace: ['Monitor Riser', 'Document Tray', 'Cable Clips', 'Desk Organizer', 'Task Notebook', 'Screen Cleaner', 'Ergonomic Wrist Rest', 'Book Stand', 'Sticky Notes Set', 'Desk Fan', 'Index Cards', 'Planner Calendar'],
	wellness: ['Resistance Band', 'Massage Roller', 'Meditation Cushion', 'Sleep Mask', 'Aromatherapy Roller', 'Fitness Towel', 'Foam Roller', 'Balance Cushion', 'Water Tracker', 'Breathing Timer', 'Posture Band', 'Recovery Ball'],
	outdoors: ['Hiking Socks', 'Compact Daypack', 'Trail Flask', 'Sunglasses', 'Sun Hat', 'Camp Lantern', 'Rain Poncho', 'Travel Organizer', 'Beach Towel', 'Walking Poles', 'Picnic Cooler', 'Mosquito Pouch'],
};

const generatedProductData = Object.entries(catalogTemplates).flatMap(([category, names]) =>
	names.map((name, index) => {
		const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-pro`;
		return {
			slug,
			name,
			category,
			price: Math.round((18 + index * 3.75 + names.length * 0.5) * 100) / 100,
			stock: 8 + ((index * 7) % 38),
			description: `${name} selected for practical ${category.replace('-', ' ')} use, everyday convenience, and reliable quality.`,
			tags: [category, name.toLowerCase(), 'everyday', index % 2 === 0 ? 'essential' : 'compact'],
		};
	})
);

const productData = [...baseProductData, ...generatedProductData];

async function upsertBySlug(Model, slug, document) {
	return Model.findOneAndUpdate({ slug }, { $set: document }, {
		new: true,
		upsert: true,
		runValidators: true,
		setDefaultsOnInsert: true,
	});
}

async function seed() {
	await connectDatabase();

	const adminEmail = process.env.ADMIN_EMAIL || 'patelbhavya2412@gmail.com';
	const adminPassword = process.env.ADMIN_PASSWORD || 'admin@123';
	const password = await bcrypt.hash(adminPassword, 12);
	const admin = await User.findOneAndUpdate(
		{ username: 'admin' },
		{
			$set: {
				username: 'admin',
				name: 'Admin',
				email: adminEmail,
				password,
				role: 'admin',
			},
		},
		{ new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
	);

	const categories = {};
	for (const category of categoryData) {
		categories[category.slug] = await upsertBySlug(Category, category.slug, category);
	}

	const products = {};
	for (let index = 0; index < productData.length; index += 1) {
		const entry = productData[index];
		const { category, ...product } = entry;
		const categoryDocument = categories[category];
		const embedding = await createProductEmbedding(product, categoryDocument.name);
		products[entry.slug] = await upsertBySlug(Product, entry.slug, {
			...product,
			category: categoryDocument._id,
			imageUrl: '',
		});
		await upsertProductVector(products[entry.slug], embedding, categoryDocument.name);
		await new Promise((resolve) => setTimeout(resolve, 650));
	}

	const orderData = [
		{ status: 'delivered', items: [['wireless-headphones', 1], ['ceramic-mug', 2]] },
		{ status: 'delivered', items: [['pour-over-coffee-set', 1]] },
		{ status: 'delivered', items: [['linen-throw', 1], ['soy-candle', 1]] },
		{ status: 'shipped', items: [['adjustable-laptop-stand', 1], ['recycled-paper-notebook', 2]] },
		{ status: 'processing', items: [['insulated-travel-tumbler', 1]] },
		{ status: 'delivered', items: [['portable-bluetooth-speaker', 1]] },
		{ status: 'cancelled', items: [['cotton-cushion-cover', 2]] },
		{ status: 'delivered', items: [['bamboo-cutting-board', 1], ['cotton-tea-towels', 1]] },
		{ status: 'shipped', items: [['insulated-water-bottle', 1], ['canvas-market-tote', 1]] },
		{ status: 'delivered', items: [['eye-rest-pillow', 1], ['stretching-yoga-strap', 1]] },
	];
	const seededOrders = [];
	for (let index = 0; index < orderData.length; index += 1) {
		const data = orderData[index];
		const items = data.items.map(([slug, quantity]) => ({
			product: products[slug]._id,
			quantity,
			unitPrice: products[slug].price,
		}));
		const totalAmount = Math.round(items.reduce((total, item) => total + item.quantity * item.unitPrice, 0) * 100) / 100;
		seededOrders.push(await Order.findOneAndUpdate(
			{ orderNumber: `DEMO-ORDER-${2001 + index}` },
			{
				$set: {
					user: admin._id,
					items,
					totalAmount,
					status: data.status,
					paymentMethod: 'demo',
					paymentStatus: 'simulated',
					shippingAddress: '18 Sample Lane, Demo District, Sample City, 400001, India',
				},
			},
			{ new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
		));
	}

	const refundReasons = [
		'Changed my mind after delivery',
		'Ordered the wrong size for my setup',
		'Item arrived later than expected',
		'Duplicate order placed by mistake',
		'No longer needed for the planned trip',
	];
	for (let index = 0; index < 5; index += 1) {
		const order = seededOrders[index];
		await Refund.findOneAndUpdate(
			{ refundNumber: `DEMO-REFUND-${3001 + index}` },
			{
				$set: {
					order: order._id,
					user: admin._id,
					amount: order.totalAmount,
					reason: refundReasons[index],
					status: 'pending',
					demoOnly: true,
				},
			},
			{ new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
		);
	}

	admin.cart = [
		{ product: products['desk-lamp']._id, quantity: 1 },
		{ product: products['ceramic-mug']._id, quantity: 2 },
		{ product: products['insulated-water-bottle']._id, quantity: 1 },
	];
	admin.wishlist = [
		products['wireless-headphones']._id,
		products['linen-throw']._id,
		products['pour-over-coffee-set']._id,
		products['adjustable-laptop-stand']._id,
		products['packable-picnic-blanket']._id,
	];
	admin.addresses = [{
		label: 'Home',
		recipient: 'Alex Morgan',
		line1: '18 Sample Lane',
		line2: 'Apartment 4B',
		city: 'Sample City',
		state: 'Maharashtra',
		postalCode: '400001',
		country: 'India',
	}];
	await admin.save();

	console.log(`Seed complete: ${categoryData.length} categories, ${productData.length} products, 10 demo orders, 5 pending demo refunds.`);
	console.log(`Admin username: admin; password: ${adminPassword}; email: ${adminEmail}`);
}

seed()
	.catch((error) => {
		console.error('Unable to seed database:', error.message);
		process.exitCode = 1;
	})
	.finally(async () => {
		await mongoose.disconnect();
	});

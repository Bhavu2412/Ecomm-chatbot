require('dotenv').config();

const express = require('express');
const cors = require('cors');
const chatRoutes = require('./routes/chat.routes');
const storeRoutes = require('./routes/store.routes');
const recommandRoutes = require('./routes/recommand.routes');
const productsRoutes = require('./routes/products.routes');
const ordersRoutes = require('./routes/orders.routes');
const paymentsRoutes = require('./routes/payments.routes');
const userRoutes = require('./routes/user.routes');
const categoriesRoutes = require('./routes/categories.routes');
const { connectDatabase } = require('./config/database');

const app = express();
const port = process.env.PORT || 3000;

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => {
	res.json({ status: 'ok' });
});

app.use('/api/chat', chatRoutes);
app.use('/api/recommendations', recommandRoutes);
app.use('/api/recommendation', recommandRoutes);
app.use('/api/recommand', recommandRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/user', userRoutes);
app.use('/api/categories', categoriesRoutes);
app.use('/api', storeRoutes);

app.use((req, res) => {
	res.status(404).json({ error: 'Route not found' });
});

app.use((err, req, res, next) => {
	const status = err.status || 500;
	const message = status < 500 ? err.message : 'Internal server error';

	if (status >= 500) {
		console.error(err);
	}

	res.status(status).json({ error: message });
});

async function startServer() {
	await connectDatabase();
	app.listen(port, () => {
		console.log(`Backend server is running at http://localhost:${port}`);
	});
}

if (require.main === module) {
	startServer().catch((error) => {
		console.error('Unable to start backend:', error.message);
		process.exitCode = 1;
	});
}

module.exports = app;

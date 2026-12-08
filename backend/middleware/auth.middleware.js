const crypto = require('crypto');
const User = require('../models/user.model');

const tokenSecret = process.env.AUTH_TOKEN_SECRET || 'local-demo-token-secret-change-before-deploying';

function sign(payload) {
	const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
	const signature = crypto.createHmac('sha256', tokenSecret).update(encoded).digest('base64url');
	return `${encoded}.${signature}`;
}

function issueToken(user) {
	return sign({
		sub: user._id.toString(),
		tv: user.tokenVersion,
		exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24,
	});
}

async function requireAuth(req, res, next) {
	const [scheme, token] = (req.get('authorization') || '').split(' ');
	if (scheme !== 'Bearer' || !token) {
		return res.status(401).json({ error: 'Sign in to continue' });
	}

	try {
		const [encoded, suppliedSignature] = token.split('.');
		if (!encoded || !suppliedSignature) {
			return res.status(401).json({ error: 'Invalid or expired session' });
		}

		const expectedSignature = crypto.createHmac('sha256', tokenSecret).update(encoded).digest();
		const actualSignature = Buffer.from(suppliedSignature, 'base64url');
		if (actualSignature.length !== expectedSignature.length
			|| !crypto.timingSafeEqual(actualSignature, expectedSignature)) {
			return res.status(401).json({ error: 'Invalid or expired session' });
		}

		const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
		if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number' || payload.exp <= Date.now() / 1000) {
			return res.status(401).json({ error: 'Invalid or expired session' });
		}

		const user = await User.findById(payload.sub);
		if (!user || payload.tv !== user.tokenVersion) {
			return res.status(401).json({ error: 'Invalid or expired session' });
		}

		req.user = user;
		next();
	} catch (error) {
		next(error);
	}
}

function optionalAuth(req, res, next) {
	if (req.get('authorization') === undefined) {
		req.user = null;
		return next();
	}
	return requireAuth(req, res, next);
}

function requireAdmin(req, res, next) {
	if (req.user?.role !== 'admin') {
		return res.status(403).json({ error: 'Admin access is required' });
	}
	next();
}

module.exports = { issueToken, optionalAuth, requireAdmin, requireAuth };

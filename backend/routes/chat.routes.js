const express = require('express');
const chatController = require('../controller/chat.controller');
const sessionController = require('../controller/chat-session.controller');
const { optionalAuth, requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/sessions', requireAuth, sessionController.listSessions);
router.post('/sessions', requireAuth, sessionController.createSession);
router.get('/sessions/:sessionId', requireAuth, sessionController.getSession);
router.post('/', optionalAuth, chatController.sendMessage);

module.exports = router;
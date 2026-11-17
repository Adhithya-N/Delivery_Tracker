import { Router } from 'express';
import { register, login, getMe, logout } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';
import { authRateLimiter, checkFailedLoginLimit } from '../middleware/rateLimiter.js';

const router = Router();

// Public auth endpoints with burst rate limiting and failed attempt checks
router.post('/register', authRateLimiter, register);
router.post('/login', authRateLimiter, checkFailedLoginLimit, login);

// Authenticated auth endpoints
router.get('/me', authenticate, getMe);
router.post('/logout', authenticate, logout);

export default router;

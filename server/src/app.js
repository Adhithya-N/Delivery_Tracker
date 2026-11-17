import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import apiRouter from './routes/index.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimiter.js';

const app = express();

// Configure reverse proxy trust based on environment topology (default: 'loopback')
app.set('trust proxy', config.trustProxy);

// Deliberate CORS configuration for TrackFlow frontend communication
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body parsing middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Root welcome endpoint
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'TrackFlow Backend API Root',
    healthCheck: '/api/health',
  });
});

// Mount modular API routes with general rate limiting
app.use('/api', apiRateLimiter, apiRouter);

// Catch-all for unknown routes
app.use(notFound);

// Centralized error handling
app.use(errorHandler);

export default app;

import { getCache, setCache, CACHE_KEYS } from '../services/cache.service.js';

const DASHBOARD_TTL = 60; // 60 seconds

/**
 * Route cache middleware strictly for GET /api/dashboard/summary.
 * Executed AFTER authentication so unauthenticated callers are rejected before reaching cache.
 * Fails open: if Redis is offline or throws, request immediately falls through to PostgreSQL.
 */
export async function dashboardCacheMiddleware(req, res, next) {
  if (req.method !== 'GET') {
    return next();
  }

  try {
    const cachedData = await getCache(CACHE_KEYS.DASHBOARD_SUMMARY);

    if (cachedData) {
      res.setHeader('X-Cache', 'HIT');
      return res.status(200).json(cachedData);
    }

    res.setHeader('X-Cache', 'MISS');

    // Intercept res.json to cache successful responses
    const originalJson = res.json.bind(res);

    res.json = (body) => {
      // Only cache successful 200 responses with valid business payload
      if (res.statusCode === 200 && body && body.success === true) {
        setCache(CACHE_KEYS.DASHBOARD_SUMMARY, body, DASHBOARD_TTL).catch((err) => {
          console.warn('[Cache Warning] Failed to cache dashboard summary:', err.message);
        });
      }
      return originalJson(body);
    };

    next();
  } catch (err) {
    // Fail-open: proceed to database controller
    console.warn('[Cache Middleware Exception] Proceeding to database:', err.message);
    res.setHeader('X-Cache', 'BYPASS');
    next();
  }
}

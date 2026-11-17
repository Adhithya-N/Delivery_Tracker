/**
 * 404 Not Found Middleware
 * Responds with standard JSON structure for unmatched routes.
 */
export function notFound(req, res, _next) {
  res.status(404).json({
    success: false,
    message: `API route not found: ${req.method} ${req.originalUrl}`,
  });
}

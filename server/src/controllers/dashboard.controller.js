import * as dashboardService from '../services/dashboard.service.js';

/**
 * Controller handling HTTP requests for dashboard KPI summary metrics.
 */
export async function getDashboardSummary(req, res, next) {
  try {
    const summary = await dashboardService.getDashboardSummary();

    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
}

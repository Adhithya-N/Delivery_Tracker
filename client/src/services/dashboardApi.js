import api from './api';

/**
 * Dashboard API module communicating with GET /api/dashboard/summary.
 */

/**
 * Fetch live operational dashboard summary metrics calculated from PostgreSQL.
 * @returns {Promise<{ success: boolean, data: any }>}
 */
export async function getDashboardSummary() {
  return await api.get('/dashboard/summary');
}

export default {
  getDashboardSummary,
};

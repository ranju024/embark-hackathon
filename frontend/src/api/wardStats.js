import api from "../api";
export const getWardComplianceStats = async () => {
  const res = await api.get("/ward-stats/");
  return res.data;
};
export const getWardAnalytics = async (filters = {}) => {
  const params = {};
  if (filters.startDate) params.start_date = filters.startDate;
  if (filters.endDate) params.end_date = filters.endDate;
  const res = await api.get("/ward-analytics/", { params });
  return res.data;
};
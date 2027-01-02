import api from "../api";

export const getAllRoutes = async () => (await api.get("/collector-routes/")).data;

export const createCollectorRoute = async (wardNumber, collectorId, date) => {
  const res = await api.post("/collector-routes/", { ward_number: wardNumber, collector: collectorId, date });
  return res.data;
};

export const updateRouteStatus = async (routeId, status) => {
  const res = await api.post(`/collector-routes/${routeId}/mark_status/`, { status });
  return res.data;
};

export const updateRouteLocation = async (routeId, lat, lng) => {
  const res = await api.post(`/collector-routes/${routeId}/update_location/`, { current_lat: lat, current_lng: lng });
  return res.data;
};

export const startLocationSharing = async (routeId) => (await api.post(`/collector-routes/${routeId}/start_sharing/`)).data;
export const stopLocationSharing = async (routeId) => (await api.post(`/collector-routes/${routeId}/stop_sharing/`)).data;
export const getMyRoutes = async () => (await api.get("/collector-routes/mine/")).data;
export const getStaffUsers = async () => (await api.get("/staff-users/")).data;
export const completeCollectorRoute = async (routeId) =>
  (await api.post(`/collector-routes/${routeId}/complete/`)).data;
export const getMyNotifications = async () =>
  (await api.get("/route-notifications/")).data;

export const getUnreadNotificationCount = async () =>
  (await api.get("/route-notifications/unread_count/")).data;

export const markNotificationRead = async (notificationId) =>
  (await api.post(`/route-notifications/${notificationId}/mark_read/`)).data;

export const markAllNotificationsRead = async () =>
  (await api.post("/route-notifications/mark_all_read/")).data;
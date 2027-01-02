
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getMyRoutes,
  startLocationSharing,
  stopLocationSharing,
  updateRouteLocation,
  completeCollectorRoute,
  getMyNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
} from "../api/collectorRoutes";
import LiveTruckMap from "../components/LiveTruckMap";
import { Alert, EmptyState, PageHeader, Spinner, StatusPill } from "../components/ui";

const UPDATE_INTERVAL = 20000;
const NOTIFICATION_REFRESH_INTERVAL = 30000;

function formatDuration(seconds = 0) {
  const totalMinutes = Math.floor(Math.max(0, seconds) / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  return `${hours} hr ${minutes} min`;
}

function formatDateTime(value) {
  return value ? new Date(value).toLocaleString() : "Not recorded";
}

function formatTime(value) {
  return value ? new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Not recorded";
}

function CollectorTracking() {
  const [routes, setRoutes] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [notificationBusy, setNotificationBusy] = useState(false);
  const intervals = useRef({});

  const loadRoutes = useCallback(async () => {
    try {
      const data = await getMyRoutes();
      setRoutes(Array.isArray(data) ? data : []);
    } catch {
      setError("Could not load your assigned routes.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const [notificationData, countData] = await Promise.all([
        getMyNotifications(),
        getUnreadNotificationCount(),
      ]);
      setNotifications(Array.isArray(notificationData) ? notificationData : notificationData.results || []);
      setUnreadCount(countData.unread_count || 0);
    } catch {
      // Keep the route page usable if notifications cannot be loaded.
    }
  }, []);

  const clearIntervalFor = (id) => {
    if (intervals.current[id]) clearInterval(intervals.current[id]);
    delete intervals.current[id];
  };

  const sendLocation = async (routeId) => {
    if (!navigator.geolocation) {
      setError("Your browser does not support location sharing.");
      clearIntervalFor(routeId);
      return;
    }
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const updated = await updateRouteLocation(routeId, coords.latitude, coords.longitude);
        setRoutes(prev => prev.map(route => route.id === routeId ? updated : route));
      } catch (err) {
        clearIntervalFor(routeId);
        setError(err.response?.data?.detail || "Location update failed. Sharing has stopped.");
        await loadRoutes();
      }
    }, () => {
      clearIntervalFor(routeId);
      setError("Location permission was denied. Please allow location access to share your position.");
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
  };

  const startSharing = async (route) => {
    setError("");
    setBusyId(route.id);
    if (!navigator.geolocation) {
      setError("Your browser does not support location sharing.");
      setBusyId(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        await startLocationSharing(route.id);
        const updated = await updateRouteLocation(route.id, coords.latitude, coords.longitude);
        setRoutes(prev => prev.map(item => item.id === route.id ? updated : item));
        clearIntervalFor(route.id);
        intervals.current[route.id] = setInterval(() => sendLocation(route.id), UPDATE_INTERVAL);
      } catch (err) {
        setError(err.response?.data?.detail || "Could not start location sharing.");
        await loadRoutes();
      } finally {
        setBusyId(null);
      }
    }, () => {
      setError("Location permission was denied. Sharing was not started.");
      setBusyId(null);
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 });
  };

  const stopSharing = async (route) => {
    setBusyId(route.id);
    clearIntervalFor(route.id);
    try {
      const updated = await stopLocationSharing(route.id);
      setRoutes(prev => prev.map(item => item.id === route.id ? updated : item));
    } catch (err) {
      setError(err.response?.data?.detail || "Could not stop location sharing.");
    } finally {
      setBusyId(null);
    }
  };

  const completeRoute = async (route) => {
    const confirmed = window.confirm(`Mark the Ward ${route.ward_number} route as completed? This will stop location sharing.`);
    if (!confirmed) return;
    setError("");
    setBusyId(route.id);
    clearIntervalFor(route.id);
    try {
      const updated = await completeCollectorRoute(route.id);
      setRoutes(prev => prev.map(item => item.id === route.id ? updated : item));
    } catch (err) {
      setError(err.response?.data?.detail || "Could not complete this route.");
      await loadRoutes();
    } finally {
      setBusyId(null);
    }
  };

  const readNotification = async (notificationId) => {
    setNotificationBusy(true);
    try {
      await markNotificationRead(notificationId);
      await loadNotifications();
    } catch {
      setError("Could not update the notification.");
    } finally {
      setNotificationBusy(false);
    }
  };

  const readAllNotifications = async () => {
    setNotificationBusy(true);
    try {
      await markAllNotificationsRead();
      setNotifications(prev => prev.map(item => ({ ...item, is_read: true })));
      setUnreadCount(0);
    } catch {
      setError("Could not mark notifications as read.");
    } finally {
      setNotificationBusy(false);
    }
  };

  useEffect(() => {
    loadRoutes();
    loadNotifications();
    const notificationTimer = setInterval(loadNotifications, NOTIFICATION_REFRESH_INTERVAL);
    return () => {
      clearInterval(notificationTimer);
      Object.keys(intervals.current).forEach(clearIntervalFor);
    };
  }, [loadRoutes, loadNotifications]);

  if (loading) return <div className="page-container"><Spinner /></div>;

  return (
    <div className="page-container collector-tracking-page">
      <PageHeader eyebrow="Collector" title="Your collection routes" />
      {error && <Alert kind="error">{error}</Alert>}

      <section className="card collector-notifications-card">
        <div className="collector-notifications-heading">
          <div>
            <span className="eyebrow">UPDATES</span>
            <h3>Notifications <span className="collector-notification-count">{unreadCount}</span></h3>
          </div>
          {unreadCount > 0 && (
            <button type="button" className="btn btn-outline btn-sm" disabled={notificationBusy} onClick={readAllNotifications}>
              Mark all as read
            </button>
          )}
        </div>
        {notifications.length === 0 ? (
          <p className="collector-notifications-empty">No notifications yet. New route assignments will appear here.</p>
        ) : (
          <div className="collector-notifications-list">
            {notifications.map(notification => (
              <article className={`collector-notification ${notification.is_read ? "is-read" : "is-unread"}`} key={notification.id}>
                <div className="collector-notification-content">
                  <div className="collector-notification-title">
                    <strong>{notification.notification_type === "assigned" ? "New route assigned" : notification.notification_type === "reassigned" ? "Route reassigned" : "Route update"}</strong>
                    {!notification.is_read && <span className="collector-unread-dot" aria-label="Unread" />}
                  </div>
                  <p>{notification.message}</p>
                  {notification.route_ward && (
                    <small>Ward {notification.route_ward} · {notification.route_date}</small>
                  )}
                  <small>{formatDateTime(notification.created_at)}</small>
                </div>
                {!notification.is_read && (
                  <button type="button" className="btn btn-outline btn-sm" disabled={notificationBusy} onClick={() => readNotification(notification.id)}>
                    Mark read
                  </button>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {routes.length === 0 ? (
        <div className="card"><EmptyState title="No routes assigned today">Your assigned collection routes will appear here.</EmptyState></div>
      ) : (
        <div className="stack-lg">
          {routes.map(route => (
            <section className="card collector-route-card" key={route.id}>
              <div className="card-header">
                <div>
                  <span className="eyebrow">TODAY'S ASSIGNMENT</span>
                  <h2>Ward {route.ward_number}</h2>
                </div>
                <StatusPill status={route.status} />
              </div>

              {["assigned", "in_progress"].includes(route.status) && (
                <div className="actions mt-sm">
                  <button type="button" className={route.is_sharing_location ? "btn btn-accent" : "btn btn-primary"} disabled={busyId === route.id} onClick={() => route.is_sharing_location ? stopSharing(route) : startSharing(route)}>
                    {busyId === route.id ? "Please wait..." : route.is_sharing_location ? "Stop location sharing" : "Start location sharing"}
                  </button>
                  <button type="button" className="btn btn-accent" disabled={busyId === route.id} onClick={() => completeRoute(route)}>
                    {busyId === route.id ? "Please wait..." : "Complete route"}
                  </button>
                </div>
              )}

              {route.is_sharing_location && <p className="list-item-meta mt-sm">Your location is being shared with the admin and households assigned to this ward.</p>}
              {route.last_location_update && <p className="list-item-meta">Last updated: {formatTime(route.last_location_update)}</p>}

              {(route.location_sessions?.length > 0 || route.elapsed_route_seconds > 0) && (
                <div className="collector-route-timing">
                  <h3>Route timing</h3>
                  <div className="collector-route-duration-grid">
                    <div>
                      <span>Elapsed route time</span>
                      <strong>{formatDuration(route.elapsed_route_seconds)}</strong>
                    </div>
                    <div>
                      <span>Location-sharing time</span>
                      <strong>{formatDuration(route.active_sharing_seconds)}</strong>
                    </div>
                  </div>
                  <div className="collector-session-list">
                    <strong>Location-sharing sessions</strong>
                    {route.location_sessions?.map((session, index) => (
                      <div className="collector-session-row" key={session.id}>
                        <span>Session {index + 1}</span>
                        <span>{formatTime(session.started_at)} – {session.ended_at ? formatTime(session.ended_at) : "Ongoing"}</span>
                        <strong>{formatDuration(session.duration_seconds)}</strong>
                      </div>
                    ))}
                  </div>
                  <small>Elapsed time is measured from the first location-sharing start. Sharing time adds up only the periods when location sharing was active.</small>
                </div>
              )}

              {route.status === "completed" && (
                <div className="collector-route-completion mt-sm">
                  <strong>Route completed</strong>
                  {route.completed_at && <p className="list-item-meta">Completed on {formatDateTime(route.completed_at)}</p>}
                </div>
              )}
              {route.status === "missed" && <p className="list-item-meta mt-sm">This route was marked as missed. Contact your administrator if this is incorrect.</p>}
              {route.current_lat != null && route.current_lng != null && <div className="route-map mt"><LiveTruckMap lat={route.current_lat} lng={route.current_lng} label={`Ward ${route.ward_number}`} /></div>}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default CollectorTracking;

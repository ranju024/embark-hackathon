
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../api/collectorRoutes";
import Icon from "../components/Icon";

const formatDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-NP", {
    dateStyle: "medium",
    timeStyle: "short",
  });
};

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const navigate = useNavigate();

  const loadNotifications = useCallback(async () => {
    try {
      setError("");
      const data = await getMyNotifications();
      setNotifications(
        Array.isArray(data) ? data : data?.results || []
      );
    } catch {
      setError("Unable to load notifications. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    try {
      setBusyId(id);
      await markNotificationRead(id);
      setNotifications((current) =>
        current.map((item) =>
          item.id === id ? { ...item, is_read: true } : item
        )
      );
    } catch {
      setError("Could not update this notification.");
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      setMarkingAll(true);
      await markAllNotificationsRead();
      setNotifications((current) =>
        current.map((item) => ({ ...item, is_read: true }))
      );
    } catch {
      setError("Could not mark all notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  return (
    <main className="notifications-page">
      <div className="notifications-container">
        <div className="notifications-heading">
          <div>
            <p className="notifications-eyebrow">YOUR UPDATES</p>
            <h1>Notifications</h1>
            <p className="notifications-subtitle">
              Route assignments and updates from your collection team.
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              className="notifications-mark-all"
              onClick={handleMarkAllRead}
              disabled={markingAll}
            >
              <Icon name="check" size={17} />
              {markingAll ? "Updating..." : "Mark all as read"}
            </button>
          )}
        </div>

        <div className="notifications-summary">
          <span className="notifications-summary-icon">
            <Icon name="bell" size={21} />
          </span>
          <div>
            <strong>{unreadCount} unread</strong>
            <span>
              {notifications.length} {notifications.length === 1 ? "notification" : "notifications"} in total
            </span>
          </div>
        </div>

        {error && (
          <div className="notifications-error" role="alert">
            {error}
            <button type="button" onClick={loadNotifications}>
              Try again
            </button>
          </div>
        )}

        {loading ? (
          <div className="notifications-empty">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <div className="notifications-empty">
            <span className="notifications-empty-icon">
              <Icon name="bell" size={27} />
            </span>
            <h3>You're all caught up</h3>
            <p>New route assignments and updates will appear here.</p>
          </div>
        ) : (
          <div className="notifications-list">
            {notifications.map((item) => (
              <article
                key={item.id}
                className={`notification-card${item.is_read ? "" : " unread"}`}
              >
                <span className="notification-card-icon">
                  <Icon name="bell" size={19} />
                </span>

                <div className="notification-card-content">
                  <div className="notification-card-top">
                    <span className="notification-type">
                      {item.notification_type === "assigned"
                        ? "Route assigned"
                        : item.notification_type === "reassigned"
                          ? "Route updated"
                          : item.notification_type === "cancelled"
                            ? "Route cancelled"
                            : "Notification"}
                    </span>
                    {!item.is_read && (
                      <span className="notification-unread-label">NEW</span>
                    )}
                  </div>

                  <p className="notification-message">{item.message}</p>

                  <div className="notification-meta">
                    {item.route_ward && <span>Ward {item.route_ward}</span>}
                    {item.route_date && (
                      <span>
                        {new Date(`${item.route_date}T00:00:00`).toLocaleDateString("en-NP", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    )}
                    <span>{formatDate(item.created_at)}</span>
                  </div>
                </div>

                <div className="notification-card-actions">
                  {!item.is_read && (
                    <button
                      type="button"
                      className="notification-read-button"
                      onClick={() => handleMarkRead(item.id)}
                      disabled={busyId === item.id}
                    >
                      {busyId === item.id ? "Saving..." : "Mark read"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="notification-view-button"
                    onClick={() => navigate("/collector-tracking")}
                  >
                    View route
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

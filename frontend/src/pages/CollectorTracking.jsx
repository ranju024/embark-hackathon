import { useCallback, useEffect, useRef, useState } from "react";
import { getMyRoutes, startLocationSharing, stopLocationSharing, updateRouteLocation, completeCollectorRoute } from "../api/collectorRoutes";
import LiveTruckMap from "../components/LiveTruckMap";
import { Alert, EmptyState, PageHeader, Spinner, StatusPill } from "../components/ui";

const UPDATE_INTERVAL = 20000;

function CollectorTracking() {
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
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

  useEffect(() => {
    loadRoutes();
    return () => Object.keys(intervals.current).forEach(clearIntervalFor);
  }, [loadRoutes]);

  if (loading) return <div className="page-container"><Spinner /></div>;

  return (
    <div className="page-container collector-tracking-page">
      <PageHeader eyebrow="Collector" title="Your collection routes" />
      {error && <Alert kind="error">{error}</Alert>}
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
              {route.last_location_update && <p className="list-item-meta">Last updated: {new Date(route.last_location_update).toLocaleTimeString()}</p>}
              {route.status === "completed" && (
                <div className="collector-route-completion mt-sm">
                  <strong>Route completed</strong>
                  {route.completed_at && <p className="list-item-meta">Completed on {new Date(route.completed_at).toLocaleString()}</p>}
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

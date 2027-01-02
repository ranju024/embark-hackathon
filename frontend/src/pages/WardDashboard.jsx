
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line,
} from "recharts";
import { getWardAnalytics } from "../api/wardStats";
import {
  getAllRoutes, createCollectorRoute, updateRouteStatus,
  updateRouteLocation, getMyRoutes, getStaffUsers,
} from "../api/collectorRoutes";
import LiveTruckMap from "../components/LiveTruckMap";
import { PageHeader, Alert, Spinner, EmptyState, StatusPill, Field, TableScroll } from "../components/ui";
import { todayIso } from "../lib/dates";
import { formatApiError } from "../lib/errors";

const GREEN = "#123d2b";
const YELLOW = "#f4cf45";
const RED = "#a52b27";
const CATEGORY_COLORS = ["#174b35", "#d5aa18", "#327653", "#9b6815", "#245b78", "#a52b27", "#648b37", "#79533b", "#287b78", "#626b45"];
const LOCATION_UPDATE_INTERVAL_MS = 20000;
const ACTIVE_STATUSES = ["assigned", "in_progress"];

function WardDashboard() {
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [trendMetric, setTrendMetric] = useState("collections");
  const [wardSearch, setWardSearch] = useState("");
  const [wardSort, setWardSort] = useState("ward");
  const [routes, setRoutes] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [wardInput, setWardInput] = useState("");
  const [collectorInput, setCollectorInput] = useState("");
  const [routeError, setRouteError] = useState("");
  const [myRoutes, setMyRoutes] = useState([]);
  const [broadcastingIds, setBroadcastingIds] = useState({});
  const [broadcastError, setBroadcastError] = useState("");
  const intervalsRef = useRef({});

  useEffect(() => {
    let active = true;
    setAnalyticsLoading(true);
    setAnalyticsError("");
    getWardAnalytics({ startDate, endDate })
      .then((data) => { if (active) setAnalytics(data); })
      .catch((err) => { if (active) setAnalyticsError(formatApiError(err, "Could not load analytics. Staff access is required.")); })
      .finally(() => { if (active) setAnalyticsLoading(false); });
    return () => { active = false; };
  }, [startDate, endDate]);

  useEffect(() => {
    loadRoutes();
    getStaffUsers().then(setStaffList).catch(() => {});
    loadMyRoutes();
    return () => Object.values(intervalsRef.current).forEach(clearInterval);
  }, []);

  const loadRoutes = async () => {
    try {
      const data = await getAllRoutes();
      setRoutes(data.filter((r) => r.date === todayIso()));
    } catch (e) { console.error(e); }
  };

  const loadMyRoutes = async () => {
    try {
      const data = await getMyRoutes();
      setMyRoutes(Array.isArray(data) ? data : []);
    } catch (e) { console.error(e); }
  };

  const handleAssignRoute = async (e) => {
    e.preventDefault();
    setRouteError("");
    if (!wardInput || !collectorInput) {
      setRouteError("Ward number and collector are both required.");
      return;
    }
    try {
      await createCollectorRoute(wardInput, collectorInput, todayIso());
      setWardInput("");
      setCollectorInput("");
      loadRoutes();
      loadMyRoutes();
    } catch (err) { setRouteError(formatApiError(err, "Could not assign route.")); }
  };

  const stopBroadcasting = (routeId) => {
    if (intervalsRef.current[routeId]) {
      clearInterval(intervalsRef.current[routeId]);
      delete intervalsRef.current[routeId];
    }
    setBroadcastingIds((prev) => {
      const next = { ...prev };
      delete next[routeId];
      return next;
    });
  };

  const handleStatusChange = async (routeId, newStatus) => {
    try {
      await updateRouteStatus(routeId, newStatus);
      if (!ACTIVE_STATUSES.includes(newStatus)) stopBroadcasting(routeId);
      loadRoutes();
      loadMyRoutes();
    } catch (e) { console.error(e); }
  };

  const sendLocationUpdate = (routeId) => {
    if (!navigator.geolocation) {
      setBroadcastError("Geolocation is not supported on this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const updated = await updateRouteLocation(routeId, position.coords.latitude, position.coords.longitude);
          setMyRoutes((prev) => prev.map((r) => r.id === routeId ? updated : r));
        } catch (e) {
          stopBroadcasting(routeId);
          setBroadcastError(e.response?.data?.detail || "Could not update location.");
        }
      },
      () => setBroadcastError("Location permission denied. Cannot broadcast without it."),
      { enableHighAccuracy: true }
    );
  };

  const startBroadcasting = (routeId) => {
    setBroadcastError("");
    setBroadcastingIds((prev) => ({ ...prev, [routeId]: true }));
    sendLocationUpdate(routeId);
    intervalsRef.current[routeId] = setInterval(() => sendLocationUpdate(routeId), LOCATION_UPDATE_INTERVAL_MS);
  };

  const summary = analytics?.summary || {};
  const wards = analytics?.wards || [];
  const trends = analytics?.trends || [];
  const categories = analytics?.categories || [];
  const totalReviewed = Number(summary.total_collections || 0);
  const compliant = Number(summary.compliant || 0);
  const nonCompliant = Number(summary.non_compliant || 0);
  const complianceData = [
    { name: "Compliant", value: compliant, color: GREEN },
    { name: "Non-compliant", value: nonCompliant, color: RED },
  ].filter((item) => item.value > 0);
  const reportingWards = wards.filter((ward) => ward.total > 0).length;
  const filteredWards = useMemo(() => {
    const query = wardSearch.trim();
    const result = wards.filter((ward) => !query || String(ward.ward_number).includes(query));
    return result.sort((a, b) => {
      if (wardSort === "collections") return b.total - a.total || a.ward_number - b.ward_number;
      if (wardSort === "weight") return b.total_weight_kg - a.total_weight_kg || a.ward_number - b.ward_number;
      if (wardSort === "compliance") return (b.compliance_rate ?? -1) - (a.compliance_rate ?? -1) || a.ward_number - b.ward_number;
      return a.ward_number - b.ward_number;
    });
  }, [wards, wardSearch, wardSort]);

  const clearDateFilters = () => {
    setStartDate("");
    setEndDate("");
  };

  if (analyticsLoading && !analytics) {
    return <div className="page-container"><Spinner label="Loading analytics..." /></div>;
  }

  return (
    <div className="page-container ww-analytics-page">
      <PageHeader eyebrow="Ward administration" title="Smart Analytics" />
      <Alert kind="error">{analyticsError}</Alert>

      <section className="ww-analytics-intro">
        <div>
          <span className="ww-analytics-kicker">WASTE WARRIORS · LALITPUR</span>
          <h2>Collection performance at a glance</h2>
          <p>Explore collection activity, waste composition and compliance across all 29 wards.</p>
        </div>
        <div className="ww-analytics-ward-count">
          <strong>{reportingWards}<span>/29</span></strong>
          <small>Wards reporting</small>
        </div>
      </section>

      <section className="ww-analytics-filters">
        <div>
          <span className="ww-analytics-section-label">REPORT PERIOD</span>
          <h3>Filter analytics</h3>
        </div>
        <div className="ww-analytics-date-fields">
          <Field label="From">
            <input type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} />
          </Field>
          <Field label="To">
            <input type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
          </Field>
          <button type="button" className="ww-analytics-clear" onClick={clearDateFilters} disabled={!startDate && !endDate}>Clear dates</button>
        </div>
      </section>

      {analyticsLoading && <div className="ww-analytics-refresh"><Spinner label="Updating analytics..." /></div>}

      {!analyticsError && analytics && (
        <>
          <section className="ww-analytics-kpis">
            <article className="ww-analytics-kpi">
              <span className="ww-analytics-kpi-icon">▤</span>
              <span className="ww-analytics-kpi-label">Reviewed collections</span>
              <strong>{totalReviewed.toLocaleString()}</strong>
              <small>Completed reviews in this period</small>
            </article>
            <article className="ww-analytics-kpi">
              <span className="ww-analytics-kpi-icon yellow">✓</span>
              <span className="ww-analytics-kpi-label">Compliance rate</span>
              <strong>{summary.compliance_rate == null ? "—" : `${summary.compliance_rate}%`}</strong>
              <small>{compliant} compliant collections</small>
            </article>
            <article className="ww-analytics-kpi">
              <span className="ww-analytics-kpi-icon red">!</span>
              <span className="ww-analytics-kpi-label">Non-compliant</span>
              <strong>{nonCompliant.toLocaleString()}</strong>
              <small>Collections requiring improvement</small>
            </article>
            <article className="ww-analytics-kpi">
              <span className="ww-analytics-kpi-icon">⚖</span>
              <span className="ww-analytics-kpi-label">Total collected</span>
              <strong>{Number(summary.total_weight_kg || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}<em> kg</em></strong>
              <small>Total weight from reviewed collections</small>
            </article>
          </section>

          <section className="ww-analytics-main-grid">
            <article className="ww-analytics-card ww-analytics-trend-card">
              <div className="ww-analytics-card-heading">
                <div>
                  <span className="ww-analytics-section-label">ACTIVITY OVER TIME</span>
                  <h3>Collection trends</h3>
                  <p>Daily totals within the selected period.</p>
                </div>
                <div className="ww-analytics-toggle">
                  <button type="button" className={trendMetric === "collections" ? "active" : ""} onClick={() => setTrendMetric("collections")}>Collections</button>
                  <button type="button" className={trendMetric === "weight" ? "active" : ""} onClick={() => setTrendMetric("weight")}>Weight (kg)</button>
                </div>
              </div>
              {trends.length ? (
                <ResponsiveContainer width="100%" height={285}>
                  <LineChart data={trends} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
                    <CartesianGrid stroke="#e7ece7" strokeDasharray="4 4" vertical={false} />
                    <XAxis dataKey="date" tick={{ fill: "#64736a", fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={25} />
                    <YAxis allowDecimals={false} tick={{ fill: "#64736a", fontSize: 11 }} tickLine={false} axisLine={false} width={42} />
                    <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #dce5dc" }} />
                    <Line type="monotone" dataKey={trendMetric === "collections" ? "collections" : "weight_kg"} name={trendMetric === "collections" ? "Collections" : "Weight (kg)"} stroke={trendMetric === "collections" ? GREEN : "#bd9410"} strokeWidth={3} dot={false} activeDot={{ r: 5, strokeWidth: 0 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : <EmptyState title="No trend data for this period">Collection trends will appear when reviewed collections are recorded.</EmptyState>}
            </article>

            <article className="ww-analytics-card ww-analytics-compliance-card">
              <div className="ww-analytics-card-heading">
                <div>
                  <span className="ww-analytics-section-label">REVIEW RESULTS</span>
                  <h3>Compliance breakdown</h3>
                  <p>Compliance rate = compliant ÷ all reviewed collections.</p>
                </div>
              </div>
              {totalReviewed ? (
                <>
                  <div className="ww-analytics-donut-wrap">
                    <ResponsiveContainer width="100%" height={205}>
                      <PieChart>
                        <Pie data={complianceData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={83} paddingAngle={3} stroke="none">
                          {complianceData.map((item) => <Cell key={item.name} fill={item.color} />)}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="ww-analytics-donut-label">
                      <strong>{summary.compliance_rate ?? 0}%</strong>
                      <small>compliance</small>
                    </div>
                  </div>
                  <div className="ww-analytics-legend">
                    <div><span className="ww-analytics-legend-dot compliant" /><span>Compliant</span><strong>{compliant} <small>({Math.round(compliant / totalReviewed * 100)}%)</small></strong></div>
                    <div><span className="ww-analytics-legend-dot noncompliant" /><span>Non-compliant</span><strong>{nonCompliant} <small>({Math.round(nonCompliant / totalReviewed * 100)}%)</small></strong></div>
                  </div>
                </>
              ) : <EmptyState title="No reviewed collections">Compliance results will appear after reviews are completed.</EmptyState>}
            </article>
          </section>

          <section className="ww-analytics-card ww-analytics-category-card">
            <div className="ww-analytics-card-heading">
              <div>
                <span className="ww-analytics-section-label">WASTE COMPOSITION</span>
                <h3>Collected waste by category</h3>
                <p>Weight is calculated from recorded category entries. Historical records without category weights are excluded.</p>
              </div>
            </div>
            {categories.length ? (
              <ResponsiveContainer width="100%" height={Math.max(300, categories.length * 43)}>
                <BarChart data={categories} layout="vertical" margin={{ top: 8, right: 25, left: 12, bottom: 8 }}>
                  <CartesianGrid stroke="#e7ece7" strokeDasharray="4 4" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#64736a", fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis type="category" dataKey="category" width={150} tick={{ fill: "#263b2f", fontSize: 11, fontWeight: 600 }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(value) => [`${Number(value).toFixed(2)} kg`, "Weight"]} />
                  <Bar dataKey="weight_kg" name="Weight" radius={[0, 7, 7, 0]} barSize={19}>
                    {categories.map((item, index) => <Cell key={item.category} fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState title="No category weights recorded">Category statistics will appear as collectors submit collections with individual category weights.</EmptyState>}
          </section>

          <section className="ww-analytics-card ww-analytics-ward-card">
            <div className="ww-analytics-card-heading ww-analytics-ward-heading">
              <div>
                <span className="ww-analytics-section-label">WARD COMPARISON</span>
                <h3>Performance across 29 wards</h3>
                <p>All wards are listed, including those with no reviewed collections.</p>
              </div>
              <span className="ww-analytics-total-wards">{wards.length} wards</span>
            </div>
            <div className="ww-analytics-table-tools">
              <input type="search" value={wardSearch} onChange={(e) => setWardSearch(e.target.value)} placeholder="Search ward number..." aria-label="Search ward number" />
              <select value={wardSort} onChange={(e) => setWardSort(e.target.value)} aria-label="Sort wards">
                <option value="ward">Sort: Ward number</option>
                <option value="collections">Most collections</option>
                <option value="weight">Highest weight</option>
                <option value="compliance">Highest compliance</option>
              </select>
            </div>
            <TableScroll>
              <table className="data-table ww-analytics-table">
                <thead><tr><th>Ward</th><th>Collections</th><th>Weight (kg)</th><th>Compliant</th><th>Non-compliant</th><th>Compliance rate</th></tr></thead>
                <tbody>
                  {filteredWards.map((ward) => (
                    <tr key={ward.ward_number}>
                      <td><strong>Ward {ward.ward_number}</strong></td>
                      <td>{ward.total}</td>
                      <td>{Number(ward.total_weight_kg || 0).toFixed(2)}</td>
                      <td><span className="ww-analytics-number-good">{ward.compliant}</span></td>
                      <td><span className="ww-analytics-number-bad">{ward.non_compliant}</span></td>
                      <td>
                        {ward.compliance_rate == null ? <span className="ww-analytics-no-data">No reviews</span> : (
                          <div className="ww-analytics-rate">
                            <div className="ww-analytics-rate-track"><span style={{ width: `${ward.compliance_rate}%` }} /></div>
                            <strong>{ward.compliance_rate}%</strong>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!filteredWards.length && <tr><td colSpan="6" className="ww-analytics-no-results">No matching wards.</td></tr>}
                </tbody>
              </table>
            </TableScroll>
          </section>
        </>
      )}

      {myRoutes.length > 0 && (
        <div className="card mt">
          <div className="card-header"><span className="eyebrow">My assigned routes today</span></div>
          <Alert kind="error">{broadcastError}</Alert>
          {myRoutes.map((r) => (
            <div key={r.id} className="route-item">
              <div className="route-item-head"><p className="list-item-title">Ward {r.ward_number}</p><StatusPill status={r.status} /></div>
              {ACTIVE_STATUSES.includes(r.status) && (
                <div className="actions actions-stack mt-sm">
                  <button className={broadcastingIds[r.id] ? "btn btn-accent" : "btn btn-primary"} onClick={() => broadcastingIds[r.id] ? stopBroadcasting(r.id) : startBroadcasting(r.id)}>
                    {broadcastingIds[r.id] ? "Stop broadcasting location" : "Start broadcasting location"}
                  </button>
                </div>
              )}
              {r.is_sharing_location && r.current_lat != null && r.current_lng != null && (
                <div className="route-map"><LiveTruckMap lat={r.current_lat} lng={r.current_lng} label={`Ward ${r.ward_number}`} /></div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="card mt">
        <div className="card-header"><span className="eyebrow">Assign today's route</span></div>
        <form onSubmit={handleAssignRoute} className="assign-form">
          <Field label="Ward number">
            <input value={wardInput} onChange={(e) => setWardInput(e.target.value)} placeholder="1 to 29" type="number" min="1" max="29" />
          </Field>
          <Field label="Collector">
            <select value={collectorInput} onChange={(e) => setCollectorInput(e.target.value)}>
              <option value="">Select collector</option>
              {staffList.map((s) => <option key={s.id} value={s.id}>{s.username}</option>)}
            </select>
          </Field>
          <button type="submit" className="btn btn-primary">Assign</button>
        </form>
        <Alert kind="error">{routeError}</Alert>
      </div>

      <div className="card mt">
        <div className="card-header"><span className="eyebrow">Today's routes</span></div>
        {routes.length === 0 && <EmptyState title="No routes assigned today">Assign a collector to a ward above.</EmptyState>}
        {routes.map((r) => (
          <div key={r.id} className="route-item">
            <div className="route-item-head">
              <div className="list-item-main">
                <p className="list-item-title">Ward {r.ward_number} · {r.collector_username}</p>
                <p className="list-item-meta">{r.last_location_update ? `Last update ${new Date(r.last_location_update).toLocaleTimeString()}` : "No location yet"}</p>
              </div>
              <StatusPill status={r.status} />
            </div>
            {ACTIVE_STATUSES.includes(r.status) && (
              <div className="actions actions-stack mt-sm">
                {r.status === "assigned" && <button className="btn btn-outline btn-sm" onClick={() => handleStatusChange(r.id, "in_progress")}>Start</button>}
                {r.status === "in_progress" && <button className="btn btn-primary btn-sm" onClick={() => handleStatusChange(r.id, "completed")}>Complete</button>}
                <button className="btn btn-accent btn-sm" onClick={() => handleStatusChange(r.id, "missed")}>Mark missed</button>
              </div>
            )}
            {r.current_lat != null && r.current_lng != null && (
              <div className="route-map"><LiveTruckMap lat={r.current_lat} lng={r.current_lng} label={`${r.collector_username} · Ward ${r.ward_number}`} /></div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default WardDashboard;

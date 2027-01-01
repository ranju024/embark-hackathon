
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getMyHousehold, getHouseholds } from "../api/households";
import QrImage from "../components/QrImage";
import { getMyPoints } from "../api/rewards";
import { getMyRoutes } from "../api/collectorRoutes";
import LiveTruckMap from "../components/LiveTruckMap";
import Icon from "../components/Icon";
import { Alert, EmptyState, Spinner } from "../components/ui";
import { isLoggedIn } from "../auth";

const TIER_CLASS = {
  Bronze: "tier-bronze",
  Silver: "tier-silver",
  Gold: "tier-gold",
  "Eco Champion": "tier-eco-champion",
};

const ROUTE_POLL_INTERVAL_MS = 15000;
const HISTORY_PREVIEW = 8;
const WARD_NUMBERS = Array.from({ length: 29 }, (_, i) => i + 1);

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function formatPickupCountdown(nextPickup) {
  if (!nextPickup) return "No pickup schedule set for your ward yet.";

  const pickupDate = new Date(`${nextPickup.date}T${nextPickup.time}`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const pickupDay = new Date(pickupDate);
  pickupDay.setHours(0, 0, 0, 0);

  const dayDiff = Math.round(
    (pickupDay - today) / (1000 * 60 * 60 * 24)
  );
  const dayLabel = pickupDate.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const timeLabel = pickupDate.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  let when;
  if (dayDiff === 0) when = "Today";
  else if (dayDiff === 1) when = "Tomorrow";
  else when = dayLabel;

  let text = `Next pickup: ${when} · ${timeLabel}`;
  if (nextPickup.is_delayed) {
    text += ` (delayed${nextPickup.reason ? " — " + nextPickup.reason : ""})`;
  }
  return text;
}

function pointsEntryLabel(entry) {
  if (entry.redemption) return "Reward redeemed";
  return entry.points > 0
    ? "Compliant waste check"
    : "Non-compliant waste check";
}

function BadgeAndProgress({ badgeInfo }) {
  if (!badgeInfo) return null;
  const tierClass = TIER_CLASS[badgeInfo.tier] || "tier-bronze";

  return (
    <div className="banner-panel">
      <span className={`badge-pill ${tierClass}`}>
        {badgeInfo.tier}
      </span>
      <div className="progress-track">
        <div
          className={`progress-fill ${tierClass}`}
          style={{ width: `${badgeInfo.progress_percent}%` }}
        />
      </div>
      <small style={{ opacity: 0.85 }}>
        {badgeInfo.next_tier
          ? `${badgeInfo.points_to_next_tier} points to ${badgeInfo.next_tier}`
          : "Highest tier reached"}
      </small>
    </div>
  );
}

function HouseholdQrModal({ household, onClose }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="household-qr-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="household-qr-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="household-qr-title"
      >
        <div className="household-qr-modal-head">
          <div>
            <span className="household-qr-kicker">HOUSEHOLD QR</span>
            <h3 id="household-qr-title">QR code</h3>
          </div>
          <button
            type="button"
            className="household-modal-close"
            onClick={onClose}
            aria-label="Close QR preview"
          >
            <Icon name="x" size={20} />
          </button>
        </div>

        <div className="household-qr-image">
          <QrImage
            householdId={household.id}
            alt={`QR code for Ward ${household.ward_number}, House ${household.house_number}`}
          />
        </div>

        <div className="household-qr-details">
          <div>
            <span>Ward number</span>
            <strong>{household.ward_number}</strong>
          </div>
          <div>
            <span>House number</span>
            <strong>{household.house_number}</strong>
          </div>
          <div>
            <span>Owner name</span>
            <strong>{household.owner_name}</strong>
          </div>
          <div>
            <span>Contact</span>
            <strong>{household.phone_number || "Not provided"}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}

function Households({ isStaff }) {
  const [myHousehold, setMyHousehold] = useState(null);
  const [allHouseholds, setAllHouseholds] = useState([]);
  const [points, setPoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeRoute, setActiveRoute] = useState(null);

  const [ownerQuery, setOwnerQuery] = useState("");
  const [lookupWard, setLookupWard] = useState("");
  const [lookupHouse, setLookupHouse] = useState("");
  const [appliedWard, setAppliedWard] = useState("");
  const [appliedHouse, setAppliedHouse] = useState("");
  const [selectedQr, setSelectedQr] = useState(null);

  const [showAllHistory, setShowAllHistory] = useState(false);
  const pollRef = useRef(null);

  const loadData = async () => {
    setLoading(true);
    setLoadError("");

    try {
      if (isStaff) {
        setAllHouseholds(await getHouseholds());
      } else {
        const household = await getMyHousehold();
        setMyHousehold(household);
        if (household) setPoints(await getMyPoints());
      }
    } catch (e) {
      console.error(e);
      setLoadError("Couldn't load your household. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  };

  const pollActiveRoute = async () => {
    try {
      setActiveRoute(await getMyRoutes());
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    if (isLoggedIn()) loadData();
    else setLoading(false);
  }, [isStaff]);

  useEffect(() => {
    if (!isLoggedIn() || isStaff) return undefined;

    pollActiveRoute();
    pollRef.current = setInterval(
      pollActiveRoute,
      ROUTE_POLL_INTERVAL_MS
    );

    return () => clearInterval(pollRef.current);
  }, [isStaff]);

  const filteredHouseholds = useMemo(() => {
    const q = ownerQuery.trim().toLowerCase();

    return allHouseholds.filter((household) => {
      const matchesText =
        !q ||
        `${household.owner_name || ""} ${household.phone_number || ""}`
          .toLowerCase()
          .includes(q);

      const matchesWard =
        !appliedWard ||
        String(household.ward_number) === appliedWard;

      const matchesHouse =
        !appliedHouse ||
        String(household.house_number).toLowerCase() ===
          appliedHouse.toLowerCase();

      return matchesText && matchesWard && matchesHouse;
    });
  }, [
    allHouseholds,
    ownerQuery,
    appliedWard,
    appliedHouse,
  ]);

  const handleWardLookup = (event) => {
    event.preventDefault();
    setAppliedWard(lookupWard);
    setAppliedHouse(lookupHouse.trim());
  };

  const clearWardLookup = () => {
    setLookupWard("");
    setLookupHouse("");
    setAppliedWard("");
    setAppliedHouse("");
  };

  const sortedPoints = useMemo(
    () =>
      [...points].sort(
        (a, b) =>
          new Date(b.created_at) - new Date(a.created_at)
      ),
    [points]
  );

  if (!isLoggedIn()) {
    return (
      <div className="page-container">
        <EmptyState
          icon="users"
          title="Log in to see your household"
          action={
            <Link to="/login" className="btn btn-primary">
              Log in
            </Link>
          }
        >
          Your dashboard, points and QR code live here.
        </EmptyState>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="page-container">
        <Spinner />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page-container">
        <Alert kind="error">{loadError}</Alert>
      </div>
    );
  }

  /* ------------------------------------------------------------ staff */

  if (isStaff) {
    return (
      <div className="page-container household-admin-page">
        <header className="household-admin-header">
          <div>
            <span className="household-admin-kicker">
              WASTE WARRIORS ADMIN
            </span>
            <h1>Registered households</h1>
            <p>Find all registered households in the city</p>
          </div>

          <div className="household-admin-count">
            <strong>{allHouseholds.length}</strong>
            <span>REGISTERED</span>
          </div>
        </header>

        <div className="household-admin-layout">
          <section className="household-directory-main">
            <div className="household-directory-heading">
              <h2>Household records</h2>
              <span>
                {filteredHouseholds.length} of {allHouseholds.length}
              </span>
            </div>

            <label
              className="household-search"
              htmlFor="household-owner-search"
            >
              <span className="household-search-icon">
                <svg
                  viewBox="0 0 24 24"
                  width="21"
                  height="21"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4" />
                </svg>
              </span>
              <input
                id="household-owner-search"
                type="search"
                value={ownerQuery}
                onChange={(event) => setOwnerQuery(event.target.value)}
                placeholder="Search owner name or contact"
              />
            </label>

            <div className="household-table-shell">
              {filteredHouseholds.length === 0 ? (
                <div className="household-no-results">
                  <Icon name="users" size={30} />
                  <h3>No households found</h3>
                  <p>
                    {allHouseholds.length === 0
                      ? "Nobody has registered yet."
                      : "Try changing your search or ward selection."}
                  </p>
                </div>
              ) : (
                <div className="household-table-scroll">
                  <table className="household-table">
                    <thead>
                      <tr>
                        <th>Ward No.</th>
                        <th>House No.</th>
                        <th>Owner Name</th>
                        <th>Contact</th>
                        <th>QR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredHouseholds.map((household) => (
                        <tr key={household.id}>
                          <td>{household.ward_number}</td>
                          <td>{household.house_number}</td>
                          <td className="household-owner-cell">
                            {household.owner_name}
                          </td>
                          <td>
                            {household.phone_number || "Not provided"}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="household-qr-button"
                              onClick={() => setSelectedQr(household)}
                            >
                              View QR
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="household-table-footer">
                Showing {filteredHouseholds.length} household
                {filteredHouseholds.length === 1 ? "" : "s"}
              </div>
            </div>
          </section>

          <aside className="household-lookup-panel">
            <p className="household-lookup-instruction">
              Select a ward to find a household by its house number.
            </p>

            <form onSubmit={handleWardLookup}>
              <label htmlFor="household-ward-select">
                Ward number
              </label>
              <select
                id="household-ward-select"
                value={lookupWard}
                onChange={(event) => setLookupWard(event.target.value)}
                required
              >
                <option value="">Select ward</option>
                {WARD_NUMBERS.map((ward) => (
                  <option key={ward} value={String(ward)}>
                    Ward {ward}
                  </option>
                ))}
              </select>

              <label htmlFor="household-house-number">
                House number
              </label>
              <input
                id="household-house-number"
                type="text"
                value={lookupHouse}
                onChange={(event) => setLookupHouse(event.target.value)}
                placeholder="Enter house number"
              />

              <button type="submit" className="household-lookup-button">
                Find household
                <span aria-hidden="true">→</span>
              </button>

              {(appliedWard || appliedHouse) && (
                <button
                  type="button"
                  className="household-clear-button"
                  onClick={clearWardLookup}
                >
                  Clear address filter
                </button>
              )}
            </form>

            {appliedWard && (
              <div className="household-active-filter">
                Showing Ward {appliedWard}
                {appliedHouse ? ` · House ${appliedHouse}` : ""}
              </div>
            )}
          </aside>
        </div>

        {selectedQr && (
          <HouseholdQrModal
            household={selectedQr}
            onClose={() => setSelectedQr(null)}
          />
        )}
      </div>
    );
  }

  /* --------------------------------------------------------- resident */

  if (!myHousehold) {
    return (
      <div className="page-container">
        <div className="card">
          <EmptyState
            icon="home"
            title="Join Waste Warrior"
            action={
              <Link to="/onboarding" className="btn btn-primary">
                Start registration
              </Link>
            }
          >
            Register your household to get your QR code and start earning GreenPoints.
          </EmptyState>
        </div>
      </div>
    );
  }

  const complianceEntries = points.filter(
    (p) => p.compliance_check != null
  );
  const compliantCount = complianceEntries.filter(
    (p) => p.points > 0
  ).length;
  const complianceRate =
    complianceEntries.length > 0
      ? Math.round(
          (compliantCount / complianceEntries.length) * 100
        )
      : null;

  const totalPoints =
    myHousehold.badge_info?.total_points ??
    points.reduce((sum, entry) => sum + entry.points, 0);

  const visibleHistory = showAllHistory
    ? sortedPoints
    : sortedPoints.slice(0, HISTORY_PREVIEW);

  return (
    <div className="page-container">
      <section className="header-banner">
        <span className="eyebrow">{greeting()}</span>
        <h2>{myHousehold.owner_name}</h2>
        <p style={{ marginBottom: 0 }}>
          H.No {myHousehold.house_number} · Ward {myHousehold.ward_number}
        </p>

        <div className="banner-stats">
          <div className="stat-pill">
            <span className="stat-value">{totalPoints}</span>
            <span className="stat-label">GreenPoints</span>
          </div>
          {complianceRate !== null && (
            <div className="stat-pill">
              <span className="stat-value">{complianceRate}%</span>
              <span className="stat-label">Compliance rate</span>
            </div>
          )}
        </div>

        <BadgeAndProgress badgeInfo={myHousehold.badge_info} />

        <p
          className={`pickup-countdown ${
            myHousehold.next_pickup?.is_delayed ? "is-delayed" : ""
          }`}
        >
          <Icon name="calendar" size={16} />
          {formatPickupCountdown(myHousehold.next_pickup)}
        </p>
      </section>

      {activeRoute && (
        <div className="card mb">
          <div className="card-header">
            <span className="eyebrow">Collector on the way</span>
          </div>
          {activeRoute.current_lat && activeRoute.current_lng ? (
            <LiveTruckMap
              lat={activeRoute.current_lat}
              lng={activeRoute.current_lng}
              label="Your collector"
            />
          ) : (
            <p className="muted" style={{ marginBottom: 0 }}>
              Your collector has started their route. Waiting for their first location update.
            </p>
          )}
        </div>
      )}

      <div className="dashboard-grid">
        <div className="card">
          <div className="card-header">
            <span className="eyebrow">Points history</span>
            {sortedPoints.length > 0 && (
              <span className="muted">{sortedPoints.length} entries</span>
            )}
          </div>

          {sortedPoints.length === 0 ? (
            <EmptyState icon="star" title="No activity yet">
              Your points will appear here after your first waste check.
            </EmptyState>
          ) : (
            <>
              {visibleHistory.map((p) => (
                <div key={p.id} className="list-item">
                  <div className="list-item-main">
                    <p className="list-item-title">
                      {pointsEntryLabel(p)}
                    </p>
                    <p className="list-item-meta">
                      {new Date(p.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <span
                    className={
                      p.points > 0
                        ? "pill pill-success"
                        : "pill pill-warning"
                    }
                  >
                    {p.points > 0 ? "+" : ""}
                    {p.points} pts
                  </span>
                </div>
              ))}
              {sortedPoints.length > HISTORY_PREVIEW && (
                <div className="actions mt">
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={() => setShowAllHistory((v) => !v)}
                  >
                    {showAllHistory
                      ? "Show fewer"
                      : `Show all ${sortedPoints.length}`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        <div className="stack-lg">
          <div className="card qr-card">
            <div className="card-header">
              <span className="eyebrow">Your household QR</span>
            </div>
            <QrImage
              className="qr-img"
              householdId={myHousehold.id}
              alt="Your household QR code"
            />
            <p className="muted mt-sm" style={{ marginBottom: 0 }}>
              Show this to your collector at pickup.
            </p>
          </div>

          <div className="card">
            <div className="card-header">
              <span className="eyebrow">Quick links</span>
            </div>
            <div className="actions">
              <Link to="/services" className="btn btn-outline btn-sm">
                My perks
              </Link>
              <Link to="/rewards" className="btn btn-outline btn-sm">
                Rewards
              </Link>
              <Link to="/complaints" className="btn btn-outline btn-sm">
                Complaints
              </Link>
              <Link to="/subscriptions" className="btn btn-outline btn-sm">
                Plans
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Households;

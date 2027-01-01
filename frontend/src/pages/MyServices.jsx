import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  getServicePreferences, updateServicePreferences,
  getBulkPickups, requestBulkPickup, cancelBulkPickup,
} from "../api/premium";
import { Alert, Spinner, EmptyState, StatusPill, Field } from "../components/ui";
import { localIso, todayIso, formatDate } from "../lib/dates";
import { formatApiError } from "../lib/errors";

const WINDOW_OPTIONS = [
  ["", "No preference"],
  ["morning", "Morning (6–10 AM)"],
  ["midday", "Midday (10 AM–2 PM)"],
  ["afternoon", "Afternoon (2–6 PM)"],
];

function PerkRow({ unlocked, title, children }) {
  return (
    <div className="services-perk-row">
      <div className="services-perk-info">
        <strong>{title}</strong>
        <span>{children}</span>
      </div>
      <span className={`services-perk-status ${unlocked ? "included" : "not-included"}`}>
        {unlocked ? "Included" : "Not in plan"}
      </span>
    </div>
  );
}

function MyServices() {
  const [prefs, setPrefs] = useState(null);
  const [features, setFeatures] = useState(null);
  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [noHousehold, setNoHousehold] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [prefMessage, setPrefMessage] = useState("");
  const [prefError, setPrefError] = useState("");
  const [pickupDate, setPickupDate] = useState("");
  const [description, setDescription] = useState("");
  const [pickupMessage, setPickupMessage] = useState("");
  const [pickupError, setPickupError] = useState("");
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [bookingPickup, setBookingPickup] = useState(false);

  const today = todayIso();
  const tomorrow = (() => {
    const t = new Date();
    t.setDate(t.getDate() + 1);
    return localIso(t);
  })();

  const load = async () => {
    try {
      const [prefData, pickupData] = await Promise.all([getServicePreferences(), getBulkPickups()]);
      setPrefs({ priority_window: prefData.priority_window, compost_pickup: prefData.compost_pickup });
      setFeatures(prefData.features);
      setPickups(pickupData);
    } catch (err) {
      if (err.response?.status === 400) setNoHousehold(true);
      else setLoadError("Couldn't load your plan perks. Please refresh the page.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleSavePrefs = async () => {
    setPrefMessage("");
    setPrefError("");
    setSavingPrefs(true);
    try {
      const data = await updateServicePreferences(prefs.priority_window, prefs.compost_pickup);
      setPrefs({ priority_window: data.priority_window, compost_pickup: data.compost_pickup });
      setFeatures(data.features);
      setPrefMessage("Your preferences have been saved.");
    } catch (err) {
      setPrefError(formatApiError(err, "Could not save preferences."));
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRequestPickup = async (e) => {
    e.preventDefault();
    setPickupMessage("");
    setPickupError("");
    setBookingPickup(true);
    try {
      await requestBulkPickup(pickupDate, description);
      setPickupMessage("Bulk pickup scheduled. One credit was used.");
      setPickupDate("");
      setDescription("");
      await load();
    } catch (err) {
      setPickupError(formatApiError(err, "Could not schedule the pickup."));
    } finally {
      setBookingPickup(false);
    }
  };

  const handleCancel = async (id) => {
    setPickupMessage("");
    setPickupError("");
    try {
      await cancelBulkPickup(id);
      setPickupMessage("Pickup cancelled and your credit was refunded.");
      await load();
    } catch (err) {
      setPickupError(formatApiError(err, "Could not cancel the pickup."));
    }
  };

  if (loading) return <div className="page-container"><Spinner /></div>;
  if (loadError) return <div className="page-container"><Alert kind="error">{loadError}</Alert></div>;

  if (noHousehold) {
    return (
      <div className="page-container">
        <div className="card">
          <EmptyState
            title="Register your household first"
            action={<Link to="/onboarding" className="btn btn-primary mt-sm">Start registration</Link>}
          >
            You need a registered household to use plan perks.
          </EmptyState>
        </div>
      </div>
    );
  }

  const noPerks = !features.assisted_segregation && !features.priority_pickup && !features.compost_addon && !features.monthly_compliance_report && features.bulk_credits_remaining === 0;

  return (
    <div className="page-container services-page">
      <section className="services-hero">
        <div className="services-hero-content">
          <span className="services-kicker">YOUR HOUSEHOLD SERVICES</span>
          <h1>More from your {features.plan_name || "Free"} plan.</h1>
          <p>Manage your pickup preferences and make use of your available services.</p>
          <Link to="/subscriptions" className="services-hero-link">Explore plans<span>→</span></Link>
        </div>
      </section>

      {noPerks && (
        <section className="services-free-plan">
          <div>
            <strong>You're currently on the free plan.</strong>
            <p>Paid plans unlock additional household services and pickup benefits.</p>
          </div>
          <Link to="/subscriptions" className="btn btn-primary">See plans</Link>
        </section>
      )}

      <section className="services-benefits">
        <div className="services-section-heading">
          <div>
            <span className="services-kicker">YOUR PLAN</span>
            <h2>What's included</h2>
          </div>
        </div>
        <div className="services-perks-list">
          <PerkRow unlocked={features.assisted_segregation} title="Assisted segregation">
            Collectors help sort your waste. Compliant checks earn 5 points.
          </PerkRow>
          <PerkRow unlocked={features.priority_pickup} title="Priority pickup">
            Choose a preferred time window on your ward's pickup day.
          </PerkRow>
          <PerkRow unlocked={features.compost_addon} title="Compost pickup">
            Weekly collection for your organic waste.
          </PerkRow>
          <PerkRow unlocked={features.bulk_credits_remaining > 0} title="Bulk pickup credits">
            {features.bulk_credits_remaining > 0
              ? `${features.bulk_credits_remaining} credit${features.bulk_credits_remaining === 1 ? "" : "s"} remaining.`
              : "One-off collection for large items and renovation waste."}
          </PerkRow>
          <PerkRow unlocked={features.monthly_compliance_report} title="Monthly compliance report">
            {features.monthly_compliance_report
              ? <Link to="/report">View your monthly report</Link>
              : "A printable summary of your month's waste checks."}
          </PerkRow>
        </div>
      </section>

      <section className="services-preferences">
        <div className="services-section-heading">
          <div>
            <span className="services-kicker">COLLECTION SETTINGS</span>
            <h2>Pickup preferences</h2>
            <p>Set how you'd like your household's waste to be collected.</p>
          </div>
          <span className="services-heading-mark">01</span>
        </div>

        <div className="services-preference-fields">
          <Field label="Preferred pickup window" hint={!features.priority_pickup ? "Available with a priority pickup plan." : "Choose a time that works for your household."}>
            <select
              value={prefs.priority_window}
              disabled={!features.priority_pickup && !prefs.priority_window}
              onChange={(e) => setPrefs({ ...prefs, priority_window: e.target.value })}
            >
              {WINDOW_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </Field>

          <div className="services-compost-option">
            <label className={`check-row${!features.compost_addon && !prefs.compost_pickup ? " is-disabled" : ""}`}>
              <input
                type="checkbox"
                checked={prefs.compost_pickup}
                disabled={!features.compost_addon && !prefs.compost_pickup}
                onChange={(e) => setPrefs({ ...prefs, compost_pickup: e.target.checked })}
              />
              <span>
                <strong>Weekly compost pickup</strong>
                <small>Include organic waste in a separate weekly collection.</small>
              </span>
            </label>
            {!features.compost_addon && <span className="field-hint">Available with the compost add-on.</span>}
          </div>
        </div>

        <div className="services-save-row">
          <Alert kind="success">{prefMessage}</Alert>
          <Alert kind="error">{prefError}</Alert>
          <button className="btn btn-primary" onClick={handleSavePrefs} disabled={savingPrefs}>
            {savingPrefs ? "Saving..." : "Save preferences"}
          </button>
        </div>
      </section>

      <section className="services-bulk-section">
        <div className="services-bulk-intro">
          <span className="services-kicker">LARGE WASTE COLLECTION</span>
          <h2>Need a bulk pickup?</h2>
          <p>Arrange collection for items such as old furniture or renovation debris.</p>
          <div className="services-credit-count">
            <strong>{features.bulk_credits_remaining}</strong>
            <span>credits available</span>
          </div>
        </div>

        <div className="services-bulk-form-wrap">
          {features.bulk_credits_remaining > 0 ? (
            <form onSubmit={handleRequestPickup} className="services-bulk-form">
              <Field label="Pickup date">
                <input type="date" value={pickupDate} min={tomorrow} onChange={(e) => setPickupDate(e.target.value)} required />
              </Field>
              <Field label="What should we collect?">
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. old sofa, renovation debris"
                  maxLength={300}
                  required
                />
              </Field>
              <button type="submit" className="services-book-button" disabled={bookingPickup}>
                {bookingPickup ? "Scheduling..." : "Schedule bulk pickup"} <span>↗</span>
              </button>
            </form>
          ) : (
            <div className="services-no-credits">
              <p>You don't have any bulk pickup credits available right now.</p>
              <Link to="/subscriptions">View plans with bulk pickup credits ↗</Link>
            </div>
          )}
          <Alert kind="success">{pickupMessage}</Alert>
          <Alert kind="error">{pickupError}</Alert>
        </div>
      </section>

      <section className="services-history">
        <div className="services-section-heading">
          <div>
            <span className="services-kicker">YOUR BOOKINGS</span>
            <h2>Bulk pickup requests</h2>
          </div>
          {pickups.length > 0 && <span className="services-booking-count">{pickups.length} requests</span>}
        </div>

        {pickups.length === 0 ? (
          <div className="services-empty-bookings">
            <strong>No bulk pickups booked yet.</strong>
            <p>Your scheduled collections will appear here.</p>
          </div>
        ) : (
          <div className="services-booking-list">
            {pickups.map((pickup) => (
              <div key={pickup.id} className="services-booking-row">
                <div className="services-booking-date">
                  <strong>{new Date(`${pickup.pickup_date}T00:00:00`).getDate()}</strong>
                  <span>{new Date(`${pickup.pickup_date}T00:00:00`).toLocaleDateString(undefined, { month: "short" })}</span>
                </div>
                <div className="services-booking-info">
                  <strong>{formatDate(pickup.pickup_date)}</strong>
                  <span>{pickup.description}</span>
                </div>
                <StatusPill status={pickup.status} />
                {pickup.status === "scheduled" && pickup.pickup_date > today && (
                  <button className="services-cancel-button" onClick={() => handleCancel(pickup.id)}>Cancel</button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default MyServices;
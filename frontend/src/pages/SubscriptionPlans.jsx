import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getSubscriptionPlans, getMySubscription, subscribeToPlan, redirectToEsewa } from "../api/subscriptions";
import { isLoggedIn } from "../auth";
import { Alert, Spinner } from "../components/ui";
import { formatApiError } from "../lib/errors";

const FEATURE_LABELS = [
  ["assisted_segregation", "Collectors segregate your waste for you"],
  ["priority_pickup", "Priority pickup slot"],
  ["compost_addon", "Compost pickup add-on"],
  ["bulk_pickup_credits_per_month", "Bulk/special pickup credits"],
  ["monthly_compliance_report", "Monthly compliance report"],
];

function PlanFeatureList({ plan }) {
  return (
    <ul className="subscription-feature-list">
      {FEATURE_LABELS.map(([key, label]) => {
        const value = plan[key];
        if (!value) return null;
        return (
          <li key={key}>
            {key === "bulk_pickup_credits_per_month" ? `${label} (${value}/mo)` : label}
          </li>
        );
      })}
    </ul>
  );
}

function SubscriptionPlans() {
  const navigate = useNavigate();
  const [plans, setPlans] = useState([]);
  const [mySubscription, setMySubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [subscribingId, setSubscribingId] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const plansData = await getSubscriptionPlans();
        setPlans(plansData);
        if (isLoggedIn()) {
          const sub = await getMySubscription();
          setMySubscription(sub);
        }
      } catch (e) {
        console.error(e);
        setError("Could not load subscription plans. Please refresh.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const handleSubscribe = async (planId) => {
    if (!isLoggedIn()) {
      navigate("/login");
      return;
    }
    setError("");
    setSubscribingId(planId);
    try {
      const { esewa_form_url, form_fields } = await subscribeToPlan(planId);
      redirectToEsewa(esewa_form_url, form_fields);
    } catch (err) {
      setError(formatApiError(err, "Could not start subscription."));
      setSubscribingId(null);
    }
  };

  if (loading) {
    return <div className="page-container"><Spinner label="Loading plans..." /></div>;
  }

  const active = mySubscription?.status === "active" ? mySubscription : null;
  const locked = active && !active.can_renew;
  const currentPlanName = active?.plan?.name?.replace(/\s*plan$/i, "") || "Free";

  const buttonLabel = (plan) => {
    if (subscribingId === plan.id) return "Redirecting to eSewa...";
    if (active && active.plan.id === plan.id) return locked ? "Current plan" : "Renew with eSewa";
    if (locked) return "Available near the end of your period";
    return "Subscribe with eSewa";
  };

  return (
    <div className="page-container subscription-page">
      <section className="subscription-hero">
        <div className="subscription-hero-content">
          <h1>Choose the best subscription plan according to your needs</h1>
          <a className="subscription-explore-btn" href="#subscription-plans">
            Explore plans <span>↓</span>
          </a>
        </div>
      </section>

      {active && (
        <section className="subscription-current">
          <h2>Your current plan</h2>
          <div className="subscription-current-card">
            <h3>{active.plan.name}</h3>
            <p>
              {active.days_remaining} days remaining until your {currentPlanName} plan expires.
            </p>
            {active.can_renew && (
              <Alert kind="warning">
                Your plan ends soon. Renew now and the new period starts when this one ends.
              </Alert>
            )}
          </div>
        </section>
      )}

      {mySubscription?.status === "expired" && (
        <div className="subscription-expired-notice">
          <div>
            <span className="subscription-notice-label">PLAN EXPIRED</span>
            <h3>Your {mySubscription.plan.name} plan has expired.</h3>
            <p>Choose a plan below to continue enjoying the extra benefits.</p>
          </div>
          <a href="#subscription-plans" className="subscription-notice-link">View plans ↓</a>
        </div>
      )}

      {mySubscription?.status === "payment_failed" && (
        <Alert kind="warning">
          Your last payment attempt failed. Pick a plan below to try again.
        </Alert>
      )}

      <Alert kind="error">{error}</Alert>

      <section className="subscription-plans-section" id="subscription-plans">
        <h2>Choose a plan</h2>
        <div className="subscription-plans-grid">
          {plans.map((plan, index) => {
            const isCurrent = active && active.plan.id === plan.id;
            const isFeatured = index === 1;

            return (
              <article
                key={plan.id}
                className={`subscription-plan-card${isFeatured ? " featured" : ""}${isCurrent ? " current" : ""}`}
              >
                <div className="subscription-plan-content">
                  <h3>{plan.name}</h3>
                  <div className="subscription-price">
                    <strong>Rs. {plan.monthly_price_npr}</strong>
                    <span>/ month</span>
                  </div>
                  <div className="subscription-plan-divider" />
                  <h4>What's included</h4>
                  <PlanFeatureList plan={plan} />
                  {plan.description && <p className="subscription-plan-description">{plan.description}</p>}
                </div>
                <button
                  className="subscription-plan-button"
                  disabled={subscribingId === plan.id || locked}
                  onClick={() => handleSubscribe(plan.id)}
                >
                  {buttonLabel(plan)}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default SubscriptionPlans;
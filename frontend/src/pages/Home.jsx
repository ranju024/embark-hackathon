import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getPublicStats } from "../api/stats";
import { isLoggedIn } from "../auth";
import { Spinner, Stat } from "../components/ui";

const CITY = "Lalitpur Metropolitan City";

const WASTE_TYPES = [
  { kind: "organic", title: "Organic waste", tag: "COMPOST", description: "Waste that can return to the earth.", items: ["Food scraps", "Fruit and vegetable peels", "Tea leaves", "Garden waste"] },
  { kind: "dry", title: "Dry waste", tag: "RECYCLE", description: "Materials that can be reused or recycled.", items: ["Paper and cardboard", "Plastic", "Glass and metal", "Old clothes"] },
  { kind: "special", title: "Special waste", tag: "SEPARATE", description: "Keep these items apart from regular waste.", items: ["Batteries", "Electronics", "Medicines", "Broken glass"] },];

const FEATURES = [
  { kind: "chat", title: "AI waste assistant", description: "Not sure where something belongs? Ask the assistant." },
  { kind: "rewards", title: "GreenPoints", description: "Get rewarded for responsible waste sorting." },
  { kind: "verification", title: "Verified collection", description: "Pickups are recorded and checked by ward officers." },
  { kind: "ward", title: "Ward management", description: "Access schedules, complaints and household services." },
];

const PROCESS = [
  { title: "Pickup begins", description: "Your ward's collector arrives at your household.", label: "COLLECTION", image: "01" },
  { title: "Scan the QR", description: "The collector scans your household's unique QR code.", label: "QR VERIFICATION", image: "02" },
  { title: "Sort and verify", description: "Waste is sorted, weighed and photographed.", label: "WASTE CHECK", image: "03" },
  { title: "Ask the assistant", description: "Get help with waste sorting through AI chat.", label: "AI ASSISTANT", image: "04" },
  { title: "Track your pickup", description: "Follow your collector's location on the map.", label: "LIVE TRACKING", image: "05" },
];

function Home() {
  const loggedIn = isLoggedIn();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    getPublicStats()
      .then(setStats)
      .catch(() => setStats(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveStep((current) => (current + 1) % PROCESS.length);
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="home-hero-copy">
          <span className="home-kicker">
            {CITY} <span>·</span> WASTE MANAGEMENT
          </span>

          <h1>
            Circular
            <br />
            <span>Economy.</span>
          </h1>

          <p>
            A cleaner Lalitpur starts with how we manage our waste.
          </p>

          <div className="home-hero-actions">
            {loggedIn ? (
              <Link to="/households" className="home-hero-button">
                My dashboard <span>↗</span>
              </Link>
            ) : (
              <Link to="/register" className="home-hero-button">
                REGISTER YOUR HOUSE
              </Link>
            )}
            <span className="home-hero-note">SORT · COLLECT · REUSE · RECYCLE</span>
          </div>
        </div>

        <div className="home-hero-visual">
          <img
            src="https://images.unsplash.com/photo-1532996122724-e3c354a0b15a?auto=format&fit=crop&w=1400&q=85"
            alt="Recycling and sorted waste materials"
          />
          <span className="home-image-label">01 / A BETTER WAY FORWARD</span>
          <span className="home-image-stamp">WASTE<br />WARRIORS</span>
        </div>

        <div className="home-hero-bottom">
          <span>LESS WASTE. MORE VALUE.</span>
          <span>LALITPUR, NEPAL</span>
        </div>
      </section>

      <div className="home-content">
        <section className="home-stats" aria-label="Live statistics">
          {loading && <Spinner label="Loading live stats..." />}
          {!loading && stats && (
            <div className="stat-grid">
              <Stat value={stats.total_households} label="Households registered" />
              <Stat value={stats.active_wards} label="Wards active" />
              <Stat value={`${stats.total_weight_kg} kg`} label="Waste tracked" />
              <Stat value={stats.compliance_rate !== null ? `${stats.compliance_rate}%` : "—"} label="Compliance rate" />
            </div>
          )}
        </section>
        {!loggedIn && (
          <section className="section home-final-cta">
            <div>
              <span className="home-cta-label">A CLEANER CITY STARTS AT HOME</span>
              <h2>Be part of the change.</h2>
              <p>Join your community in making Lalitpur cleaner.</p>
              <Link to="/register" className="home-cta-button">
                Register your household
              </Link>
            </div>
            <div className="home-cta-mark">WW<span>.</span></div>
          </section>
        )}

        <section className="section home-waste-section">
          <div className="home-section-heading">
            <div>
              {/* <span className="eyebrow">01 / SORT IT RIGHT</span> */}
              <h2>Know your waste.</h2>
            </div>
            <span className="home-section-side">THREE CATEGORIES</span>
          </div>

          <div className="home-waste-grid">
            {WASTE_TYPES.map((type, index) => (
              <article className={`home-waste-card ${type.kind}`} key={type.kind}>
                <div className="home-waste-image">
                  <span className="home-placeholder-number">0{index + 1}</span>
                  <span className="home-placeholder-label">IMAGE PLACEHOLDER</span>
                  <span className="home-waste-tag">{type.tag}</span>
                </div>
                <div className="home-waste-body">
                  <h3>{type.title}</h3>
                  <p>{type.description}</p>
                  <div className="home-waste-items">
                    {type.items.map((item) => <span key={item}>{item}</span>)}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="section process-section">
          <div className="home-section-heading">
            <div>
              <h2>How it works?</h2>
            </div>
            <span className="home-section-side">FROM PICKUP TO FINAL DESTINATION</span>
          </div>

          <div className="process-carousel">
            <div className="process-image">
              <div className="process-image-placeholder">
                <span className="process-image-number">{PROCESS[activeStep].image}</span>
                <span>IMAGE PLACEHOLDER</span>
              </div>
              <span className="process-image-label">{PROCESS[activeStep].label}</span>
            </div>

            <div className="process-info">
              <span className="process-step">STEP {String(activeStep + 1).padStart(2, "0")}</span>
              <h3>{PROCESS[activeStep].title}</h3>
              <p>{PROCESS[activeStep].description}</p>
            </div>
          </div>
        </section>

        <section className="section home-features-section">
          <div className="home-section-heading">
            <div>
              <h2>A smarter way to manage waste.</h2>
            </div>
            <span className="home-section-side">GET ASSISTED AND EARN REWARDS</span>
          </div>

          <div className="home-features-grid">
            {FEATURES.map((feature, index) => (
              <article className={`home-feature-card feature-${feature.kind}`} key={feature.kind}>
                <div className="home-feature-image">
                  <span className="home-placeholder-label">IMAGE PLACEHOLDER</span>
                </div>
                <div className="home-feature-body">
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="section home-tracking-section">          
          <div className="home-tracking-visual">
            <div className="home-tracking-placeholder">
              <span className="home-placeholder-number">GPS</span>
              <span>MAP / IMAGE PLACEHOLDER</span>
            </div>
            <span className="home-tracking-label">LIVE COLLECTION TRACKING</span>
          </div>

          <div className="home-tracking-copy">
            <h2>Your collector. Your map.</h2>
            <p>See where your ward's collection truck is and follow its route.</p>
            <Link to={loggedIn ? "/households" : "/register"} className="home-hero-button">
              {loggedIn ? "Open dashboard" : "Get started"}
            </Link>
          </div>
        </section>
        </div>
    </div>
  );
}

export default Home;

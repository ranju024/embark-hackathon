
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import Icon from "./Icon";
import { getUnreadNotificationCount } from "../api/collectorRoutes";

const MENUS = {
  guest: {
    primary: [
      { to: "/", label: "Home", end: true },
      { to: "/scheduling", label: "Schedule" },
      { to: "/subscriptions", label: "Plans" },
      { to: "/chat", label: "Chat" },
    ],
    all: [
      { to: "/", label: "Home", end: true },
      { to: "/chat", label: "Chat" },
      { to: "/scheduling", label: "Schedule" },
      { to: "/subscriptions", label: "Plans" },
    ],
  },
  resident: {
    primary: [
      { to: "/households", label: "Dashboard" },
      { to: "/scheduling", label: "Schedule" },
      { to: "/rewards", label: "Rewards" },
      { to: "/chat", label: "Chat" },
    ],
    all: [
      { to: "/chat", label: "Chat" },
      { to: "/complaints", label: "Complaints" },
      { to: "/households", label: "Dashboard" },
      { to: "/", label: "Home", end: true },
      { to: "/subscriptions", label: "Plans" },
      { to: "/rewards", label: "Rewards" },
      { to: "/scheduling", label: "Schedule" },
      { to: "/services", label: "My perks" },
      { to: "/waste-classifier", label: "Waste classifier" },
    ],
  },
  collector: {
    primary: [
      { to: "/collector-tracking", label: "My Routes" },
      { to: "/compliance", label: "Collection" },
      { to: "/scheduling", label: "Schedule" },
      { to: "/chat", label: "Chat" },
    ],
    all: [
      { to: "/chat", label: "Chat" },
      { to: "/compliance", label: "Collection desk" },
      { to: "/", label: "Home", end: true },
      { to: "/notifications", label: "Notifications" },
      { to: "/collector-tracking", label: "My Routes" },
      { to: "/scheduling", label: "Schedule" },
    ],
  },
  admin: {
    primary: [
      { to: "/ward-dashboard", label: "Ward analytics" },
      { to: "/compliance", label: "Collection review" },
      { to: "/complaints", label: "Complaints" },
      { to: "/service-desk", label: "Service desk" },
    ],
    all: [
      { to: "/chat", label: "Chat" },
      { to: "/complaints", label: "Complaints" },
      { to: "/compliance", label: "Collection review" },
      { to: "/households", label: "Households" },
      { to: "/", label: "Home", end: true },
      { to: "/scheduling", label: "Scheduling" },
      { to: "/service-desk", label: "Service desk" },
      { to: "/subscriptions", label: "Plans" },
      { to: "/ward-dashboard", label: "Ward analytics" },
    ],
  },
};

const linkClass = ({ isActive }) => "nav-link" + (isActive ? " active" : "");

export default function Nav({ loggedIn, role, ready, onLogout }) {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const closeRef = useRef(null);

  const resolving = loggedIn && !ready;
  const menuKey = !loggedIn ? "guest" : role === "admin" ? "admin" : role === "collector" ? "collector" : "resident";
  const menu = MENUS[menuKey];
  const primaryPaths = new Set(menu.primary.map((item) => item.to));

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (!loggedIn || role !== "collector" || !ready) {
      setUnreadCount(0);
      return undefined;
    }
    let mounted = true;
    const loadUnreadCount = async () => {
      try {
        const data = await getUnreadNotificationCount();
        if (mounted) setUnreadCount(Number(data?.unread_count ?? data?.count ?? 0));
      } catch {
        if (mounted) setUnreadCount(0);
      }
    };
    loadUnreadCount();
    const interval = window.setInterval(loadUnreadCount, 30000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [loggedIn, role, ready]);

  const handleLogout = () => {
    setOpen(false);
    onLogout();
  };

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">W</span>
            <span className="brand-name">Waste Warrior</span>
          </Link>

          {!resolving && (
            <nav className="header-links" aria-label="Main navigation">
              {menu.primary.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
                  {item.label}
                </NavLink>
              ))}
            </nav>
          )}

          <div className="header-spacer" />

          {!resolving && (
            <div className="header-actions">
              {!loggedIn && (
                <>
                  <Link to="/login" className="btn btn-outline btn-sm">Log in</Link>
                  <Link to="/register" className="btn btn-primary btn-sm hide-on-mobile">Sign up</Link>
                </>
              )}

              {loggedIn && role === "collector" && (
                <Link to="/notifications" className="notification-nav-link" aria-label="Notifications">
                  <Icon name="bell" size={20} />
                  {unreadCount > 0 && (
                    <span className="notification-nav-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>
                  )}
                </Link>
              )}

              <button
                type="button"
                className="icon-btn"
                aria-label="Open menu"
                aria-expanded={open}
                aria-controls="app-drawer"
                onClick={() => setOpen(true)}
              >
                <Icon name="menu" size={21} />
              </button>
            </div>
          )}
        </div>
      </header>

      {!resolving && (
        <>
          <div className={`drawer-overlay${open ? " open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />

          <aside
            id="app-drawer"
            className={`drawer${open ? " open" : ""}`}
            aria-label="Navigation menu"
            aria-hidden={!open}
            inert={!open}
          >
            <div className="drawer-head">
              <div>
                <span className="eyebrow">WASTE WARRIORS</span>
                <h3>Menu</h3>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="drawer-close"
                aria-label="Close menu"
                onClick={() => setOpen(false)}
              >
                <Icon name="x" size={21} />
              </button>
            </div>

            <nav className="drawer-links" aria-label="All navigation">
              {menu.all.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `nav-link${isActive ? " active" : ""}${primaryPaths.has(item.to) ? " shown-in-header" : ""}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="drawer-footer">
              {loggedIn ? (
                <button type="button" className="btn btn-outline drawer-logout" onClick={handleLogout}>
                  <Icon name="logout" size={18} />
                  Log out
                </button>
              ) : (
                <>
                  <Link to="/login" className="btn btn-outline">Log in</Link>
                  <Link to="/register" className="btn btn-primary">Sign up</Link>
                </>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}

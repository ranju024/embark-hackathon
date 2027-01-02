import { useEffect, useState } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";

import { getMe } from "./api";
import { isLoggedIn, logout } from "./auth";

import Nav from "./components/Nav";
import Home from "./pages/Home";
import Households from "./pages/Households";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Scheduling from "./pages/Scheduling";
import Compliance from "./pages/Compliance";
import Chat from "./pages/Chat";
import CollectorTracking from "./pages/CollectorTracking";
import SubscriptionPlans from "./pages/SubscriptionPlans";
import PaymentResult from "./pages/PaymentResult";
import Onboarding from "./pages/Onboarding";
import RewardsHub from "./pages/RewardsHub";
import WardDashboard from "./pages/WardDashboard";
import MyServices from "./pages/MyServices";
import MonthlyReport from "./pages/MonthlyReport";
import ServiceDesk from "./pages/ServiceDesk";
import Complaints from "./pages/Complaints";
import ErrorBoundary from "./components/ErrorBoundary";
import WasteClassifier from "./pages/WasteClassifier";
import Notifications from "./pages/Notifications";


function RouteGuard({
  loggedIn,
  role,
  roleReady,
  requireLogin = true,
  allowedRoles = null,
  children,
}) {
  if (requireLogin && !loggedIn) {
    return <Navigate to="/login" replace />;
  }

  if (loggedIn && !roleReady) {
    return (
      <div className="page-container">
        <p>Loading...</p>
      </div>
    );
  }

  if (
    allowedRoles &&
    !allowedRoles.includes(role)
  ) {
    return (
      <div className="page-container">
        <h2>Access restricted</h2>
        <p>You do not have permission to access this page.</p>
      </div>
    );
  }

  return children;
}


function AppContent() {
  const [loggedIn, setLoggedIn] = useState(isLoggedIn());
  const [role, setRole] = useState(null);
  const [roleReady, setRoleReady] = useState(!isLoggedIn());

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!loggedIn) {
      setRole(null);
      setRoleReady(true);
      return;
    }

    setRoleReady(false);

    getMe()
      .then((data) => {
        setRole(data.role || "resident");
      })
      .catch(() => {
        setRole(null);
      })
      .finally(() => {
        setRoleReady(true);
      });
  }, [loggedIn]);

  useEffect(() => {
    const handleForcedLogout = () => {
      setLoggedIn(false);
      setRole(null);
      navigate("/login");
    };

    window.addEventListener(
      "auth:logout",
      handleForcedLogout
    );

    return () => {
      window.removeEventListener(
        "auth:logout",
        handleForcedLogout
      );
    };
  }, [navigate]);

  const handleLogout = () => {
    logout();
    setLoggedIn(false);
    setRole(null);
    navigate("/");
  };

  const isAdmin = role === "admin";

  const guardProps = {
    loggedIn,
    role,
    roleReady,
  };

  return (
    <>
      <Nav
        loggedIn={loggedIn}
        role={role}
        ready={roleReady}
        onLogout={handleLogout}
      />

      <main className="app-main">
        <ErrorBoundary key={location.pathname}>
          <Routes>
            <Route
              path="/"
              element={<Home />}
            />

            <Route
              path="/households"
              element={
                <RouteGuard {...guardProps}>
                  <Households isStaff={isAdmin} />
                </RouteGuard>
              }
            />

            <Route
              path="/scheduling"
              element={
                <RouteGuard
                  {...guardProps}
                  requireLogin={false}
                >
                  <Scheduling isStaff={isAdmin} />
                </RouteGuard>
              }
            />

            <Route
              path="/compliance"
              element={
                <RouteGuard
                  {...guardProps}
                  allowedRoles={["collector", "admin"]}
                >
                  <Compliance role={role} />
                </RouteGuard>
              }
            />
            <Route path="/collector-tracking" element={
              <RouteGuard {...guardProps} allowedRoles={["collector"]}>
                <CollectorTracking />
              </RouteGuard>
              }
            />
            <Route path="/notifications" element={
                <RouteGuard {...guardProps} allowedRoles={["collector"]}>
                  <Notifications />
                </RouteGuard>
              }
            />            

            <Route
              path="/complaints"
              element={
                <RouteGuard {...guardProps}>
                  <Complaints isStaff={isAdmin} />
                </RouteGuard>
              }
            />

            <Route
              path="/subscriptions"
              element={<SubscriptionPlans />}
            />

            <Route
              path="/subscription/payment-success"
              element={
                <RouteGuard {...guardProps}>
                  <PaymentResult outcome="success" />
                </RouteGuard>
              }
            />

            <Route
              path="/subscription/payment-failure"
              element={
                <RouteGuard {...guardProps}>
                  <PaymentResult outcome="failure" />
                </RouteGuard>
              }
            />

            <Route
              path="/onboarding"
              element={
                <RouteGuard {...guardProps}>
                  <Onboarding />
                </RouteGuard>
              }
            />

            <Route
              path="/rewards"
              element={
                <RouteGuard {...guardProps}>
                  <RewardsHub />
                </RouteGuard>
              }
            />

            <Route
              path="/services"
              element={
                <RouteGuard {...guardProps}>
                  <MyServices />
                </RouteGuard>
              }
            />

            <Route
              path="/report"
              element={
                <RouteGuard {...guardProps}>
                  <MonthlyReport />
                </RouteGuard>
              }
            />

            <Route
              path="/ward-dashboard"
              element={
                <RouteGuard
                  {...guardProps}
                  allowedRoles={["admin"]}
                >
                  <WardDashboard />
                </RouteGuard>
              }
            />

            <Route
              path="/service-desk"
              element={
                <RouteGuard
                  {...guardProps}
                  allowedRoles={["admin"]}
                >
                  <ServiceDesk />
                </RouteGuard>
              }
            />

            <Route
              path="/chat"
              element={
                <RouteGuard
                  {...guardProps}
                  requireLogin={false}
                >
                  <Chat isStaff={isAdmin} />
                </RouteGuard>
              }
            />

            <Route
              path="/waste-classifier"
              element={
                <RouteGuard {...guardProps}>
                  <WasteClassifier />
                </RouteGuard>
              }
            />

            <Route
              path="/login"
              element={
                <Login
                  onLogin={() => setLoggedIn(true)}
                />
              }
            />

            <Route
              path="/register"
              element={
                <Register
                  onLogin={() => setLoggedIn(true)}
                />
              }
            />

            <Route
              path="*"
              element={
                <div className="page-container">
                  <h2>Page not found</h2>
                </div>
              }
            />
          </Routes>
        </ErrorBoundary>
      </main>
    </>
  );
}


function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
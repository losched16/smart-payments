import React from 'react';
import { BrowserRouter as Router, Routes, Route, Outlet } from 'react-router-dom';
import { Elements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';

// Existing Pages
import CheckoutPage from './pages/CheckoutPage';
import CheckoutPageDemo from './pages/CheckoutPageDemo';
import CheckoutSuccess from './pages/CheckoutSuccess';
import ParentPortal from './pages/ParentPortal';
import AdminDashboard from './pages/AdminDashboard';
import SchoolConnect from './pages/SchoolConnect';
import NotFound from './pages/NotFound';

// School Dashboard Pages
import SchoolLogin from './pages/school/SchoolLogin';
import SchoolLayout from './pages/school/SchoolLayout';
import SchoolDashboard from './pages/school/SchoolDashboard';
import PaymentTracker from './pages/school/PaymentTracker';
import SubscriptionDetail from './pages/school/SubscriptionDetail';
import Families from './pages/school/Families';
import TuitionPlans from './pages/school/TuitionPlans';
import Products from './pages/school/Products';
import Discounts from './pages/school/Discounts';
import Invoices from './pages/school/Invoices';
import CheckoutLinks from './pages/school/CheckoutLinks';
import SchoolSettings from './pages/school/SchoolSettings';

// Check if demo mode
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';
const CheckoutComponent = DEMO_MODE ? CheckoutPageDemo : CheckoutPage;

// Load Stripe
const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY);

function App() {
  return (
    <Elements stripe={stripePromise}>
      <Router>
        <div className="min-h-screen bg-gray-50">
          <Routes>
            {/* Public checkout */}
            <Route path="/checkout/:token" element={<CheckoutComponent />} />
            <Route path="/checkout/:token/success" element={<CheckoutSuccess />} />
            
            {/* Parent portal */}
            <Route path="/parent/portal/:token" element={<ParentPortal />} />
            
            {/* Admin */}
            <Route path="/admin" element={<AdminDashboard />} />
            
            {/* School Stripe Connect */}
            <Route path="/schools/:schoolId/connect" element={<SchoolConnect />} />
            
            {/* School Dashboard - Login */}
            <Route path="/school" element={<SchoolLogin />} />
            <Route path="/school/login" element={<SchoolLogin />} />
            
            {/* School Dashboard - Protected Routes with Layout */}
            <Route element={<SchoolLayout />}>
              <Route path="/school/dashboard" element={<SchoolDashboard />} />
              <Route path="/school/tracker" element={<PaymentTracker />} />
              <Route path="/school/subscriptions/:id" element={<SubscriptionDetail />} />
              <Route path="/school/families" element={<Families />} />
              <Route path="/school/tuition-plans" element={<TuitionPlans />} />
              <Route path="/school/products" element={<Products />} />
              <Route path="/school/discounts" element={<Discounts />} />
              <Route path="/school/invoices" element={<Invoices />} />
              <Route path="/school/checkout-links" element={<CheckoutLinks />} />
              <Route path="/school/settings" element={<SchoolSettings />} />
            </Route>
            
            {/* 404 */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </Router>
    </Elements>
  );
}

export default App;
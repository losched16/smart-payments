import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Elements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';

// Pages
import CheckoutPage from './pages/CheckoutPage';
import CheckoutPageDemo from './pages/CheckoutPageDemo';
import CheckoutSuccess from './pages/CheckoutSuccess';
import ParentPortal from './pages/ParentPortal';
import AdminDashboard from './pages/AdminDashboard';
import SchoolConnect from './pages/SchoolConnect';
import NotFound from './pages/NotFound';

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
            <Route path="/checkout/:token" element={<CheckoutComponent />} />
            <Route path="/checkout/:token/success" element={<CheckoutSuccess />} />
            <Route path="/parent/portal/:token" element={<ParentPortal />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/schools/:schoolId/connect" element={<SchoolConnect />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </Router>
    </Elements>
  );
}

export default App;

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export default function SchoolDashboard() {
  const [stats, setStats] = useState(null);
  const [recentPayments, setRecentPayments] = useState([]);
  const [upcomingPayments, setUpcomingPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadDashboard();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadDashboard = async () => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/dashboard`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load dashboard');
      }

      const data = await response.json();
      setStats(data.stats);
      setRecentPayments(data.recentPayments || []);
      setUpcomingPayments(data.upcomingPayments || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (cents) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(cents / 100);
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
        {error}
      </div>
    );
  }

  const school = JSON.parse(localStorage.getItem('school_data') || '{}');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-600">Welcome back! Here's what's happening.</p>
      </div>

      {/* Stripe Warning */}
      {!school.stripeOnboardingComplete && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <span className="text-2xl">⚠️</span>
            <div>
              <h3 className="font-semibold text-amber-800">Connect Stripe to Accept Payments</h3>
              <p className="text-sm text-amber-700 mt-1">
                You need to connect a Stripe account before parents can make payments.
              </p>
              <Link 
                to="/school/settings" 
                className="inline-block mt-2 text-sm font-medium text-amber-800 hover:underline"
              >
                Go to Settings →
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-600">Total Collected</p>
          <p className="text-2xl font-bold text-gray-900">
            {formatCurrency(stats?.totalCollected || 0)}
          </p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-600">Active Plans</p>
          <p className="text-2xl font-bold text-gray-900">{stats?.activePlans || 0}</p>
        </div>
        <Link 
          to="/school/tracker?filter=on-time"
          className="bg-white rounded-lg border border-gray-200 p-4 hover:border-green-300 transition"
        >
          <p className="text-sm text-gray-600">On Time</p>
          <p className="text-2xl font-bold text-green-600">{stats?.onTime || 0}</p>
        </Link>
        <Link 
          to="/school/tracker?filter=late"
          className="bg-white rounded-lg border border-gray-200 p-4 hover:border-red-300 transition"
        >
          <p className="text-sm text-gray-600">Late/Overdue</p>
          <p className="text-2xl font-bold text-red-600">{stats?.late || 0}</p>
        </Link>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <h2 className="font-semibold text-gray-900 mb-3">Quick Actions</h2>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/school/checkout-links"
            className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 transition"
          >
            🔗 Create Checkout Link
          </Link>
          <Link
            to="/school/invoices"
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition"
          >
            📄 Send Invoice
          </Link>
          <Link
            to="/school/families"
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition"
          >
            👨‍👩‍👧‍👦 View Families
          </Link>
          <Link
            to="/school/tracker"
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition"
          >
            💰 Payment Tracker
          </Link>
        </div>
      </div>

      {/* Two Column Layout */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Upcoming Payments */}
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="px-4 py-3 border-b border-gray-200">
            <h2 className="font-semibold text-gray-900">Upcoming Payments</h2>
          </div>
          {upcomingPayments.length === 0 ? (
            <div className="p-4 text-center text-gray-500">
              No upcoming payments
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {upcomingPayments.slice(0, 5).map((payment) => (
                <div key={payment.id} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">
                      {payment.student?.firstName} {payment.student?.lastName}
                    </p>
                    <p className="text-sm text-gray-500">
                      Due {formatDate(payment.nextPaymentDate)}
                    </p>
                  </div>
                  <p className="font-medium text-gray-900">
                    {formatCurrency(payment.amountPerPayment)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Payments */}
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="px-4 py-3 border-b border-gray-200">
            <h2 className="font-semibold text-gray-900">Recent Payments</h2>
          </div>
          {recentPayments.length === 0 ? (
            <div className="p-4 text-center text-gray-500">
              No recent payments
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {recentPayments.slice(0, 5).map((payment) => (
                <div key={payment.id} className="px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="font-medium text-gray-900">
                      {payment.parent?.firstName} {payment.parent?.lastName}
                    </p>
                    <p className="text-sm text-gray-500">{payment.description}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-medium text-gray-900">
                      {formatCurrency(payment.totalAmount)}
                    </p>
                    <p className={`text-sm ${
                      payment.status === 'SUCCEEDED' ? 'text-green-600' : 'text-yellow-600'
                    }`}>
                      {payment.status === 'SUCCEEDED' ? '✓ Paid' : 'Pending'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Late Payments Alert */}
      {stats?.late > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🚨</span>
              <div>
                <h3 className="font-semibold text-red-800">
                  {stats.late} payment{stats.late > 1 ? 's' : ''} overdue
                </h3>
                <p className="text-sm text-red-700">
                  Some families have missed their payment due dates.
                </p>
              </div>
            </div>
            <Link
              to="/school/tracker?filter=late"
              className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition"
            >
              View Late Payments
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
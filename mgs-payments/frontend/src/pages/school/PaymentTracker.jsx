import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

export default function PaymentTracker() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [subscriptions, setSubscriptions] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  const filter = searchParams.get('filter') || 'all';

  useEffect(() => {
    loadSubscriptions();
  }, [filter]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadSubscriptions = async () => {
    try {
      const url = `${import.meta.env.VITE_API_URL || ''}/api/school/payment-tracker${filter !== 'all' ? `?filter=${filter}` : ''}`;
      const response = await fetch(url, { headers: getAuthHeaders() });

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load data');
      }

      const data = await response.json();
      setSubscriptions(data.subscriptions || []);
      setSummary(data.summary || {});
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
    if (!date) return '—';
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getDaysUntil = (date) => {
    if (!date) return null;
    const days = Math.ceil((new Date(date) - new Date()) / (1000 * 60 * 60 * 24));
    return days;
  };

  const getStatusBadge = (sub) => {
    if (sub.status === 'COMPLETED') {
      return <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-700 rounded-full">Completed</span>;
    }
    if (sub.status === 'PAUSED') {
      return <span className="px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-700 rounded-full">Paused</span>;
    }
    if (sub.status === 'CANCELLED') {
      return <span className="px-2 py-1 text-xs font-medium bg-gray-100 text-gray-600 rounded-full">Cancelled</span>;
    }
    
    const days = getDaysUntil(sub.nextPaymentDate);
    if (days !== null && days < 0) {
      return <span className="px-2 py-1 text-xs font-medium bg-red-100 text-red-700 rounded-full">{Math.abs(days)} days late</span>;
    }
    return <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-700 rounded-full">On Time</span>;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Payment Tracker</h1>
        <p className="text-gray-600">Monitor all payment plans and their status</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <button
          onClick={() => setSearchParams({})}
          className={`bg-white rounded-lg border p-4 text-left transition ${
            filter === 'all' ? 'border-purple-500 ring-2 ring-purple-200' : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <p className="text-sm text-gray-600">Total Plans</p>
          <p className="text-2xl font-bold text-gray-900">{summary.total || 0}</p>
        </button>
        <button
          onClick={() => setSearchParams({ filter: 'on-time' })}
          className={`bg-white rounded-lg border p-4 text-left transition ${
            filter === 'on-time' ? 'border-green-500 ring-2 ring-green-200' : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <p className="text-sm text-gray-600">On Time</p>
          <p className="text-2xl font-bold text-green-600">{summary.onTime || 0}</p>
        </button>
        <button
          onClick={() => setSearchParams({ filter: 'late' })}
          className={`bg-white rounded-lg border p-4 text-left transition ${
            filter === 'late' ? 'border-red-500 ring-2 ring-red-200' : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <p className="text-sm text-gray-600">Late</p>
          <p className="text-2xl font-bold text-red-600">{summary.late || 0}</p>
        </button>
        <button
          onClick={() => setSearchParams({ filter: 'paused' })}
          className={`bg-white rounded-lg border p-4 text-left transition ${
            filter === 'paused' ? 'border-yellow-500 ring-2 ring-yellow-200' : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <p className="text-sm text-gray-600">Paused</p>
          <p className="text-2xl font-bold text-yellow-600">{summary.paused || 0}</p>
        </button>
        <button
          onClick={() => setSearchParams({ filter: 'completed' })}
          className={`bg-white rounded-lg border p-4 text-left transition ${
            filter === 'completed' ? 'border-blue-500 ring-2 ring-blue-200' : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <p className="text-sm text-gray-600">Completed</p>
          <p className="text-2xl font-bold text-blue-600">{summary.completed || 0}</p>
        </button>
      </div>

      {/* Subscriptions Table */}
      {subscriptions.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">📋</span>
          </div>
          <h3 className="font-medium text-gray-900 mb-1">No payment plans found</h3>
          <p className="text-gray-500 mb-4">
            {filter !== 'all' ? 'No plans match this filter.' : 'Create a checkout link to get started.'}
          </p>
          <Link
            to="/school/checkout-links"
            className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
          >
            Create Checkout Link
          </Link>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Student</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Plan</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Progress</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Next Payment</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {subscriptions.map((sub) => {
                  const progress = (sub.paymentsCompleted / sub.totalPayments) * 100;
                  return (
                    <tr key={sub.id} className="hover:bg-gray-50">
                      <td className="px-4 py-4">
                        <div>
                          <p className="font-medium text-gray-900">
                            {sub.student?.firstName} {sub.student?.lastName}
                          </p>
                          <p className="text-sm text-gray-500">
                            {sub.parent?.firstName} {sub.parent?.lastName}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-gray-900">{sub.tuitionPlan?.name}</p>
                        <p className="text-sm text-gray-500">
                          {formatCurrency(sub.amountPerPayment)}/payment • {sub.paymentMethod}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <div className="w-32">
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-600">{sub.paymentsCompleted} of {sub.totalPayments}</span>
                          </div>
                          <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-purple-600 rounded-full"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-gray-600">
                        {sub.status === 'COMPLETED' ? '—' : formatDate(sub.nextPaymentDate)}
                      </td>
                      <td className="px-4 py-4">
                        {getStatusBadge(sub)}
                        {sub.hasLateFee && (
                          <span className="ml-2 text-xs text-red-600">+Late Fee</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <Link
                          to={`/school/subscriptions/${sub.id}`}
                          className="text-purple-600 hover:underline text-sm font-medium"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
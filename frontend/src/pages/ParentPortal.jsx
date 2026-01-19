import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2, CreditCard, Calendar, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL;

export default function ParentPortal() {
  const { token } = useParams();
  
  const [session, setSession] = useState(null);
  const [payments, setPayments] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('payments');

  useEffect(() => {
    loadPortalData();
  }, [token]);

  async function loadPortalData() {
    try {
      // Validate token and get session
      const sessionRes = await axios.get(`${API_URL}/api/parent/portal/${token}`);
      setSession(sessionRes.data.session);

      // Load payments
      const paymentsRes = await axios.get(`${API_URL}/api/parent/payments`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setPayments(paymentsRes.data.payments);

      // Load subscriptions
      const subsRes = await axios.get(`${API_URL}/api/parent/subscriptions`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setSubscriptions(subsRes.data.subscriptions);

      setLoading(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load portal data');
      setLoading(false);
    }
  }

  async function handleCancelSubscription(subscriptionId) {
    if (!confirm('Are you sure you want to cancel this payment plan?')) {
      return;
    }

    try {
      await axios.post(
        `${API_URL}/api/parent/subscription/${subscriptionId}/cancel`,
        { reason: 'Cancelled by parent via portal' },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      alert('Payment plan cancelled successfully');
      loadPortalData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to cancel payment plan');
    }
  }

  function formatCurrency(cents) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(cents / 100);
  }

  function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function getStatusBadge(status) {
    const styles = {
      succeeded: 'bg-green-100 text-green-800',
      pending: 'bg-yellow-100 text-yellow-800',
      failed: 'bg-red-100 text-red-800',
      active: 'bg-blue-100 text-blue-800',
      completed: 'bg-green-100 text-green-800',
      cancelled: 'bg-gray-100 text-gray-800'
    };

    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-gray-100 text-gray-800'}`}>
        {status}
      </span>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 max-w-md">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
            <div>
              <h3 className="font-semibold text-red-900 mb-1">Portal Access Error</h3>
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        
        {/* Header */}
        <div className="bg-white rounded-lg shadow-lg mb-6 p-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Parent Portal</h1>
          <p className="text-gray-600">{session.school_name}</p>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          <div className="border-b border-gray-200">
            <nav className="flex -mb-px">
              <button
                onClick={() => setActiveTab('payments')}
                className={`
                  py-4 px-6 border-b-2 font-medium text-sm transition
                  ${activeTab === 'payments'
                    ? 'border-primary-500 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                Payment History
              </button>
              <button
                onClick={() => setActiveTab('subscriptions')}
                className={`
                  py-4 px-6 border-b-2 font-medium text-sm transition
                  ${activeTab === 'subscriptions'
                    ? 'border-primary-500 text-primary-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }
                `}
              >
                Payment Plans
              </button>
            </nav>
          </div>

          <div className="p-6">
            
            {/* Payments Tab */}
            {activeTab === 'payments' && (
              <div>
                {payments.length === 0 ? (
                  <div className="text-center py-12">
                    <CreditCard className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-600">No payments found</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {payments.map(payment => (
                      <div key={payment.id} className="border border-gray-200 rounded-lg p-4 hover:border-gray-300 transition">
                        <div className="flex justify-between items-start mb-3">
                          <div>
                            <div className="font-semibold text-gray-900">{payment.description}</div>
                            <div className="text-sm text-gray-600 mt-1">{payment.student_name}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-gray-900 text-lg">
                              {formatCurrency(payment.net_amount)}
                            </div>
                            {getStatusBadge(payment.status)}
                          </div>
                        </div>
                        
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div>
                            <div className="text-gray-500">Date</div>
                            <div className="font-medium text-gray-900">
                              {formatDate(payment.paid_at || payment.created_at)}
                            </div>
                          </div>
                          <div>
                            <div className="text-gray-500">Method</div>
                            <div className="font-medium text-gray-900">
                              {payment.payment_method_type === 'us_bank_account' ? 'Bank (ACH)' : 'Card'}
                              {payment.payment_method_last4 && ` ••••${payment.payment_method_last4}`}
                            </div>
                          </div>
                          {payment.surcharge_amount > 0 && (
                            <div>
                              <div className="text-gray-500">Processing Fee</div>
                              <div className="font-medium text-gray-900">
                                {formatCurrency(payment.surcharge_amount)}
                              </div>
                            </div>
                          )}
                          {payment.is_subscription_payment && (
                            <div>
                              <div className="text-gray-500">Plan Progress</div>
                              <div className="font-medium text-gray-900">
                                {payment.payment_number}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Subscriptions Tab */}
            {activeTab === 'subscriptions' && (
              <div>
                {subscriptions.length === 0 ? (
                  <div className="text-center py-12">
                    <Calendar className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                    <p className="text-gray-600">No payment plans found</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {subscriptions.map(subscription => (
                      <div key={subscription.id} className="border border-gray-200 rounded-lg p-6">
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <div className="font-semibold text-gray-900 text-lg mb-1">
                              {subscription.plan_name || subscription.description}
                            </div>
                            <div className="text-sm text-gray-600">{subscription.student_name}</div>
                          </div>
                          {getStatusBadge(subscription.status)}
                        </div>

                        {/* Progress Bar */}
                        <div className="mb-4">
                          <div className="flex justify-between text-sm text-gray-600 mb-2">
                            <span>Payment Progress</span>
                            <span>{subscription.payments_completed} of {subscription.number_of_payments} payments</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-primary-600 h-2 rounded-full transition-all"
                              style={{ width: `${subscription.progress_percent}%` }}
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 text-sm">
                          <div>
                            <div className="text-gray-500">Payment Amount</div>
                            <div className="font-semibold text-gray-900">
                              {formatCurrency(subscription.payment_amount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-gray-500">Total Amount</div>
                            <div className="font-semibold text-gray-900">
                              {formatCurrency(subscription.total_amount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-gray-500">Payment Method</div>
                            <div className="font-medium text-gray-900">
                              {subscription.payment_method_type === 'us_bank_account' ? 'Bank' : 'Card'}
                              {subscription.payment_method_last4 && ` ••••${subscription.payment_method_last4}`}
                            </div>
                          </div>
                          {subscription.status === 'active' && subscription.next_payment_date && (
                            <div>
                              <div className="text-gray-500">Next Payment</div>
                              <div className="font-medium text-gray-900">
                                {formatDate(subscription.next_payment_date)}
                              </div>
                            </div>
                          )}
                        </div>

                        {subscription.status === 'active' && (
                          <div className="flex gap-3 pt-4 border-t border-gray-200">
                            <button
                              onClick={() => handleCancelSubscription(subscription.id)}
                              className="px-4 py-2 text-sm border border-red-300 text-red-700 rounded-lg hover:bg-red-50 transition"
                            >
                              Cancel Plan
                            </button>
                            <button
                              className="px-4 py-2 text-sm border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
                            >
                              Update Payment Method
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Help Section */}
        <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h3 className="font-semibold text-blue-900 mb-2">Need Help?</h3>
          <p className="text-sm text-blue-800">
            If you have questions about your payments or need to make changes, please contact {session.school_name} directly.
          </p>
        </div>
      </div>
    </div>
  );
}

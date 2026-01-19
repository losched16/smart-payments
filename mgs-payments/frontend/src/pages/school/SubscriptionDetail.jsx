import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

export default function SubscriptionDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [showModal, setShowModal] = useState(null);
  const [modalValue, setModalValue] = useState('');

  useEffect(() => {
    loadSubscription();
  }, [id]);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadSubscription = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/subscriptions/${id}`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load subscription');
      }

      const data = await response.json();
      setSubscription(data.subscription);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (action, body = {}) => {
    setActionLoading(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/subscriptions/${id}/${action}`,
        {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify(body),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Action failed');
      }

      setShowModal(null);
      setModalValue('');
      await loadSubscription();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefund = async (paymentId, amount) => {
    setActionLoading(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/payments/${paymentId}/refund`,
        {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({ amount }),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Refund failed');
      }

      setShowModal(null);
      await loadSubscription();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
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

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (error || !subscription) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
        {error || 'Subscription not found'}
      </div>
    );
  }

  const progress = (subscription.paymentsCompleted / subscription.totalPayments) * 100;
  const remainingAmount = (subscription.totalPayments - subscription.paymentsCompleted) * subscription.amountPerPayment;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <button
            onClick={() => navigate('/school/tracker')}
            className="text-gray-600 hover:text-gray-900 text-sm mb-2"
          >
            ← Back to Tracker
          </button>
          <h1 className="text-2xl font-bold text-gray-900">
            {subscription.student?.firstName} {subscription.student?.lastName}
          </h1>
          <p className="text-gray-600">{subscription.tuitionPlan?.name}</p>
        </div>
        <span className={`px-3 py-1 rounded-full text-sm font-medium ${
          subscription.status === 'ACTIVE' ? 'bg-green-100 text-green-700' :
          subscription.status === 'PAUSED' ? 'bg-yellow-100 text-yellow-700' :
          subscription.status === 'COMPLETED' ? 'bg-blue-100 text-blue-700' :
          'bg-gray-100 text-gray-700'
        }`}>
          {subscription.status}
        </span>
      </div>

      {/* Alerts */}
      {subscription.hasLateFee && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center justify-between">
          <div>
            <p className="font-medium text-red-800">Late Fee Applied</p>
            <p className="text-sm text-red-700">
              {formatCurrency(subscription.lateFeeAmount)} will be added to the next payment
            </p>
          </div>
          <button
            onClick={() => handleAction('waive-late-fee')}
            disabled={actionLoading}
            className="px-3 py-1 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition disabled:opacity-50"
          >
            Waive Fee
          </button>
        </div>
      )}

      {subscription.status === 'PAUSED' && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 flex items-center justify-between">
          <div>
            <p className="font-medium text-yellow-800">Subscription Paused</p>
            <p className="text-sm text-yellow-700">
              {subscription.pauseUntil 
                ? `Resumes automatically on ${formatDate(subscription.pauseUntil)}` 
                : 'Manual resume required'}
            </p>
          </div>
          <button
            onClick={() => handleAction('resume')}
            disabled={actionLoading}
            className="px-3 py-1 bg-yellow-600 text-white rounded-lg text-sm hover:bg-yellow-700 transition disabled:opacity-50"
          >
            Resume Now
          </button>
        </div>
      )}

      {/* Main Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Left Column - Progress & Payments */}
        <div className="lg:col-span-2 space-y-6">
          {/* Progress Card */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Payment Progress</h2>
            <div className="mb-4">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-600">
                  {subscription.paymentsCompleted} of {subscription.totalPayments} payments
                </span>
                <span className="font-medium text-gray-900">{Math.round(progress)}%</span>
              </div>
              <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-purple-600 rounded-full transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-gray-600">Paid</p>
                <p className="text-lg font-semibold text-green-600">
                  {formatCurrency(subscription.paymentsCompleted * subscription.amountPerPayment)}
                </p>
              </div>
              <div>
                <p className="text-gray-600">Remaining</p>
                <p className="text-lg font-semibold text-gray-900">
                  {formatCurrency(remainingAmount)}
                </p>
              </div>
            </div>
          </div>

          {/* Payment History */}
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="px-6 py-4 border-b border-gray-200">
              <h2 className="font-semibold text-gray-900">Payment History</h2>
            </div>
            {subscription.payments?.length === 0 ? (
              <div className="p-6 text-center text-gray-500">No payments yet</div>
            ) : (
              <div className="divide-y divide-gray-100">
                {subscription.payments?.map((payment) => (
                  <div key={payment.id} className="px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${
                        payment.status === 'SUCCEEDED' ? 'bg-green-500' :
                        payment.status === 'PROCESSING' ? 'bg-yellow-500' :
                        payment.status === 'REFUNDED' ? 'bg-gray-400' : 'bg-red-500'
                      }`} />
                      <div>
                        <p className="font-medium text-gray-900">Payment {payment.paymentNumber}</p>
                        <p className="text-sm text-gray-500">{formatDate(payment.createdAt)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="font-medium text-gray-900">{formatCurrency(payment.totalAmount)}</p>
                        <p className={`text-sm ${
                          payment.status === 'SUCCEEDED' ? 'text-green-600' :
                          payment.status === 'REFUNDED' ? 'text-gray-500' : 'text-yellow-600'
                        }`}>
                          {payment.status.toLowerCase()}
                        </p>
                      </div>
                      {payment.status === 'SUCCEEDED' && !payment.isManual && (
                        <button
                          onClick={() => setShowModal({ type: 'refund', payment })}
                          className="text-sm text-gray-500 hover:text-red-600"
                        >
                          Refund
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column - Details & Actions */}
        <div className="space-y-6">
          {/* Details Card */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Details</h2>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Amount per payment</span>
                <span className="font-medium text-gray-900">{formatCurrency(subscription.amountPerPayment)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Payment method</span>
                <span className="font-medium text-gray-900">{subscription.paymentMethod}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Next payment</span>
                <span className="font-medium text-gray-900">{formatDate(subscription.nextPaymentDate)}</span>
              </div>
              {subscription.creditBalance > 0 && (
                <div className="flex justify-between">
                  <span className="text-gray-600">Credit balance</span>
                  <span className="font-medium text-green-600">{formatCurrency(subscription.creditBalance)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-gray-600">Created</span>
                <span className="font-medium text-gray-900">{formatDate(subscription.createdAt)}</span>
              </div>
            </div>
          </div>

          {/* Parent Info */}
          <div className="bg-white rounded-lg border border-gray-200 p-6">
            <h2 className="font-semibold text-gray-900 mb-4">Parent</h2>
            <p className="font-medium text-gray-900">
              {subscription.parent?.firstName} {subscription.parent?.lastName}
            </p>
            <p className="text-sm text-gray-600">{subscription.parent?.email}</p>
            {subscription.parent?.phone && (
              <p className="text-sm text-gray-600">{subscription.parent?.phone}</p>
            )}
          </div>

          {/* Actions */}
          {subscription.status === 'ACTIVE' && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h2 className="font-semibold text-gray-900 mb-4">Actions</h2>
              <div className="space-y-2">
                <button
                  onClick={() => setShowModal({ type: 'pause' })}
                  className="w-full px-4 py-2 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition"
                >
                  ⏸️ Pause Subscription
                </button>
                <button
                  onClick={() => setShowModal({ type: 'credit' })}
                  className="w-full px-4 py-2 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition"
                >
                  💰 Apply Credit
                </button>
                <button
                  onClick={() => setShowModal({ type: 'extend' })}
                  className="w-full px-4 py-2 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition"
                >
                  📅 Extend Payments
                </button>
                <button
                  onClick={() => setShowModal({ type: 'method' })}
                  className="w-full px-4 py-2 text-left text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg transition"
                >
                  💳 Change Payment Method
                </button>
                <hr className="my-2" />
                <button
                  onClick={() => setShowModal({ type: 'cancel' })}
                  className="w-full px-4 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 rounded-lg transition"
                >
                  ❌ Cancel Subscription
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowModal(null)} />
          <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            {showModal.type === 'pause' && (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Pause Subscription</h3>
                <p className="text-gray-600 mb-4">How long should this subscription be paused?</p>
                <input
                  type="date"
                  value={modalValue}
                  onChange={(e) => setModalValue(e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg mb-4"
                />
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowModal(null)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleAction('pause', { pauseUntil: modalValue || undefined })}
                    disabled={actionLoading}
                    className="flex-1 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Pausing...' : 'Pause'}
                  </button>
                </div>
              </>
            )}

            {showModal.type === 'credit' && (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Apply Credit</h3>
                <p className="text-gray-600 mb-4">Enter the credit amount to apply:</p>
                <div className="relative mb-4">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={modalValue}
                    onChange={(e) => setModalValue(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowModal(null)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleAction('apply-credit', { amount: Math.round(parseFloat(modalValue) * 100) })}
                    disabled={actionLoading || !modalValue}
                    className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Applying...' : 'Apply Credit'}
                  </button>
                </div>
              </>
            )}

            {showModal.type === 'extend' && (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Extend Payments</h3>
                <p className="text-gray-600 mb-4">Add more payments to this plan:</p>
                <input
                  type="number"
                  min="1"
                  max="12"
                  value={modalValue}
                  onChange={(e) => setModalValue(e.target.value)}
                  placeholder="Number of payments"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg mb-4"
                />
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowModal(null)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleAction('extend', { additionalPayments: parseInt(modalValue) })}
                    disabled={actionLoading || !modalValue}
                    className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Extending...' : 'Extend'}
                  </button>
                </div>
              </>
            )}

            {showModal.type === 'method' && (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Change Payment Method</h3>
                <p className="text-gray-600 mb-4">Select new payment method:</p>
                <div className="space-y-2 mb-4">
                  <label className={`flex items-center p-3 border rounded-lg cursor-pointer ${modalValue === 'ACH' ? 'border-purple-500 bg-purple-50' : 'border-gray-200'}`}>
                    <input
                      type="radio"
                      name="method"
                      value="ACH"
                      checked={modalValue === 'ACH'}
                      onChange={(e) => setModalValue(e.target.value)}
                      className="mr-3"
                    />
                    <div>
                      <p className="font-medium">ACH Bank Transfer</p>
                      <p className="text-sm text-gray-500">No processing fee</p>
                    </div>
                  </label>
                  <label className={`flex items-center p-3 border rounded-lg cursor-pointer ${modalValue === 'CARD' ? 'border-purple-500 bg-purple-50' : 'border-gray-200'}`}>
                    <input
                      type="radio"
                      name="method"
                      value="CARD"
                      checked={modalValue === 'CARD'}
                      onChange={(e) => setModalValue(e.target.value)}
                      className="mr-3"
                    />
                    <div>
                      <p className="font-medium">Credit/Debit Card</p>
                      <p className="text-sm text-gray-500">Processing fee applies</p>
                    </div>
                  </label>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowModal(null)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => handleAction('change-method', { paymentMethod: modalValue })}
                    disabled={actionLoading || !modalValue}
                    className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Updating...' : 'Update Method'}
                  </button>
                </div>
              </>
            )}

            {showModal.type === 'cancel' && (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Cancel Subscription</h3>
                <p className="text-gray-600 mb-4">
                  Are you sure you want to cancel this subscription? This action cannot be undone.
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowModal(null)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Keep Subscription
                  </button>
                  <button
                    onClick={() => handleAction('cancel')}
                    disabled={actionLoading}
                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Cancelling...' : 'Cancel Subscription'}
                  </button>
                </div>
              </>
            )}

            {showModal.type === 'refund' && showModal.payment && (
              <>
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Process Refund</h3>
                <p className="text-gray-600 mb-2">
                  Original payment: <strong>{formatCurrency(showModal.payment.totalAmount)}</strong>
                </p>
                <div className="space-y-2 mb-4">
                  <label className={`flex items-center p-3 border rounded-lg cursor-pointer ${modalValue === 'full' ? 'border-purple-500 bg-purple-50' : 'border-gray-200'}`}>
                    <input
                      type="radio"
                      name="refund"
                      value="full"
                      checked={modalValue === 'full'}
                      onChange={(e) => setModalValue(e.target.value)}
                      className="mr-3"
                    />
                    <span>Full Refund ({formatCurrency(showModal.payment.totalAmount)})</span>
                  </label>
                  <label className={`flex items-center p-3 border rounded-lg cursor-pointer ${modalValue === 'partial' ? 'border-purple-500 bg-purple-50' : 'border-gray-200'}`}>
                    <input
                      type="radio"
                      name="refund"
                      value="partial"
                      checked={modalValue === 'partial'}
                      onChange={(e) => setModalValue(e.target.value)}
                      className="mr-3"
                    />
                    <span>Partial Refund</span>
                  </label>
                </div>
                {modalValue === 'partial' && (
                  <div className="relative mb-4">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={showModal.payment.totalAmount / 100}
                      id="partialAmount"
                      placeholder="0.00"
                      className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                )}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800 mb-4">
                  ⚠️ Refunds take 5-10 business days to appear on the customer's statement.
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowModal(null)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      const amount = modalValue === 'full' 
                        ? showModal.payment.totalAmount 
                        : Math.round(parseFloat(document.getElementById('partialAmount').value) * 100);
                      handleRefund(showModal.payment.id, amount);
                    }}
                    disabled={actionLoading || !modalValue}
                    className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                  >
                    {actionLoading ? 'Processing...' : 'Process Refund'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
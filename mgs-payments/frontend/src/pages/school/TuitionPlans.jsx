import React, { useEffect, useState } from 'react';

export default function TuitionPlans() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    planType: 'MONTHLY',
    totalAmount: '',
    numberOfPayments: '',
    monthsBetweenPayments: '1',
    requiresDeposit: false,
    depositAmount: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadPlans();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadPlans = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/tuition-plans`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load plans');
      }

      const data = await response.json();
      setPlans(data.plans || []);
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

  const openCreateModal = () => {
    setEditingPlan(null);
    setFormData({
      name: '',
      description: '',
      planType: 'MONTHLY',
      totalAmount: '',
      numberOfPayments: '',
      monthsBetweenPayments: '1',
      requiresDeposit: false,
      depositAmount: '',
    });
    setShowModal(true);
  };

  const openEditModal = (plan) => {
    setEditingPlan(plan);
    setFormData({
      name: plan.name,
      description: plan.description || '',
      planType: plan.planType,
      totalAmount: (plan.totalAmount / 100).toString(),
      numberOfPayments: plan.numberOfPayments.toString(),
      monthsBetweenPayments: plan.monthsBetweenPayments.toString(),
      requiresDeposit: plan.requiresDeposit,
      depositAmount: plan.depositAmount ? (plan.depositAmount / 100).toString() : '',
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const url = editingPlan
        ? `${import.meta.env.VITE_API_URL || ''}/api/school/tuition-plans/${editingPlan.id}`
        : `${import.meta.env.VITE_API_URL || ''}/api/school/tuition-plans`;

      const response = await fetch(url, {
        method: editingPlan ? 'PATCH' : 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: formData.name,
          description: formData.description || undefined,
          planType: formData.planType,
          totalAmount: Math.round(parseFloat(formData.totalAmount) * 100),
          numberOfPayments: parseInt(formData.numberOfPayments),
          monthsBetweenPayments: parseInt(formData.monthsBetweenPayments),
          requiresDeposit: formData.requiresDeposit,
          depositAmount: formData.requiresDeposit && formData.depositAmount
            ? Math.round(parseFloat(formData.depositAmount) * 100)
            : undefined,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save plan');
      }

      setShowModal(false);
      await loadPlans();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const togglePlanStatus = async (plan) => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/tuition-plans/${plan.id}`,
        {
          method: 'PATCH',
          headers: getAuthHeaders(),
          body: JSON.stringify({ isActive: !plan.isActive }),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to update plan');
      }

      await loadPlans();
    } catch (err) {
      alert(err.message);
    }
  };

  const getPlanTypeLabel = (type) => {
    switch (type) {
      case 'PAY_IN_FULL': return 'Pay in Full';
      case 'MONTHLY': return 'Monthly';
      case 'TWO_PAY': return '2-Pay';
      case 'CUSTOM': return 'Custom';
      default: return type;
    }
  };

  const calculatePaymentAmount = () => {
    if (!formData.totalAmount || !formData.numberOfPayments) return null;
    const total = parseFloat(formData.totalAmount);
    const payments = parseInt(formData.numberOfPayments);
    if (isNaN(total) || isNaN(payments) || payments <= 0) return null;
    
    let amountPerPayment = total / payments;
    if (formData.requiresDeposit && formData.depositAmount) {
      const deposit = parseFloat(formData.depositAmount);
      amountPerPayment = (total - deposit) / (payments - 1);
    }
    return amountPerPayment;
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tuition Plans</h1>
          <p className="text-gray-600">Create payment plans for enrollment</p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition flex items-center gap-2"
        >
          <span>+</span> Create Plan
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      {/* Plans Grid */}
      {plans.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">📋</span>
          </div>
          <h3 className="font-medium text-gray-900 mb-1">No tuition plans yet</h3>
          <p className="text-gray-500 mb-4">Create your first plan to start accepting payments.</p>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
          >
            Create Plan
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`bg-white rounded-lg border p-4 ${
                plan.isActive ? 'border-gray-200' : 'border-gray-100 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{plan.name}</h3>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    plan.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                  }`}>
                    {plan.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <span className="text-xs px-2 py-1 bg-purple-100 text-purple-700 rounded-full">
                  {getPlanTypeLabel(plan.planType)}
                </span>
              </div>

              {plan.description && (
                <p className="text-sm text-gray-600 mb-3">{plan.description}</p>
              )}

              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Total</span>
                  <span className="font-medium text-gray-900">{formatCurrency(plan.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Payments</span>
                  <span className="font-medium text-gray-900">{plan.numberOfPayments}x</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Per Payment</span>
                  <span className="font-medium text-gray-900">
                    {formatCurrency(plan.totalAmount / plan.numberOfPayments)}
                  </span>
                </div>
                {plan.requiresDeposit && (
                  <div className="flex justify-between">
                    <span className="text-gray-600">Deposit</span>
                    <span className="font-medium text-gray-900">{formatCurrency(plan.depositAmount)}</span>
                  </div>
                )}
              </div>

              <div className="flex gap-2 mt-4 pt-3 border-t border-gray-100">
                <button
                  onClick={() => openEditModal(plan)}
                  className="flex-1 px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                >
                  Edit
                </button>
                <button
                  onClick={() => togglePlanStatus(plan)}
                  className={`flex-1 px-3 py-1.5 text-sm font-medium rounded-lg transition ${
                    plan.isActive
                      ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                      : 'bg-green-100 text-green-700 hover:bg-green-200'
                  }`}
                >
                  {plan.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">
              {editingPlan ? 'Edit Plan' : 'Create Tuition Plan'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  placeholder="e.g., Annual Tuition 2024-25"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  rows={2}
                  placeholder="Optional description..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Type *</label>
                <select
                  value={formData.planType}
                  onChange={(e) => {
                    const type = e.target.value;
                    let numberOfPayments = formData.numberOfPayments;
                    if (type === 'PAY_IN_FULL') numberOfPayments = '1';
                    else if (type === 'TWO_PAY') numberOfPayments = '2';
                    else if (type === 'MONTHLY') numberOfPayments = '10';
                    setFormData({ ...formData, planType: type, numberOfPayments });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                >
                  <option value="PAY_IN_FULL">Pay in Full</option>
                  <option value="MONTHLY">Monthly Payments</option>
                  <option value="TWO_PAY">2-Pay (Semester)</option>
                  <option value="CUSTOM">Custom Schedule</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Amount *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                    <input
                      type="number"
                      required
                      step="0.01"
                      min="1"
                      value={formData.totalAmount}
                      onChange={(e) => setFormData({ ...formData, totalAmount: e.target.value })}
                      className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      placeholder="0.00"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1"># of Payments *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="24"
                    value={formData.numberOfPayments}
                    onChange={(e) => setFormData({ ...formData, numberOfPayments: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    disabled={formData.planType === 'PAY_IN_FULL'}
                  />
                </div>
              </div>

              {formData.planType !== 'PAY_IN_FULL' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Months Between Payments</label>
                  <select
                    value={formData.monthsBetweenPayments}
                    onChange={(e) => setFormData({ ...formData, monthsBetweenPayments: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="1">Every Month</option>
                    <option value="2">Every 2 Months</option>
                    <option value="3">Every 3 Months</option>
                    <option value="6">Every 6 Months</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="requiresDeposit"
                  checked={formData.requiresDeposit}
                  onChange={(e) => setFormData({ ...formData, requiresDeposit: e.target.checked })}
                  className="rounded text-purple-600"
                />
                <label htmlFor="requiresDeposit" className="text-sm text-gray-700">
                  Requires deposit (first payment is different amount)
                </label>
              </div>

              {formData.requiresDeposit && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Deposit Amount</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={formData.depositAmount}
                      onChange={(e) => setFormData({ ...formData, depositAmount: e.target.value })}
                      className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                      placeholder="0.00"
                    />
                  </div>
                </div>
              )}

              {/* Preview */}
              {calculatePaymentAmount() && (
                <div className="bg-purple-50 rounded-lg p-4">
                  <p className="text-sm font-medium text-purple-900 mb-2">Payment Preview</p>
                  <p className="text-sm text-purple-700">
                    {formData.requiresDeposit && formData.depositAmount && (
                      <>Deposit: ${parseFloat(formData.depositAmount).toFixed(2)}, then </>
                    )}
                    {formData.requiresDeposit 
                      ? parseInt(formData.numberOfPayments) - 1 
                      : formData.numberOfPayments} payments of ${calculatePaymentAmount().toFixed(2)}
                  </p>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingPlan ? 'Update Plan' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
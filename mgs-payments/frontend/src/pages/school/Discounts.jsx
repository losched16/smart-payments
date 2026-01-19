import React, { useEffect, useState } from 'react';

export default function Discounts() {
  const [discounts, setDiscounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingDiscount, setEditingDiscount] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    code: '',
    discountType: 'PERCENTAGE',
    percentOff: '',
    amountOff: '',
    maxUses: '',
    maxUsesPerContact: '',
    validUntil: '',
    appliesToTuition: true,
    appliesToProducts: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadDiscounts();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadDiscounts = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/discounts`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load discounts');
      }

      const data = await response.json();
      setDiscounts(data.discounts || []);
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
    setEditingDiscount(null);
    setFormData({
      name: '',
      description: '',
      code: '',
      discountType: 'PERCENTAGE',
      percentOff: '',
      amountOff: '',
      maxUses: '',
      maxUsesPerContact: '',
      validUntil: '',
      appliesToTuition: true,
      appliesToProducts: false,
    });
    setShowModal(true);
  };

  const openEditModal = (discount) => {
    setEditingDiscount(discount);
    setFormData({
      name: discount.name,
      description: discount.description || '',
      code: discount.code || '',
      discountType: discount.discountType,
      percentOff: discount.percentOff?.toString() || '',
      amountOff: discount.amountOff ? (discount.amountOff / 100).toString() : '',
      maxUses: discount.maxUses?.toString() || '',
      maxUsesPerContact: discount.maxUsesPerContact?.toString() || '',
      validUntil: discount.validUntil ? discount.validUntil.split('T')[0] : '',
      appliesToTuition: discount.appliesToTuition,
      appliesToProducts: discount.appliesToProducts,
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const url = editingDiscount
        ? `${import.meta.env.VITE_API_URL || ''}/api/school/discounts/${editingDiscount.id}`
        : `${import.meta.env.VITE_API_URL || ''}/api/school/discounts`;

      const body = {
        name: formData.name,
        description: formData.description || undefined,
        code: formData.code ? formData.code.toUpperCase() : undefined,
        discountType: formData.discountType,
        percentOff: formData.discountType === 'PERCENTAGE' ? parseFloat(formData.percentOff) : undefined,
        amountOff: formData.discountType === 'FIXED_AMOUNT' ? Math.round(parseFloat(formData.amountOff) * 100) : undefined,
        maxUses: formData.maxUses ? parseInt(formData.maxUses) : undefined,
        maxUsesPerContact: formData.maxUsesPerContact ? parseInt(formData.maxUsesPerContact) : undefined,
        validUntil: formData.validUntil ? new Date(formData.validUntil).toISOString() : undefined,
        appliesToTuition: formData.appliesToTuition,
        appliesToProducts: formData.appliesToProducts,
      };

      const response = await fetch(url, {
        method: editingDiscount ? 'PATCH' : 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save discount');
      }

      setShowModal(false);
      await loadDiscounts();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleDiscountStatus = async (discount) => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/discounts/${discount.id}`,
        {
          method: 'PATCH',
          headers: getAuthHeaders(),
          body: JSON.stringify({ isActive: !discount.isActive }),
        }
      );

      if (!response.ok) throw new Error('Failed to update');
      await loadDiscounts();
    } catch (err) {
      alert(err.message);
    }
  };

  const getStatusBadge = (discount) => {
    if (!discount.isActive) {
      return <span className="px-2 py-1 text-xs bg-gray-100 text-gray-600 rounded-full">Inactive</span>;
    }
    if (discount.validUntil && new Date(discount.validUntil) < new Date()) {
      return <span className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded-full">Expired</span>;
    }
    if (discount.maxUses && discount.usesCount >= discount.maxUses) {
      return <span className="px-2 py-1 text-xs bg-yellow-100 text-yellow-700 rounded-full">Max Used</span>;
    }
    return <span className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded-full">Active</span>;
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
          <h1 className="text-2xl font-bold text-gray-900">Discounts</h1>
          <p className="text-gray-600">Financial aid, sibling discounts, and promo codes</p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition flex items-center gap-2"
        >
          <span>+</span> Create Discount
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
      )}

      {/* Discounts Grid */}
      {discounts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">🏷️</span>
          </div>
          <h3 className="font-medium text-gray-900 mb-1">No discounts yet</h3>
          <p className="text-gray-500 mb-4">Create discounts for financial aid, siblings, or promotions.</p>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
          >
            Create Discount
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {discounts.map((discount) => (
            <div
              key={discount.id}
              className={`bg-white rounded-lg border p-4 ${
                discount.isActive ? 'border-gray-200' : 'border-gray-100 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900">{discount.name}</h3>
                  {discount.code && (
                    <code className="text-xs bg-gray-100 px-2 py-0.5 rounded text-purple-600 font-mono">
                      {discount.code}
                    </code>
                  )}
                </div>
                {getStatusBadge(discount)}
              </div>

              {discount.description && (
                <p className="text-sm text-gray-600 mb-3">{discount.description}</p>
              )}

              <div className="text-2xl font-bold text-green-600 mb-3">
                {discount.discountType === 'PERCENTAGE'
                  ? `${discount.percentOff}% OFF`
                  : `${formatCurrency(discount.amountOff)} OFF`}
              </div>

              <div className="space-y-1 text-sm text-gray-600 mb-3">
                {discount.maxUses && (
                  <p>Used: {discount.usesCount || 0} / {discount.maxUses}</p>
                )}
                {discount.validUntil && (
                  <p>Expires: {new Date(discount.validUntil).toLocaleDateString()}</p>
                )}
                <p>
                  Applies to: {[
                    discount.appliesToTuition && 'Tuition',
                    discount.appliesToProducts && 'Products'
                  ].filter(Boolean).join(', ') || 'None'}
                </p>
              </div>

              <div className="flex gap-2 pt-3 border-t border-gray-100">
                <button
                  onClick={() => openEditModal(discount)}
                  className="flex-1 px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                >
                  Edit
                </button>
                <button
                  onClick={() => toggleDiscountStatus(discount)}
                  className={`flex-1 px-3 py-1.5 text-sm font-medium rounded-lg transition ${
                    discount.isActive
                      ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                      : 'bg-green-100 text-green-700 hover:bg-green-200'
                  }`}
                >
                  {discount.isActive ? 'Deactivate' : 'Activate'}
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
              {editingDiscount ? 'Edit Discount' : 'Create Discount'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Discount Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="e.g., Sibling Discount, Staff Child"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  rows={2}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Promo Code (optional)</label>
                <input
                  type="text"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono"
                  placeholder="SAVE10"
                />
                <p className="text-xs text-gray-500 mt-1">Leave blank if discount is applied manually</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Discount Type *</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="discountType"
                      value="PERCENTAGE"
                      checked={formData.discountType === 'PERCENTAGE'}
                      onChange={(e) => setFormData({ ...formData, discountType: e.target.value })}
                      className="text-purple-600"
                    />
                    <span className="text-sm">Percentage</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="discountType"
                      value="FIXED_AMOUNT"
                      checked={formData.discountType === 'FIXED_AMOUNT'}
                      onChange={(e) => setFormData({ ...formData, discountType: e.target.value })}
                      className="text-purple-600"
                    />
                    <span className="text-sm">Fixed Amount</span>
                  </label>
                </div>
              </div>

              {formData.discountType === 'PERCENTAGE' ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Percent Off *</label>
                  <div className="relative">
                    <input
                      type="number"
                      required
                      min="1"
                      max="100"
                      value={formData.percentOff}
                      onChange={(e) => setFormData({ ...formData, percentOff: e.target.value })}
                      className="w-full px-3 py-2 pr-8 border border-gray-300 rounded-lg"
                      placeholder="10"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">%</span>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Amount Off *</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                    <input
                      type="number"
                      required
                      min="1"
                      step="0.01"
                      value={formData.amountOff}
                      onChange={(e) => setFormData({ ...formData, amountOff: e.target.value })}
                      className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                      placeholder="100.00"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Max Total Uses</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.maxUses}
                    onChange={(e) => setFormData({ ...formData, maxUses: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="Unlimited"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Max Per Family</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.maxUsesPerContact}
                    onChange={(e) => setFormData({ ...formData, maxUsesPerContact: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="Unlimited"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Expiration Date</label>
                <input
                  type="date"
                  value={formData.validUntil}
                  onChange={(e) => setFormData({ ...formData, validUntil: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Applies To</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.appliesToTuition}
                      onChange={(e) => setFormData({ ...formData, appliesToTuition: e.target.checked })}
                      className="rounded text-purple-600"
                    />
                    <span className="text-sm">Tuition</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.appliesToProducts}
                      onChange={(e) => setFormData({ ...formData, appliesToProducts: e.target.checked })}
                      className="rounded text-purple-600"
                    />
                    <span className="text-sm">Products</span>
                  </label>
                </div>
              </div>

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
                  {saving ? 'Saving...' : editingDiscount ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
import React, { useEffect, useState } from 'react';

export default function Products() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [filter, setFilter] = useState('all');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: 'OTHER',
    amount: '',
    allowCustomAmount: false,
    minAmount: '',
    maxAmount: '',
    allowQuantity: false,
    maxQuantityPerOrder: '',
    chargeSetupFee: false,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadProducts();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadProducts = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/products`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load products');
      }

      const data = await response.json();
      setProducts(data.products || []);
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

  const categoryIcons = {
    EVENT_TICKET: '🎟️',
    DONATION: '💝',
    FEE: '📋',
    MERCHANDISE: '🛍️',
    OTHER: '📦',
  };

  const categoryLabels = {
    EVENT_TICKET: 'Event/Ticket',
    DONATION: 'Donation',
    FEE: 'Fee',
    MERCHANDISE: 'Merchandise',
    OTHER: 'Other',
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      description: '',
      category: 'OTHER',
      amount: '',
      allowCustomAmount: false,
      minAmount: '',
      maxAmount: '',
      allowQuantity: false,
      maxQuantityPerOrder: '',
      chargeSetupFee: false,
    });
    setShowModal(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      description: product.description || '',
      category: product.category,
      amount: (product.amount / 100).toString(),
      allowCustomAmount: product.allowCustomAmount,
      minAmount: product.minAmount ? (product.minAmount / 100).toString() : '',
      maxAmount: product.maxAmount ? (product.maxAmount / 100).toString() : '',
      allowQuantity: product.allowQuantity,
      maxQuantityPerOrder: product.maxQuantityPerOrder?.toString() || '',
      chargeSetupFee: product.chargeSetupFee,
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const url = editingProduct
        ? `${import.meta.env.VITE_API_URL || ''}/api/school/products/${editingProduct.id}`
        : `${import.meta.env.VITE_API_URL || ''}/api/school/products`;

      const response = await fetch(url, {
        method: editingProduct ? 'PATCH' : 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          name: formData.name,
          description: formData.description || undefined,
          category: formData.category,
          amount: Math.round(parseFloat(formData.amount) * 100),
          allowCustomAmount: formData.allowCustomAmount,
          minAmount: formData.minAmount ? Math.round(parseFloat(formData.minAmount) * 100) : undefined,
          maxAmount: formData.maxAmount ? Math.round(parseFloat(formData.maxAmount) * 100) : undefined,
          allowQuantity: formData.allowQuantity,
          maxQuantityPerOrder: formData.maxQuantityPerOrder ? parseInt(formData.maxQuantityPerOrder) : undefined,
          chargeSetupFee: formData.chargeSetupFee,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save product');
      }

      setShowModal(false);
      await loadProducts();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleProductStatus = async (product) => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/products/${product.id}`,
        {
          method: 'PATCH',
          headers: getAuthHeaders(),
          body: JSON.stringify({ isActive: !product.isActive }),
        }
      );

      if (!response.ok) {
        throw new Error('Failed to update product');
      }

      await loadProducts();
    } catch (err) {
      alert(err.message);
    }
  };

  const filteredProducts = products.filter((p) => {
    if (filter === 'all') return true;
    return p.category === filter;
  });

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
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <p className="text-gray-600">Events, donations, fees, and merchandise</p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition flex items-center gap-2"
        >
          <span>+</span> Add Product
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setFilter('all')}
          className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition ${
            filter === 'all'
              ? 'bg-purple-600 text-white'
              : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
          }`}
        >
          All
        </button>
        {Object.keys(categoryIcons).map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition ${
              filter === cat
                ? 'bg-purple-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {categoryIcons[cat]} {categoryLabels[cat]}
          </button>
        ))}
      </div>

      {/* Products Grid */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">📦</span>
          </div>
          <h3 className="font-medium text-gray-900 mb-1">No products yet</h3>
          <p className="text-gray-500 mb-4">Add products like event tickets, donations, or fees.</p>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
          >
            Add Product
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((product) => (
            <div
              key={product.id}
              className={`bg-white rounded-lg border p-4 ${
                product.isActive ? 'border-gray-200' : 'border-gray-100 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{categoryIcons[product.category]}</span>
                  <div>
                    <h3 className="font-semibold text-gray-900">{product.name}</h3>
                    <span className="text-xs text-gray-500">{categoryLabels[product.category]}</span>
                  </div>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${
                  product.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                }`}>
                  {product.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>

              {product.description && (
                <p className="text-sm text-gray-600 mb-3">{product.description}</p>
              )}

              <div className="mb-3">
                <p className="text-2xl font-bold text-gray-900">
                  {product.allowCustomAmount ? 'Custom' : formatCurrency(product.amount)}
                </p>
                {product.allowCustomAmount && product.minAmount && (
                  <p className="text-sm text-gray-500">
                    Min: {formatCurrency(product.minAmount)}
                    {product.maxAmount && ` • Max: ${formatCurrency(product.maxAmount)}`}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-1 mb-3">
                {product.allowQuantity && (
                  <span className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded-full">
                    Qty {product.maxQuantityPerOrder ? `(max ${product.maxQuantityPerOrder})` : ''}
                  </span>
                )}
                {product.chargeSetupFee && (
                  <span className="text-xs px-2 py-1 bg-purple-100 text-purple-700 rounded-full">
                    +Setup Fee
                  </span>
                )}
              </div>

              <div className="flex gap-2 pt-3 border-t border-gray-100">
                <button
                  onClick={() => openEditModal(product)}
                  className="flex-1 px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                >
                  Edit
                </button>
                <button
                  onClick={() => toggleProductStatus(product)}
                  className={`flex-1 px-3 py-1.5 text-sm font-medium rounded-lg transition ${
                    product.isActive
                      ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                      : 'bg-green-100 text-green-700 hover:bg-green-200'
                  }`}
                >
                  {product.isActive ? 'Deactivate' : 'Activate'}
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
              {editingProduct ? 'Edit Product' : 'Add Product'}
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  placeholder="e.g., Spring Concert Tickets"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  rows={2}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
                <select
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                >
                  {Object.keys(categoryIcons).map((cat) => (
                    <option key={cat} value={cat}>
                      {categoryIcons[cat]} {categoryLabels[cat]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Price *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                  <input
                    type="number"
                    required={!formData.allowCustomAmount}
                    step="0.01"
                    min="0"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                    placeholder="0.00"
                    disabled={formData.allowCustomAmount}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="allowCustomAmount"
                  checked={formData.allowCustomAmount}
                  onChange={(e) => setFormData({ ...formData, allowCustomAmount: e.target.checked })}
                  className="rounded text-purple-600"
                />
                <label htmlFor="allowCustomAmount" className="text-sm text-gray-700">
                  Allow custom amount (for donations)
                </label>
              </div>

              {formData.allowCustomAmount && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Min Amount</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formData.minAmount}
                        onChange={(e) => setFormData({ ...formData, minAmount: e.target.value })}
                        className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                        placeholder="1.00"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Max Amount</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formData.maxAmount}
                        onChange={(e) => setFormData({ ...formData, maxAmount: e.target.value })}
                        className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                        placeholder="No limit"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="allowQuantity"
                  checked={formData.allowQuantity}
                  onChange={(e) => setFormData({ ...formData, allowQuantity: e.target.checked })}
                  className="rounded text-purple-600"
                />
                <label htmlFor="allowQuantity" className="text-sm text-gray-700">
                  Allow quantity selection
                </label>
              </div>

              {formData.allowQuantity && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Max Quantity per Order</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.maxQuantityPerOrder}
                    onChange={(e) => setFormData({ ...formData, maxQuantityPerOrder: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="No limit"
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="chargeSetupFee"
                  checked={formData.chargeSetupFee}
                  onChange={(e) => setFormData({ ...formData, chargeSetupFee: e.target.checked })}
                  className="rounded text-purple-600"
                />
                <label htmlFor="chargeSetupFee" className="text-sm text-gray-700">
                  Charge $25 setup fee (goes to agency)
                </label>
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
                  {saving ? 'Saving...' : editingProduct ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
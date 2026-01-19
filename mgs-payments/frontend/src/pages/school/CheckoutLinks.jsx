import React, { useEffect, useState } from 'react';

export default function CheckoutLinks() {
  const [links, setLinks] = useState([]);
  const [tuitionPlans, setTuitionPlans] = useState([]);
  const [products, setProducts] = useState([]);
  const [families, setFamilies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);
  const [linkType, setLinkType] = useState('tuition');
  const [formData, setFormData] = useState({
    tuitionPlanId: '',
    productId: '',
    parentId: '',
    studentId: '',
    amount: '',
    description: '',
    quantity: 1,
    allowPaymentPlanChoice: true,
    expiresIn: '7',
  });
  const [saving, setSaving] = useState(false);
  const [createdLink, setCreatedLink] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadData = async () => {
    try {
      const [linksRes, plansRes, productsRes, familiesRes] = await Promise.all([
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/checkout-links`, { headers: getAuthHeaders() }),
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/tuition-plans`, { headers: getAuthHeaders() }),
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/products`, { headers: getAuthHeaders() }),
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/families`, { headers: getAuthHeaders() }),
      ]);

      if (linksRes.status === 401) {
        window.location.href = '/school/login';
        return;
      }

      const [linksData, plansData, productsData, familiesData] = await Promise.all([
        linksRes.json(),
        plansRes.json(),
        productsRes.json(),
        familiesRes.json(),
      ]);

      setLinks(linksData.links || []);
      setTuitionPlans((plansData.plans || []).filter(p => p.isActive));
      setProducts((productsData.products || []).filter(p => p.isActive));
      setFamilies(familiesData.families || []);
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

  const getStatusBadge = (link) => {
    if (link.usedAt) {
      return <span className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded-full">Used</span>;
    }
    if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
      return <span className="px-2 py-1 text-xs bg-gray-100 text-gray-600 rounded-full">Expired</span>;
    }
    return <span className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded-full">Active</span>;
  };

  const openCreateModal = () => {
    setLinkType('tuition');
    setFormData({
      tuitionPlanId: '',
      productId: '',
      parentId: '',
      studentId: '',
      amount: '',
      description: '',
      quantity: 1,
      allowPaymentPlanChoice: true,
      expiresIn: '7',
    });
    setCreatedLink(null);
    setShowModal(true);
  };

  const copyLink = async (link) => {
    const url = `${window.location.origin}/checkout/${link.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(link.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      alert('Failed to copy link');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      let body = {
        expiresIn: parseInt(formData.expiresIn),
      };

      if (formData.parentId) body.parentId = formData.parentId;
      if (formData.studentId) body.studentId = formData.studentId;

      if (linkType === 'tuition') {
        body.tuitionPlanId = formData.tuitionPlanId;
        body.allowPaymentPlanChoice = formData.allowPaymentPlanChoice;
      } else if (linkType === 'product') {
        body.productId = formData.productId;
        body.quantity = formData.quantity;
      } else {
        body.amount = Math.round(parseFloat(formData.amount) * 100);
        body.description = formData.description;
      }

      const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/checkout-links`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to create link');
      }

      const data = await response.json();
      setCreatedLink(data.link);
      await loadData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const selectedParent = families.find(f => f.id === formData.parentId);
  const selectedPlan = tuitionPlans.find(p => p.id === formData.tuitionPlanId);
  const selectedProduct = products.find(p => p.id === formData.productId);

  const filteredLinks = links.filter(link => {
    if (filter === 'all') return true;
    if (filter === 'active') return !link.usedAt && (!link.expiresAt || new Date(link.expiresAt) > new Date());
    if (filter === 'used') return link.usedAt;
    if (filter === 'expired') return !link.usedAt && link.expiresAt && new Date(link.expiresAt) < new Date();
    return true;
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
          <h1 className="text-2xl font-bold text-gray-900">Checkout Links</h1>
          <p className="text-gray-600">Generate secure payment links for parents</p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition flex items-center gap-2"
        >
          <span>+</span> Create Link
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {['all', 'active', 'used', 'expired'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition ${
              filter === f
                ? 'bg-purple-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* Links Table */}
      {filteredLinks.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">🔗</span>
          </div>
          <h3 className="font-medium text-gray-900 mb-1">No checkout links yet</h3>
          <p className="text-gray-500 mb-4">Create a link to share with parents.</p>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
          >
            Create Link
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">For</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Expires</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredLinks.map((link) => (
                  <tr key={link.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4">
                      <p className="font-medium text-gray-900">{link.description}</p>
                      <p className="text-sm text-gray-500">{formatDate(link.createdAt)}</p>
                    </td>
                    <td className="px-4 py-4 font-medium text-gray-900">
                      {formatCurrency(link.amount)}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {link.parent ? `${link.parent.firstName} ${link.parent.lastName}` : 'Anyone'}
                      {link.student && (
                        <span className="block text-gray-400">
                          {link.student.firstName} {link.student.lastName}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {formatDate(link.expiresAt)}
                    </td>
                    <td className="px-4 py-4">
                      {getStatusBadge(link)}
                    </td>
                    <td className="px-4 py-4">
                      {!link.usedAt && (!link.expiresAt || new Date(link.expiresAt) > new Date()) && (
                        <button
                          onClick={() => copyLink(link)}
                          className={`px-3 py-1 text-sm font-medium rounded-lg transition ${
                            copiedId === link.id
                              ? 'bg-green-100 text-green-700'
                              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                          }`}
                        >
                          {copiedId === link.id ? '✓ Copied' : 'Copy Link'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Link Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-lg shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6">
            {createdLink ? (
              // Success Screen
              <div className="text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <span className="text-3xl">✓</span>
                </div>
                <h2 className="text-lg font-semibold text-gray-900 mb-2">Link Created!</h2>
                <p className="text-gray-600 mb-4">Share this link with the parent:</p>
                <div className="bg-gray-50 rounded-lg p-4 mb-4">
                  <code className="text-sm break-all text-purple-600">
                    {window.location.origin}/checkout/{createdLink.token}
                  </code>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(`${window.location.origin}/checkout/${createdLink.token}`);
                      setCopiedId('new');
                      setTimeout(() => setCopiedId(null), 2000);
                    }}
                    className={`flex-1 px-4 py-2 rounded-lg font-medium transition ${
                      copiedId === 'new'
                        ? 'bg-green-600 text-white'
                        : 'bg-purple-600 text-white hover:bg-purple-700'
                    }`}
                  >
                    {copiedId === 'new' ? '✓ Copied!' : 'Copy Link'}
                  </button>
                  <button
                    onClick={() => setShowModal(false)}
                    className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              // Create Form
              <>
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Create Checkout Link</h2>

                {/* Link Type Selector */}
                <div className="flex gap-2 mb-4">
                  {[
                    { id: 'tuition', label: '📋 Tuition' },
                    { id: 'product', label: '🎟️ Product' },
                    { id: 'custom', label: '💵 Custom' },
                  ].map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      onClick={() => setLinkType(type.id)}
                      className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition ${
                        linkType === type.id
                          ? 'bg-purple-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {type.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Tuition Type */}
                  {linkType === 'tuition' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Tuition Plan *</label>
                        <select
                          required
                          value={formData.tuitionPlanId}
                          onChange={(e) => setFormData({ ...formData, tuitionPlanId: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        >
                          <option value="">Select a plan...</option>
                          {tuitionPlans.map((plan) => (
                            <option key={plan.id} value={plan.id}>
                              {plan.name} - {formatCurrency(plan.totalAmount)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="allowChoice"
                          checked={formData.allowPaymentPlanChoice}
                          onChange={(e) => setFormData({ ...formData, allowPaymentPlanChoice: e.target.checked })}
                          className="rounded text-purple-600"
                        />
                        <label htmlFor="allowChoice" className="text-sm text-gray-700">
                          Allow parent to choose payment schedule
                        </label>
                      </div>
                    </>
                  )}

                  {/* Product Type */}
                  {linkType === 'product' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Product *</label>
                        <select
                          required
                          value={formData.productId}
                          onChange={(e) => setFormData({ ...formData, productId: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        >
                          <option value="">Select a product...</option>
                          {products.map((product) => (
                            <option key={product.id} value={product.id}>
                              {product.name} - {formatCurrency(product.amount)}
                            </option>
                          ))}
                        </select>
                      </div>
                      {selectedProduct?.allowQuantity && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                          <input
                            type="number"
                            min="1"
                            max={selectedProduct.maxQuantityPerOrder || 99}
                            value={formData.quantity}
                            onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 1 })}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                          />
                        </div>
                      )}
                    </>
                  )}

                  {/* Custom Type */}
                  {linkType === 'custom' && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Amount *</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                          <input
                            type="number"
                            required
                            step="0.01"
                            min="0.50"
                            value={formData.amount}
                            onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                            className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                            placeholder="0.00"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
                        <input
                          type="text"
                          required
                          value={formData.description}
                          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                          placeholder="e.g., Field trip fee"
                        />
                      </div>
                    </>
                  )}

                  {/* Common Fields */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">For Family (Optional)</label>
                    <select
                      value={formData.parentId}
                      onChange={(e) => setFormData({ ...formData, parentId: e.target.value, studentId: '' })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    >
                      <option value="">Anyone can use this link</option>
                      {families.map((family) => (
                        <option key={family.id} value={family.id}>
                          {family.firstName} {family.lastName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedParent?.students?.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">For Student</label>
                      <select
                        value={formData.studentId}
                        onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      >
                        <option value="">Select student...</option>
                        {selectedParent.students.map((student) => (
                          <option key={student.id} value={student.id}>
                            {student.firstName} {student.lastName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Link Expires In</label>
                    <select
                      value={formData.expiresIn}
                      onChange={(e) => setFormData({ ...formData, expiresIn: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    >
                      <option value="1">24 hours</option>
                      <option value="3">3 days</option>
                      <option value="7">7 days</option>
                      <option value="14">14 days</option>
                      <option value="30">30 days</option>
                    </select>
                  </div>

                  {/* Amount Summary */}
                  {(selectedPlan || selectedProduct || formData.amount) && (
                    <div className="bg-purple-50 rounded-lg p-4">
                      <p className="text-sm font-medium text-purple-900 mb-1">Payment Amount</p>
                      <p className="text-2xl font-bold text-purple-700">
                        {linkType === 'tuition' && selectedPlan && formatCurrency(selectedPlan.totalAmount)}
                        {linkType === 'product' && selectedProduct && formatCurrency(selectedProduct.amount * formData.quantity)}
                        {linkType === 'custom' && formData.amount && `$${parseFloat(formData.amount).toFixed(2)}`}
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
                      {saving ? 'Creating...' : 'Create Link'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
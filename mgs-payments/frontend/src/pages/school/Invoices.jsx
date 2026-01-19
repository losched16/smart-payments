import React, { useEffect, useState } from 'react';

export default function Invoices() {
  const [invoices, setInvoices] = useState([]);
  const [families, setFamilies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState('all');
  const [copiedId, setCopiedId] = useState(null);
  const [formData, setFormData] = useState({
    parentId: '',
    studentId: '',
    dueDate: '',
    notes: '',
    items: [{ description: '', quantity: 1, unitAmount: '' }],
  });
  const [saving, setSaving] = useState(false);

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
      const [invoicesRes, familiesRes] = await Promise.all([
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/invoices`, { headers: getAuthHeaders() }),
        fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/families`, { headers: getAuthHeaders() }),
      ]);

      if (!invoicesRes.ok || !familiesRes.ok) {
        if (invoicesRes.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load data');
      }

      const invoicesData = await invoicesRes.json();
      const familiesData = await familiesRes.json();

      setInvoices(invoicesData.invoices || []);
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

  const statusColors = {
    DRAFT: 'bg-gray-100 text-gray-700',
    SENT: 'bg-blue-100 text-blue-700',
    VIEWED: 'bg-purple-100 text-purple-700',
    PAID: 'bg-green-100 text-green-700',
    PARTIALLY_PAID: 'bg-yellow-100 text-yellow-700',
    OVERDUE: 'bg-red-100 text-red-700',
    CANCELLED: 'bg-gray-100 text-gray-500',
  };

  const openCreateModal = () => {
    setFormData({
      parentId: '',
      studentId: '',
      dueDate: '',
      notes: '',
      items: [{ description: '', quantity: 1, unitAmount: '' }],
    });
    setShowModal(true);
  };

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { description: '', quantity: 1, unitAmount: '' }],
    });
  };

  const removeItem = (index) => {
    if (formData.items.length === 1) return;
    setFormData({
      ...formData,
      items: formData.items.filter((_, i) => i !== index),
    });
  };

  const updateItem = (index, field, value) => {
    const newItems = [...formData.items];
    newItems[index] = { ...newItems[index], [field]: value };
    setFormData({ ...formData, items: newItems });
  };

  const calculateTotal = () => {
    return formData.items.reduce((sum, item) => {
      const amount = parseFloat(item.unitAmount) || 0;
      return sum + amount * item.quantity;
    }, 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/school/invoices`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          parentId: formData.parentId,
          studentId: formData.studentId || undefined,
          dueDate: formData.dueDate ? new Date(formData.dueDate).toISOString() : undefined,
          notes: formData.notes || undefined,
          items: formData.items.map((item) => ({
            description: item.description,
            quantity: item.quantity,
            unitAmount: Math.round(parseFloat(item.unitAmount) * 100),
          })),
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to create invoice');
      }

      setShowModal(false);
      await loadData();
    } catch (err) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const sendInvoice = async (invoiceId) => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/invoices/${invoiceId}/send`,
        {
          method: 'POST',
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error('Failed to send invoice');

      const data = await response.json();

      // Copy payment link
      if (data.checkoutUrl) {
        await navigator.clipboard.writeText(data.checkoutUrl);
        setCopiedId(invoiceId);
        setTimeout(() => setCopiedId(null), 3000);
      }

      await loadData();
    } catch (err) {
      alert(err.message);
    }
  };

  const copyPaymentLink = async (invoice) => {
    if (!invoice.checkoutLink) return;

    const url = `${window.location.origin}/checkout/${invoice.checkoutLink.token}`;

    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(invoice.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      alert('Failed to copy link');
    }
  };

  const selectedParent = families.find((f) => f.id === formData.parentId);

  const filteredInvoices = invoices.filter((inv) => {
    if (filter === 'all') return true;
    return inv.status === filter;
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
          <h1 className="text-2xl font-bold text-gray-900">Invoices</h1>
          <p className="text-gray-600">Create and send invoices to parents</p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition flex items-center gap-2"
        >
          <span>+</span> Create Invoice
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
      )}

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {['all', 'DRAFT', 'SENT', 'PAID', 'OVERDUE'].map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition ${
              filter === status
                ? 'bg-purple-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            {status === 'all' ? 'All' : status.charAt(0) + status.slice(1).toLowerCase().replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Invoices Table */}
      {filteredInvoices.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">📄</span>
          </div>
          <h3 className="font-medium text-gray-900 mb-1">No invoices yet</h3>
          <p className="text-gray-500 mb-4">Create your first invoice to bill a parent.</p>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-purple-600 text-white rounded-lg font-medium hover:bg-purple-700 transition"
          >
            Create Invoice
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Invoice</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Parent</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Amount</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Due Date</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredInvoices.map((invoice) => (
                  <tr key={invoice.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4">
                      <p className="font-medium text-gray-900">#{invoice.invoiceNumber}</p>
                      <p className="text-sm text-gray-500">{formatDate(invoice.createdAt)}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-gray-900">
                        {invoice.parent?.firstName} {invoice.parent?.lastName}
                      </p>
                      <p className="text-sm text-gray-500">{invoice.parent?.email}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-gray-900">{formatCurrency(invoice.totalAmount)}</p>
                      {invoice.paidAmount > 0 && invoice.paidAmount < invoice.totalAmount && (
                        <p className="text-sm text-green-600">Paid: {formatCurrency(invoice.paidAmount)}</p>
                      )}
                    </td>
                    <td className="px-4 py-4 text-gray-600">{formatDate(invoice.dueDate)}</td>
                    <td className="px-4 py-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${statusColors[invoice.status]}`}>
                        {invoice.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        {invoice.status === 'DRAFT' && (
                          <button
                            onClick={() => sendInvoice(invoice.id)}
                            className="px-3 py-1 text-sm font-medium bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition"
                          >
                            Send
                          </button>
                        )}
                        {invoice.checkoutLink && invoice.status !== 'PAID' && (
                          <button
                            onClick={() => copyPaymentLink(invoice)}
                            className={`px-3 py-1 text-sm font-medium rounded-lg transition ${
                              copiedId === invoice.id
                                ? 'bg-green-100 text-green-700'
                                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                          >
                            {copiedId === invoice.id ? '✓ Copied' : 'Copy Link'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowModal(false)} />
          <div className="relative bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-gray-200">
              <h2 className="text-lg font-semibold text-gray-900">Create Invoice</h2>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {/* Parent Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bill To *</label>
                <select
                  required
                  value={formData.parentId}
                  onChange={(e) => setFormData({ ...formData, parentId: e.target.value, studentId: '' })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Select a parent...</option>
                  {families.map((family) => (
                    <option key={family.id} value={family.id}>
                      {family.firstName} {family.lastName} ({family.email})
                    </option>
                  ))}
                </select>
              </div>

              {/* Student Selection */}
              {selectedParent?.students?.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">For Student (Optional)</label>
                  <select
                    value={formData.studentId}
                    onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  >
                    <option value="">Not specific to a student</option>
                    {selectedParent.students.map((student) => (
                      <option key={student.id} value={student.id}>
                        {student.firstName} {student.lastName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Due Date */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Due Date</label>
                <input
                  type="date"
                  value={formData.dueDate}
                  onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                  min={new Date().toISOString().split('T')[0]}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              {/* Line Items */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">Line Items *</label>
                  <button type="button" onClick={addItem} className="text-sm text-purple-600 hover:underline">
                    + Add Item
                  </button>
                </div>

                <div className="space-y-3">
                  {formData.items.map((item, index) => (
                    <div key={index} className="flex gap-3 items-start p-3 bg-gray-50 rounded-lg">
                      <div className="flex-1">
                        <input
                          type="text"
                          required
                          value={item.description}
                          onChange={(e) => updateItem(index, 'description', e.target.value)}
                          placeholder="Description"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div className="w-20">
                        <input
                          type="number"
                          required
                          min="1"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, 'quantity', parseInt(e.target.value) || 1)}
                          placeholder="Qty"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        />
                      </div>
                      <div className="w-28">
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                          <input
                            type="number"
                            required
                            min="0.01"
                            step="0.01"
                            value={item.unitAmount}
                            onChange={(e) => updateItem(index, 'unitAmount', e.target.value)}
                            placeholder="0.00"
                            className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="w-24 text-right py-2 font-medium text-gray-900">
                        ${((parseFloat(item.unitAmount) || 0) * item.quantity).toFixed(2)}
                      </div>
                      {formData.items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeItem(index)}
                          className="p-2 text-gray-400 hover:text-red-600"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Total */}
              <div className="bg-gray-50 rounded-lg p-4 flex justify-between items-center">
                <span className="font-medium text-gray-700">Total</span>
                <span className="text-2xl font-bold text-gray-900">${calculateTotal().toFixed(2)}</span>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Additional notes for the parent..."
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !formData.parentId || formData.items.some((i) => !i.description || !i.unitAmount)}
                  className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
                >
                  {saving ? 'Creating...' : 'Create Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
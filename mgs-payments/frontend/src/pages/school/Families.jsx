import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

export default function Families() {
  const [families, setFamilies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [showModal, setShowModal] = useState(null);
  const [modalData, setModalData] = useState({});
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadFamilies();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadFamilies = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/families`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load families');
      }

      const data = await response.json();
      setFamilies(data.families || []);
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

  const handleRecordPayment = async () => {
    setActionLoading(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/payments/record-manual`,
        {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            parentId: modalData.parentId,
            subscriptionId: modalData.subscriptionId || undefined,
            amount: Math.round(parseFloat(modalData.amount) * 100),
            description: modalData.description,
            paymentMethod: modalData.paymentMethod,
            referenceNumber: modalData.referenceNumber || undefined,
            notes: modalData.notes || undefined,
          }),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to record payment');
      }

      setShowModal(null);
      setModalData({});
      await loadFamilies();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddStudent = async () => {
    setActionLoading(true);
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/students`,
        {
          method: 'POST',
          headers: getAuthHeaders(),
          body: JSON.stringify({
            parentId: modalData.parentId,
            firstName: modalData.firstName,
            lastName: modalData.lastName,
            grade: modalData.grade || undefined,
          }),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to add student');
      }

      setShowModal(null);
      setModalData({});
      await loadFamilies();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Filter families
  const filteredFamilies = families.filter((family) => {
    const matchesSearch = search === '' || 
      `${family.firstName} ${family.lastName}`.toLowerCase().includes(search.toLowerCase()) ||
      family.email.toLowerCase().includes(search.toLowerCase());

    if (!matchesSearch) return false;

    if (filter === 'active') {
      return family.students?.some(s => s.subscriptions?.some(sub => sub.status === 'ACTIVE'));
    }
    if (filter === 'completed') {
      return family.students?.some(s => s.subscriptions?.some(sub => sub.status === 'COMPLETED'));
    }
    if (filter === 'no-plan') {
      return !family.students?.some(s => s.subscriptions?.length > 0);
    }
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
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Families</h1>
        <p className="text-gray-600">Manage parents and students</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
          {error}
        </div>
      )}

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
          />
        </div>
        <div className="flex gap-2">
          {['all', 'active', 'completed', 'no-plan'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                filter === f
                  ? 'bg-purple-600 text-white'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {f === 'all' ? 'All' : f === 'active' ? 'Active Plan' : f === 'completed' ? 'Complete' : 'No Plan'}
            </button>
          ))}
        </div>
      </div>

      {/* Families List */}
      {filteredFamilies.length === 0 ? (
        <div className="bg-white rounded-lg border border-gray-200 p-8 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl">👨‍👩‍👧‍👦</span>
          </div>
          <h3 className="font-medium text-gray-900 mb-1">No families found</h3>
          <p className="text-gray-500">
            {search ? 'Try a different search term.' : 'Families will appear here when they make payments.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredFamilies.map((family) => (
            <div key={family.id} className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-purple-100 rounded-full flex items-center justify-center">
                    <span className="text-purple-600 font-semibold">
                      {family.firstName?.charAt(0)}{family.lastName?.charAt(0)}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {family.firstName} {family.lastName}
                    </h3>
                    <p className="text-sm text-gray-500">{family.email}</p>
                    {family.phone && <p className="text-sm text-gray-500">{family.phone}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {family.stripeCustomerId && (
                    <span className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded-full">
                      💳 Card on File
                    </span>
                  )}
                </div>
              </div>

              {/* Students */}
              {family.students?.length > 0 && (
                <div className="mb-4">
                  <p className="text-sm font-medium text-gray-700 mb-2">Students</p>
                  <div className="space-y-2">
                    {family.students.map((student) => (
                      <div key={student.id} className="flex items-center justify-between bg-gray-50 rounded-lg p-3">
                        <div>
                          <p className="font-medium text-gray-900">
                            {student.firstName} {student.lastName}
                            {student.grade && <span className="text-gray-500 ml-2">Grade {student.grade}</span>}
                          </p>
                          {student.subscriptions?.map((sub) => (
                            <Link
                              key={sub.id}
                              to={`/school/subscriptions/${sub.id}`}
                              className="text-sm text-purple-600 hover:underline"
                            >
                              {sub.tuitionPlan?.name} • {sub.paymentsCompleted}/{sub.totalPayments} payments
                            </Link>
                          ))}
                        </div>
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          student.subscriptions?.some(s => s.status === 'ACTIVE')
                            ? 'bg-green-100 text-green-700'
                            : student.subscriptions?.some(s => s.status === 'COMPLETED')
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}>
                          {student.subscriptions?.some(s => s.status === 'ACTIVE')
                            ? 'Active'
                            : student.subscriptions?.some(s => s.status === 'COMPLETED')
                            ? 'Completed'
                            : 'No Plan'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2 pt-3 border-t border-gray-100">
                <button
                  onClick={() => {
                    setShowModal('record-payment');
                    setModalData({ parentId: family.id, paymentMethod: 'CHECK' });
                  }}
                  className="px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                >
                  📝 Record Payment
                </button>
                {family.stripeCustomerId && (
                  <button
                    onClick={() => {
                      setShowModal('charge-card');
                      setModalData({ parentId: family.id });
                    }}
                    className="px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                  >
                    💳 Charge Card
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowModal('add-student');
                    setModalData({ parentId: family.id, lastName: family.lastName });
                  }}
                  className="px-3 py-1.5 text-sm font-medium bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
                >
                  ➕ Add Student
                </button>
                <Link
                  to={`/school/checkout-links?parent=${family.id}`}
                  className="px-3 py-1.5 text-sm font-medium bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition"
                >
                  🔗 Send Payment Link
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Record Payment Modal */}
      {showModal === 'record-payment' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowModal(null)} />
          <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Record Manual Payment</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Amount *</label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500">$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={modalData.amount || ''}
                    onChange={(e) => setModalData({ ...modalData, amount: e.target.value })}
                    className="w-full pl-7 pr-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="0.00"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description *</label>
                <input
                  type="text"
                  value={modalData.description || ''}
                  onChange={(e) => setModalData({ ...modalData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="e.g., Tuition payment - January"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Payment Method *</label>
                <select
                  value={modalData.paymentMethod || 'CHECK'}
                  onChange={(e) => setModalData({ ...modalData, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="CHECK">Check</option>
                  <option value="CASH">Cash</option>
                  <option value="WIRE">Wire Transfer</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Reference # (optional)</label>
                <input
                  type="text"
                  value={modalData.referenceNumber || ''}
                  onChange={(e) => setModalData({ ...modalData, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Check number, wire reference, etc."
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
                <textarea
                  value={modalData.notes || ''}
                  onChange={(e) => setModalData({ ...modalData, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  rows={2}
                  placeholder="Internal notes..."
                />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowModal(null)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleRecordPayment}
                disabled={actionLoading || !modalData.amount || !modalData.description}
                className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
              >
                {actionLoading ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Student Modal */}
      {showModal === 'add-student' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/50" onClick={() => setShowModal(null)} />
          <div className="relative bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Add Student</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">First Name *</label>
                <input
                  type="text"
                  value={modalData.firstName || ''}
                  onChange={(e) => setModalData({ ...modalData, firstName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Last Name *</label>
                <input
                  type="text"
                  value={modalData.lastName || ''}
                  onChange={(e) => setModalData({ ...modalData, lastName: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Grade (optional)</label>
                <input
                  type="text"
                  value={modalData.grade || ''}
                  onChange={(e) => setModalData({ ...modalData, grade: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="e.g., 5th, K, Pre-K"
                />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowModal(null)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleAddStudent}
                disabled={actionLoading || !modalData.firstName || !modalData.lastName}
                className="flex-1 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
              >
                {actionLoading ? 'Adding...' : 'Add Student'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
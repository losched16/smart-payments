import React, { useEffect, useState } from 'react';

export default function SchoolSettings() {
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [activeTab, setActiveTab] = useState('general');

  useEffect(() => {
    loadSettings();
  }, []);

  const getAuthHeaders = () => {
    const token = localStorage.getItem('school_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    };
  };

  const loadSettings = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/settings`,
        { headers: getAuthHeaders() }
      );

      if (!response.ok) {
        if (response.status === 401) {
          window.location.href = '/school/login';
          return;
        }
        throw new Error('Failed to load settings');
      }

      const data = await response.json();
      setSettings(data.settings);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async (updates) => {
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/school/settings`,
        {
          method: 'PATCH',
          headers: getAuthHeaders(),
          body: JSON.stringify(updates),
        }
      );

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to save settings');
      }

      const data = await response.json();
      setSettings(data.settings);
      setSuccess('Settings saved successfully!');
      setTimeout(() => setSuccess(null), 3000);

      // Update localStorage
      const schoolData = JSON.parse(localStorage.getItem('school_data') || '{}');
      localStorage.setItem('school_data', JSON.stringify({ ...schoolData, ...updates }));
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const connectStripe = async () => {
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || ''}/api/schools/connect/onboarding`,
        {
          method: 'POST',
          headers: getAuthHeaders(),
        }
      );

      if (!response.ok) throw new Error('Failed to start Stripe onboarding');

      const data = await response.json();
      window.location.href = data.url;
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const tabs = [
    { id: 'general', label: 'General', icon: '🏫' },
    { id: 'payments', label: 'Payments', icon: '💳' },
    { id: 'late-fees', label: 'Late Fees', icon: '⏰' },
    { id: 'ghl', label: 'GHL Integration', icon: '🔗' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
        <p className="text-gray-600">Configure your school's payment settings</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
      )}

      {success && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-green-700">{success}</div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition flex items-center gap-2 ${
              activeTab === tab.id
                ? 'bg-purple-600 text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <span>{tab.icon}</span>
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* General Tab */}
      {activeTab === 'general' && (
        <GeneralSettings settings={settings} onSave={saveSettings} saving={saving} />
      )}

      {/* Payments Tab */}
      {activeTab === 'payments' && (
        <PaymentsSettings settings={settings} onSave={saveSettings} saving={saving} onConnectStripe={connectStripe} />
      )}

      {/* Late Fees Tab */}
      {activeTab === 'late-fees' && (
        <LateFeeSettings settings={settings} onSave={saveSettings} saving={saving} />
      )}

      {/* GHL Tab */}
      {activeTab === 'ghl' && (
        <GHLSettings settings={settings} onSave={saveSettings} saving={saving} />
      )}
    </div>
  );
}

// General Settings Component
function GeneralSettings({ settings, onSave, saving }) {
  const [formData, setFormData] = useState({
    name: settings?.name || '',
    email: settings?.email || '',
    phone: settings?.phone || '',
    logoUrl: settings?.logoUrl || '',
    primaryColor: settings?.primaryColor || '#6D5DF3',
    confirmationRedirectUrl: settings?.confirmationRedirectUrl || '',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900">School Information</h2>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">School Name</label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            type="email"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
          <input
            type="tel"
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Logo URL</label>
        <input
          type="url"
          value={formData.logoUrl}
          onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value })}
          placeholder="https://..."
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
        {formData.logoUrl && (
          <img src={formData.logoUrl} alt="Preview" className="h-12 mt-2 object-contain" />
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Brand Color</label>
        <div className="flex items-center gap-3">
          <input
            type="color"
            value={formData.primaryColor}
            onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
            className="h-10 w-20 rounded border border-gray-300 cursor-pointer"
          />
          <input
            type="text"
            value={formData.primaryColor}
            onChange={(e) => setFormData({ ...formData, primaryColor: e.target.value })}
            className="w-28 px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Post-Payment Redirect URL</label>
        <input
          type="url"
          value={formData.confirmationRedirectUrl}
          onChange={(e) => setFormData({ ...formData, confirmationRedirectUrl: e.target.value })}
          placeholder="https://yourschool.com/thank-you"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg"
        />
        <p className="text-xs text-gray-500 mt-1">Optional: Redirect parents here after payment</p>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Changes'}
      </button>
    </form>
  );
}

// Payments Settings Component
function PaymentsSettings({ settings, onSave, saving, onConnectStripe }) {
  const [surcharge, setSurcharge] = useState(settings?.cardSurchargePercent || 3.0);

  return (
    <div className="space-y-6">
      {/* Stripe Connection */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Stripe Connection</h2>

        {settings?.stripeOnboardingComplete ? (
          <div className="flex items-center gap-3 p-4 bg-green-50 rounded-lg">
            <span className="text-2xl">✅</span>
            <div>
              <p className="font-medium text-green-800">Stripe Connected</p>
              <p className="text-sm text-green-700">You can accept payments</p>
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-3 p-4 bg-yellow-50 rounded-lg mb-4">
              <span className="text-2xl">⚠️</span>
              <div>
                <p className="font-medium text-yellow-800">Stripe Not Connected</p>
                <p className="text-sm text-yellow-700">Connect Stripe to start accepting payments</p>
              </div>
            </div>
            <button
              onClick={onConnectStripe}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
            >
              Connect Stripe Account
            </button>
          </div>
        )}
      </div>

      {/* Card Surcharge */}
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Card Processing Fee</h2>

        <div className="bg-blue-50 rounded-lg p-4 mb-4">
          <p className="text-sm text-blue-800">
            <strong>ACH (Bank Transfer):</strong> Free for parents<br />
            <strong>Credit/Debit Card:</strong> Surcharge added to cover processing fees
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Card Surcharge Percentage</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              value={surcharge}
              onChange={(e) => setSurcharge(parseFloat(e.target.value) || 0)}
              className="w-24 px-3 py-2 border border-gray-300 rounded-lg"
            />
            <span className="text-gray-600">%</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            This percentage is added to card payments to cover processing fees
          </p>
        </div>

        <button
          onClick={() => onSave({ cardSurchargePercent: surcharge })}
          disabled={saving}
          className="mt-4 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </div>
    </div>
  );
}

// Late Fee Settings Component
function LateFeeSettings({ settings, onSave, saving }) {
  const [formData, setFormData] = useState({
    lateFeeEnabled: settings?.lateFeeEnabled || false,
    lateFeeGraceDays: settings?.lateFeeGraceDays || 7,
    lateFeeType: settings?.lateFeeType || 'FIXED',
    lateFeeAmount: settings?.lateFeeType === 'PERCENTAGE' 
      ? settings?.lateFeeAmount || 5 
      : (settings?.lateFeeAmount || 2500) / 100,
    lateFeeMaxAmount: settings?.lateFeeMaxAmount ? settings.lateFeeMaxAmount / 100 : '',
    lateFeeAddToNext: settings?.lateFeeAddToNext !== false,
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      lateFeeEnabled: formData.lateFeeEnabled,
      lateFeeGraceDays: parseInt(formData.lateFeeGraceDays),
      lateFeeType: formData.lateFeeType,
      lateFeeAmount: formData.lateFeeType === 'PERCENTAGE'
        ? parseFloat(formData.lateFeeAmount)
        : Math.round(parseFloat(formData.lateFeeAmount) * 100),
      lateFeeMaxAmount: formData.lateFeeMaxAmount 
        ? Math.round(parseFloat(formData.lateFeeMaxAmount) * 100) 
        : null,
      lateFeeAddToNext: formData.lateFeeAddToNext,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900">Late Fee Settings</h2>

      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="lateFeeEnabled"
          checked={formData.lateFeeEnabled}
          onChange={(e) => setFormData({ ...formData, lateFeeEnabled: e.target.checked })}
          className="rounded text-purple-600"
        />
        <label htmlFor="lateFeeEnabled" className="text-sm font-medium text-gray-700">
          Enable automatic late fees
        </label>
      </div>

      {formData.lateFeeEnabled && (
        <>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Grace Period (Days)</label>
            <input
              type="number"
              min="0"
              max="30"
              value={formData.lateFeeGraceDays}
              onChange={(e) => setFormData({ ...formData, lateFeeGraceDays: e.target.value })}
              className="w-24 px-3 py-2 border border-gray-300 rounded-lg"
            />
            <p className="text-xs text-gray-500 mt-1">Days after due date before late fee applies</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fee Type</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="feeType"
                  value="FIXED"
                  checked={formData.lateFeeType === 'FIXED'}
                  onChange={(e) => setFormData({ ...formData, lateFeeType: e.target.value })}
                  className="text-purple-600"
                />
                <span className="text-sm">Fixed Amount ($)</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="feeType"
                  value="PERCENTAGE"
                  checked={formData.lateFeeType === 'PERCENTAGE'}
                  onChange={(e) => setFormData({ ...formData, lateFeeType: e.target.value })}
                  className="text-purple-600"
                />
                <span className="text-sm">Percentage (%)</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              {formData.lateFeeType === 'FIXED' ? 'Fee Amount' : 'Fee Percentage'}
            </label>
            <div className="flex items-center gap-2">
              {formData.lateFeeType === 'FIXED' && <span className="text-gray-500">$</span>}
              <input
                type="number"
                step={formData.lateFeeType === 'FIXED' ? '0.01' : '0.1'}
                min="0"
                value={formData.lateFeeAmount}
                onChange={(e) => setFormData({ ...formData, lateFeeAmount: e.target.value })}
                className="w-24 px-3 py-2 border border-gray-300 rounded-lg"
              />
              {formData.lateFeeType === 'PERCENTAGE' && <span className="text-gray-500">%</span>}
            </div>
          </div>

          {formData.lateFeeType === 'PERCENTAGE' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Maximum Fee (Cap)</label>
              <div className="flex items-center gap-2">
                <span className="text-gray-500">$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={formData.lateFeeMaxAmount}
                  onChange={(e) => setFormData({ ...formData, lateFeeMaxAmount: e.target.value })}
                  placeholder="No cap"
                  className="w-28 px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">How to Apply</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="addMethod"
                  checked={formData.lateFeeAddToNext}
                  onChange={() => setFormData({ ...formData, lateFeeAddToNext: true })}
                  className="text-purple-600"
                />
                <span className="text-sm">Add to next payment</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="addMethod"
                  checked={!formData.lateFeeAddToNext}
                  onChange={() => setFormData({ ...formData, lateFeeAddToNext: false })}
                  className="text-purple-600"
                />
                <span className="text-sm">Charge immediately</span>
              </label>
            </div>
          </div>
        </>
      )}

      <button
        type="submit"
        disabled={saving}
        className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Changes'}
      </button>
    </form>
  );
}

// GHL Integration Settings Component
function GHLSettings({ settings, onSave, saving }) {
  const [formData, setFormData] = useState({
    ghlFieldPaymentStatus: settings?.ghlFieldPaymentStatus || '',
    ghlFieldBalanceRemaining: settings?.ghlFieldBalanceRemaining || '',
    ghlFieldNextPaymentDate: settings?.ghlFieldNextPaymentDate || '',
    ghlFieldPaymentsCompleted: settings?.ghlFieldPaymentsCompleted || '',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-lg border border-gray-200 p-6 space-y-4">
      <h2 className="text-lg font-semibold text-gray-900">GoHighLevel Custom Fields</h2>

      <div className="bg-blue-50 rounded-lg p-4">
        <p className="text-sm text-blue-800">
          Map Smart Payments data to your GHL custom fields. Find your field keys in GHL under 
          <strong> Settings → Custom Fields</strong>.
        </p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Payment Status Field</label>
        <input
          type="text"
          value={formData.ghlFieldPaymentStatus}
          onChange={(e) => setFormData({ ...formData, ghlFieldPaymentStatus: e.target.value })}
          placeholder="e.g., contact.payment_status"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
        <p className="text-xs text-gray-500 mt-1">Will show: Paid, Pending, Overdue</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Balance Remaining Field</label>
        <input
          type="text"
          value={formData.ghlFieldBalanceRemaining}
          onChange={(e) => setFormData({ ...formData, ghlFieldBalanceRemaining: e.target.value })}
          placeholder="e.g., contact.balance_remaining"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
        <p className="text-xs text-gray-500 mt-1">Will show: $1,500.00</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Next Payment Date Field</label>
        <input
          type="text"
          value={formData.ghlFieldNextPaymentDate}
          onChange={(e) => setFormData({ ...formData, ghlFieldNextPaymentDate: e.target.value })}
          placeholder="e.g., contact.next_payment_date"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
        <p className="text-xs text-gray-500 mt-1">Will show: Jan 15, 2025</p>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-1">Payments Completed Field</label>
        <input
          type="text"
          value={formData.ghlFieldPaymentsCompleted}
          onChange={(e) => setFormData({ ...formData, ghlFieldPaymentsCompleted: e.target.value })}
          placeholder="e.g., contact.payments_completed"
          className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
        />
        <p className="text-xs text-gray-500 mt-1">Will show: 3 of 10</p>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Changes'}
      </button>
    </form>
  );
}
```

**Save** (Ctrl+S) and close Notepad.

---

## 🎉 All 12 School Dashboard pages are created!

Now we need to update the App.jsx to include routes for these new pages.

**Type this:**
```
notepad frontend\src\App.jsx
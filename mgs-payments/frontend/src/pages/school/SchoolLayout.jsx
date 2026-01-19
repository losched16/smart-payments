import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';

export default function SchoolLayout() {
  const navigate = useNavigate();
  const [school, setSchool] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const schoolData = localStorage.getItem('school_data');
    if (!schoolData) {
      navigate('/school/login');
      return;
    }
    setSchool(JSON.parse(schoolData));
  }, [navigate]);

  const handleLogout = () => {
    localStorage.removeItem('school_token');
    localStorage.removeItem('school_data');
    navigate('/school/login');
  };

  if (!school) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  const primaryColor = school.primaryColor || '#6D5DF3';

  const navItems = [
    { path: '/school/dashboard', label: 'Dashboard', icon: '📊' },
    { path: '/school/tracker', label: 'Payment Tracker', icon: '💰' },
    { path: '/school/families', label: 'Families', icon: '👨‍👩‍👧‍👦' },
    { path: '/school/tuition-plans', label: 'Tuition Plans', icon: '📋' },
    { path: '/school/products', label: 'Products', icon: '🎟️' },
    { path: '/school/discounts', label: 'Discounts', icon: '🏷️' },
    { path: '/school/invoices', label: 'Invoices', icon: '📄' },
    { path: '/school/checkout-links', label: 'Checkout Links', icon: '🔗' },
    { path: '/school/settings', label: 'Settings', icon: '⚙️' },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Mobile sidebar backdrop */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-20 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-30
        w-64 bg-white border-r border-gray-200
        transform transition-transform duration-200
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* School branding */}
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            {school.logoUrl ? (
              <img src={school.logoUrl} alt={school.name} className="h-10 w-auto" />
            ) : (
              <div 
                className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold"
                style={{ backgroundColor: primaryColor }}
              >
                {school.name?.charAt(0) || 'S'}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-gray-900 truncate">{school.name}</p>
              <p className="text-xs text-gray-500">Smart Payments</p>
            </div>
          </div>
        </div>

        {/* Stripe warning */}
        {!school.stripeOnboardingComplete && (
          <div className="mx-4 mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-xs text-amber-800 font-medium">⚠️ Stripe not connected</p>
            <NavLink to="/school/settings" className="text-xs text-amber-600 hover:underline">
              Complete setup →
            </NavLink>
          </div>
        )}

        {/* Navigation */}
        <nav className="p-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) => `
                flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition
                ${isActive 
                  ? 'text-white' 
                  : 'text-gray-700 hover:bg-gray-100'
                }
              `}
              style={({ isActive }) => isActive ? { backgroundColor: primaryColor } : {}}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Logout */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-gray-200">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition"
          >
            <span>🚪</span>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile header */}
        <header className="lg:hidden bg-white border-b border-gray-200 px-4 py-3 flex items-center gap-4">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 -ml-2 text-gray-600 hover:bg-gray-100 rounded-lg"
          >
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="font-semibold text-gray-900">{school.name}</span>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-8 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
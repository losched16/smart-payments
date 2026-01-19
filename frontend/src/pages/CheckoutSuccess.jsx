import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { CheckCircle, Download, Calendar, CreditCard } from 'lucide-react';

export default function CheckoutSuccess() {
  const location = useLocation();
  const { type, payment, subscription, agency_fee_charged, demo_mode } = location.state || {};

  function formatCurrency(cents) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(cents / 100);
  }

  function formatDate(dateString) {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        
        {demo_mode && (
          <div className="mb-6 bg-yellow-50 border-2 border-yellow-400 rounded-lg p-4">
            <div className="flex gap-3">
              <CheckCircle className="w-6 h-6 text-yellow-600 flex-shrink-0" />
              <div>
                <h3 className="font-bold text-yellow-900 mb-1">🎭 DEMO MODE</h3>
                <p className="text-yellow-800 text-sm">
                  This was a demo transaction. No real charges were made.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Success Message */}
        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          <div className="bg-green-50 px-6 py-8 border-b border-green-100">
            <div className="flex items-center justify-center mb-4">
              <div className="bg-green-100 rounded-full p-3">
                <CheckCircle className="w-12 h-12 text-green-600" />
              </div>
            </div>
            <h1 className="text-3xl font-bold text-center text-gray-900 mb-2">
              Payment Successful!
            </h1>
            <p className="text-center text-gray-600">
              {type === 'subscription' 
                ? 'Your payment plan has been set up successfully.'
                : 'Your payment has been processed successfully.'
              }
            </p>
          </div>

          <div className="px-6 py-6 space-y-6">
            
            {/* Payment Details */}
            {payment && (
              <div>
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Payment Details</h2>
                <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Amount Charged:</span>
                    <span className="font-semibold text-gray-900">
                      {formatCurrency(payment.net_amount)}
                    </span>
                  </div>
                  
                  {payment.surcharge_amount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Processing Fee:</span>
                      <span className="text-gray-600">
                        {formatCurrency(payment.surcharge_amount)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Payment Method:</span>
                    <span className="text-gray-900 capitalize">
                      {payment.payment_method_type === 'us_bank_account' ? 'Bank Account (ACH)' : 'Credit Card'}
                    </span>
                  </div>

                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Transaction ID:</span>
                    <span className="text-gray-600 font-mono text-xs">
                      {payment.stripe_payment_intent_id}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Subscription Details */}
            {subscription && (
              <div>
                <h2 className="text-lg font-semibold text-gray-900 mb-4">Payment Plan Details</h2>
                <div className="bg-blue-50 rounded-lg p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <Calendar className="w-5 h-5 text-blue-600 mt-0.5" />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-gray-900 mb-1">
                        Payment Schedule
                      </div>
                      <div className="text-sm text-gray-700">
                        {subscription.number_of_payments} payments of {formatCurrency(subscription.payment_amount)}
                      </div>
                      <div className="text-sm text-gray-600 mt-1">
                        Next payment: {formatDate(subscription.next_payment_date)}
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-blue-200">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-700">Total Tuition:</span>
                      <span className="font-semibold text-gray-900">
                        {formatCurrency(subscription.total_amount)}
                      </span>
                    </div>
                    <div className="flex justify-between text-sm mt-2">
                      <span className="text-gray-700">Payments Remaining:</span>
                      <span className="text-gray-900">
                        {subscription.number_of_payments - 1}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Agency Fee Notice */}
            {agency_fee_charged && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="text-sm text-gray-700">
                  <p className="font-medium mb-1">Setup Fee Included</p>
                  <p>A one-time $25.00 setup fee was charged separately to cover administrative costs.</p>
                </div>
              </div>
            )}

            {/* Important Information */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-yellow-900 mb-2">Important Information</h3>
              <ul className="text-sm text-yellow-800 space-y-1 list-disc list-inside">
                <li>A confirmation email has been sent to your email address</li>
                <li>You can manage your payments through the Parent Portal</li>
                {subscription && (
                  <li>Payments will be automatically processed on the scheduled dates</li>
                )}
                <li>Contact the school if you need to make any changes</li>
              </ul>
            </div>

            {/* Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-4">
              <button
                onClick={() => window.print()}
                className="flex items-center justify-center gap-2 px-4 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition text-gray-700 font-medium"
              >
                <Download className="w-5 h-5" />
                Download Receipt
              </button>
              
              <a
                href={`${import.meta.env.VITE_FRONTEND_URL}/parent/portal-request`}
                className="flex items-center justify-center gap-2 px-4 py-3 bg-primary-600 text-white rounded-lg hover:bg-primary-700 transition font-medium"
              >
                <CreditCard className="w-5 h-5" />
                Go to Parent Portal
              </a>
            </div>
          </div>
        </div>

        {/* Help Text */}
        <div className="mt-8 text-center text-sm text-gray-500">
          <p>You can close this window or navigate back to the school website.</p>
        </div>
      </div>
    </div>
  );
}

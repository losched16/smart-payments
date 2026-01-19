import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { CreditCard, Building2, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL;
const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export default function CheckoutPageDemo() {
  const { token } = useParams();
  const navigate = useNavigate();

  // State
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [processing, setProcessing] = useState(false);

  // Form state
  const [paymentMethod, setPaymentMethod] = useState('ach');
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [customerEmail, setCustomerEmail] = useState('demo@example.com');
  const [customerPhone, setCustomerPhone] = useState('555-123-4567');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Demo card number
  const [cardNumber, setCardNumber] = useState('4242424242424242');
  const [cardExpiry, setCardExpiry] = useState('12/25');
  const [cardCvc, setCardCvc] = useState('123');

  // Calculated amounts
  const [surcharge, setSurcharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);

  useEffect(() => {
    loadSession();
  }, [token]);

  useEffect(() => {
    if (session && paymentMethod === 'card') {
      const finalAmount = session.session.final_amount;
      const calculatedSurcharge = Math.round(
        (finalAmount * session.payment_options.card_surcharge_percent) +
        session.payment_options.card_surcharge_fixed
      );
      setSurcharge(calculatedSurcharge);
      setTotalAmount(finalAmount + calculatedSurcharge);
    } else if (session) {
      setSurcharge(0);
      setTotalAmount(session.session.final_amount);
    }
  }, [paymentMethod, session]);

  async function loadSession() {
    try {
      const response = await axios.get(`${API_URL}/api/checkout/${token}`);
      setSession(response.data);
      
      const payInFullPlan = response.data.payment_plans.find(
        p => p.plan_type === 'pay_in_full'
      );
      setSelectedPlan(payInFullPlan?.id);
      
      setLoading(false);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load checkout session');
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    
    if (!acceptedTerms) {
      setError('Please accept the terms and conditions');
      return;
    }

    setProcessing(true);
    setError(null);

    try {
      // In demo mode, just send dummy payment method data
      const last4 = paymentMethod === 'card' ? cardNumber.slice(-4) : '6789';

      const response = await axios.post(
        `${API_URL}/api/checkout/${token}/process`,
        {
          payment_plan_id: selectedPlan,
          payment_method_type: paymentMethod,
          payment_method_id: 'pm_demo_' + Date.now(),
          payment_method_last4: last4,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          save_payment_method: true
        }
      );

      if (response.data.success) {
        navigate(`/checkout/${token}/success`, {
          state: {
            type: response.data.type,
            payment: response.data.payment,
            subscription: response.data.subscription,
            agency_fee_charged: response.data.agency_fee_charged,
            demo_mode: response.data.demo_mode
          }
        });
      }

    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Payment failed');
      setProcessing(false);
    }
  }

  function formatCurrency(cents) {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(cents / 100);
  }

  function getSelectedPlanDetails() {
    if (!session || !selectedPlan) return null;
    return session.payment_plans.find(p => p.id === selectedPlan);
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  if (error && !session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 max-w-md">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
            <div>
              <h3 className="font-semibold text-red-900 mb-1">Checkout Error</h3>
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const planDetails = getSelectedPlanDetails();
  const isSubscription = planDetails && planDetails.number_of_payments > 1;

  return (
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8 bg-gray-50">
      <div className="max-w-3xl mx-auto">
        
        {DEMO_MODE && (
          <div className="mb-6 bg-yellow-50 border-2 border-yellow-400 rounded-lg p-4">
            <div className="flex gap-3">
              <AlertCircle className="w-6 h-6 text-yellow-600 flex-shrink-0" />
              <div>
                <h3 className="font-bold text-yellow-900 mb-1">🎭 DEMO MODE</h3>
                <p className="text-yellow-800 text-sm">
                  No real payments will be processed. Use any card number or email to test the UI.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {session.session.school_name}
          </h1>
          <p className="text-gray-600">Secure Payment Checkout</p>
        </div>

        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          
          <div className="bg-gray-50 px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Payment Details</h2>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Student:</span>
                <span className="font-medium text-gray-900">{session.session.student_name}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Description:</span>
                <span className="font-medium text-gray-900">{session.session.description}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">Amount:</span>
                <span className="font-medium text-gray-900">
                  {formatCurrency(session.session.amount)}
                </span>
              </div>
              
              {session.session.discount_amount > 0 && (
                <div className="flex justify-between text-sm text-green-600">
                  <span>Discount ({session.session.discount_reason}):</span>
                  <span>-{formatCurrency(session.session.discount_amount)}</span>
                </div>
              )}

              {session.agency_fee.applies && (
                <div className="flex justify-between text-sm text-gray-600 pt-2 border-t">
                  <span>One-time Setup Fee:</span>
                  <span>{formatCurrency(session.agency_fee.amount)}</span>
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Payment Plan
              </label>
              <div className="space-y-2">
                {session.payment_plans.map(plan => (
                  <label
                    key={plan.id}
                    className={`
                      flex items-start gap-3 p-4 border-2 rounded-lg cursor-pointer transition
                      ${selectedPlan === plan.id 
                        ? 'border-primary-600 bg-primary-50' 
                        : 'border-gray-200 hover:border-gray-300'
                      }
                    `}
                  >
                    <input
                      type="radio"
                      name="payment_plan"
                      value={plan.id}
                      checked={selectedPlan === plan.id}
                      onChange={(e) => setSelectedPlan(e.target.value)}
                      className="mt-1 h-4 w-4 text-primary-600"
                    />
                    <div className="flex-1">
                      <div className="font-medium text-gray-900">{plan.plan_name}</div>
                      {plan.number_of_payments > 1 && (
                        <div className="text-sm text-gray-500 mt-1">
                          {plan.number_of_payments} payments of {formatCurrency(Math.round(session.session.final_amount / plan.number_of_payments))}
                        </div>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Payment Method
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('ach')}
                  className={`
                    flex items-center justify-center gap-2 p-4 border-2 rounded-lg transition
                    ${paymentMethod === 'ach'
                      ? 'border-primary-600 bg-primary-50 text-primary-700'
                      : 'border-gray-200 hover:border-gray-300 text-gray-700'
                    }
                  `}
                >
                  <Building2 className="w-5 h-5" />
                  <div>
                    <div className="font-medium">Bank (ACH)</div>
                    <div className="text-xs text-green-600 font-medium">No fees</div>
                  </div>
                </button>
                
                <button
                  type="button"
                  onClick={() => setPaymentMethod('card')}
                  className={`
                    flex items-center justify-center gap-2 p-4 border-2 rounded-lg transition
                    ${paymentMethod === 'card'
                      ? 'border-primary-600 bg-primary-50 text-primary-700'
                      : 'border-gray-200 hover:border-gray-300 text-gray-700'
                    }
                  `}
                >
                  <CreditCard className="w-5 h-5" />
                  <div>
                    <div className="font-medium">Credit Card</div>
                    <div className="text-xs text-gray-500">
                      +{(session.payment_options.card_surcharge_percent * 100).toFixed(1)}% fee
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="parent@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="(555) 123-4567"
                />
              </div>
            </div>

            {paymentMethod === 'card' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Card Information (Demo)
                </label>
                <div className="space-y-3">
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="Card Number"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      placeholder="MM/YY"
                      className="px-3 py-2 border border-gray-300 rounded-lg"
                    />
                    <input
                      type="text"
                      value={cardCvc}
                      onChange={(e) => setCardCvc(e.target.value)}
                      placeholder="CVC"
                      className="px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'card' && surcharge > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <div className="text-sm text-blue-800">
                    <p className="font-medium mb-1">Card Processing Fee</p>
                    <p>A processing fee of {formatCurrency(surcharge)} will be added.</p>
                  </div>
                </div>
              </div>
            )}

            <div className="bg-gray-100 rounded-lg p-4">
              <div className="flex justify-between items-center">
                <div>
                  <div className="text-sm text-gray-600">
                    {isSubscription ? 'Today\'s Payment' : 'Total Amount'}
                  </div>
                </div>
                <div className="text-2xl font-bold text-gray-900">
                  {formatCurrency(
                    isSubscription 
                      ? Math.round(totalAmount / planDetails.number_of_payments)
                      : totalAmount + (session.agency_fee.applies ? session.agency_fee.amount : 0)
                  )}
                </div>
              </div>
            </div>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-1 h-4 w-4 text-primary-600 rounded"
              />
              <span className="text-sm text-gray-600">
                I authorize {session.session.school_name} to charge the payment method provided
                {isSubscription && ` and future scheduled payments`}.
              </span>
            </label>

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                  <p className="text-sm text-red-800">{error}</p>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={processing || !acceptedTerms}
              className={`
                w-full py-4 px-6 rounded-lg font-semibold text-white transition
                ${processing || !acceptedTerms
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-primary-600 hover:bg-primary-700'
                }
              `}
            >
              {processing ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </span>
              ) : (
                `Pay ${formatCurrency(
                  isSubscription 
                    ? Math.round(totalAmount / planDetails.number_of_payments)
                    : totalAmount + (session.agency_fee.applies ? session.agency_fee.amount : 0)
                )}`
              )}
            </button>

            <div className="text-center">
              <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
                <CheckCircle className="w-4 h-4" />
                <span>Demo mode - No real charges</span>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

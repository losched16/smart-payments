import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  useStripe,
  useElements,
  CardElement,
  PaymentElement
} from '@stripe/react-stripe-js';
import { CreditCard, Building2, AlertCircle, CheckCircle, Loader2 } from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL;

export default function CheckoutPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const stripe = useStripe();
  const elements = useElements();

  // State
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [processing, setProcessing] = useState(false);

  // Form state
  const [paymentMethod, setPaymentMethod] = useState('ach'); // 'ach' or 'card'
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Calculated amounts
  const [surcharge, setSurcharge] = useState(0);
  const [totalAmount, setTotalAmount] = useState(0);

  // Load checkout session
  useEffect(() => {
    loadSession();
  }, [token]);

  // Calculate surcharge when payment method changes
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
      
      // Set default plan (pay-in-full)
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
    
    if (!stripe || !elements) {
      return;
    }

    if (!acceptedTerms) {
      setError('Please accept the terms and conditions');
      return;
    }

    setProcessing(true);
    setError(null);

    try {
      // Create payment method based on type
      let paymentMethodId;
      
      if (paymentMethod === 'card') {
        const cardElement = elements.getElement(CardElement);
        const { error, paymentMethod: stripePaymentMethod } = await stripe.createPaymentMethod({
          type: 'card',
          card: cardElement,
          billing_details: {
            email: customerEmail,
            phone: customerPhone
          }
        });

        if (error) {
          throw new Error(error.message);
        }

        paymentMethodId = stripePaymentMethod.id;
      } else {
        // ACH - would use BankAccountElement in production
        // For now, using test payment method
        paymentMethodId = 'pm_test_ach';
      }

      // Get payment method last 4 digits
      const last4 = paymentMethod === 'card' ? '4242' : '6789'; // Placeholder

      // Process payment
      const response = await axios.post(
        `${API_URL}/api/checkout/${token}/process`,
        {
          payment_plan_id: selectedPlan,
          payment_method_type: paymentMethod,
          payment_method_id: paymentMethodId,
          payment_method_last4: last4,
          customer_email: customerEmail,
          customer_phone: customerPhone,
          save_payment_method: true
        }
      );

      if (response.data.success) {
        // Redirect to success page
        navigate(`/checkout/${token}/success`, {
          state: {
            type: response.data.type,
            payment: response.data.payment,
            subscription: response.data.subscription,
            agency_fee_charged: response.data.agency_fee_charged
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
    <div className="min-h-screen py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto">
        
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {session.session.school_name}
          </h1>
          <p className="text-gray-600">Secure Payment Checkout</p>
        </div>

        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          
          {/* Payment Details Summary */}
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

          {/* Alert for existing subscription */}
          {session.session.has_active_subscription && (
            <div className="mx-6 mt-4 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <div className="flex gap-3">
                <AlertCircle className="w-5 h-5 text-yellow-600 flex-shrink-0" />
                <div className="text-sm text-yellow-800">
                  <p className="font-medium mb-1">Existing Payment Plan</p>
                  <p>{session.session.student_name} already has an active payment plan. Please cancel the existing plan before creating a new one.</p>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            
            {/* Payment Plan Selection */}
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
                      ${!plan.is_active ? 'opacity-50 cursor-not-allowed' : ''}
                    `}
                  >
                    <input
                      type="radio"
                      name="payment_plan"
                      value={plan.id}
                      checked={selectedPlan === plan.id}
                      onChange={(e) => setSelectedPlan(e.target.value)}
                      disabled={!plan.is_active}
                      className="mt-1 h-4 w-4 text-primary-600"
                    />
                    <div className="flex-1">
                      <div className="font-medium text-gray-900">{plan.plan_name}</div>
                      {plan.description && (
                        <div className="text-sm text-gray-600 mt-1">{plan.description}</div>
                      )}
                      {plan.number_of_payments > 1 && (
                        <div className="text-sm text-gray-500 mt-1">
                          {plan.number_of_payments} payments of {formatCurrency(Math.round(session.session.final_amount / plan.number_of_payments))}
                          {plan.interval_days && ` every ${plan.interval_days} days`}
                        </div>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Payment Method Toggle */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-3">
                Payment Method
              </label>
              <div className="grid grid-cols-2 gap-3">
                {session.payment_options.allow_ach && (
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
                      <div className="font-medium">Bank Account (ACH)</div>
                      <div className="text-xs text-green-600 font-medium">No fees</div>
                    </div>
                  </button>
                )}
                
                {session.payment_options.allow_card && (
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
                )}
              </div>
            </div>

            {/* Contact Information */}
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

            {/* Payment Element */}
            {paymentMethod === 'card' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Card Information
                </label>
                <div className="p-3 border border-gray-300 rounded-lg">
                  <CardElement
                    options={{
                      style: {
                        base: {
                          fontSize: '16px',
                          color: '#1f2937',
                          '::placeholder': {
                            color: '#9ca3af',
                          },
                        },
                      },
                    }}
                  />
                </div>
              </div>
            )}

            {/* Surcharge Notice */}
            {paymentMethod === 'card' && surcharge > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />
                  <div className="text-sm text-blue-800">
                    <p className="font-medium mb-1">Card Processing Fee</p>
                    <p>A processing fee of {formatCurrency(surcharge)} will be added to your payment.</p>
                  </div>
                </div>
              </div>
            )}

            {/* Agency Fee Notice */}
            {session.agency_fee.applies && (
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                <div className="text-sm text-gray-700">
                  <p className="font-medium mb-1">Tuition Plan Setup Fee</p>
                  <p>A one-time setup fee of {formatCurrency(session.agency_fee.amount)} will be charged to cover administrative costs. This fee is separate from your tuition payment{isSubscription ? 's' : ''}.</p>
                </div>
              </div>
            )}

            {/* Total Amount */}
            <div className="bg-gray-100 rounded-lg p-4">
              <div className="flex justify-between items-center">
                <div>
                  <div className="text-sm text-gray-600">
                    {isSubscription ? 'Today\'s Payment' : 'Total Amount'}
                  </div>
                  {isSubscription && (
                    <div className="text-xs text-gray-500 mt-1">
                      First of {planDetails.number_of_payments} payments
                    </div>
                  )}
                </div>
                <div className="text-2xl font-bold text-gray-900">
                  {formatCurrency(
                    isSubscription 
                      ? Math.round(totalAmount / planDetails.number_of_payments)
                      : totalAmount + (session.agency_fee.applies ? session.agency_fee.amount : 0)
                  )}
                </div>
              </div>
              
              {isSubscription && (
                <div className="mt-3 pt-3 border-t border-gray-300 text-sm text-gray-600">
                  <div className="flex justify-between">
                    <span>Total tuition:</span>
                    <span className="font-medium">{formatCurrency(totalAmount)}</span>
                  </div>
                  {session.agency_fee.applies && (
                    <div className="flex justify-between mt-1">
                      <span>Setup fee (one-time):</span>
                      <span className="font-medium">{formatCurrency(session.agency_fee.amount)}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Terms and Conditions */}
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-1 h-4 w-4 text-primary-600 rounded"
              />
              <span className="text-sm text-gray-600">
                I authorize {session.session.school_name} to charge the payment method provided for the amount shown above
                {isSubscription && ` and future scheduled payments`}.
                {session.agency_fee.applies && ' I understand the setup fee is non-refundable.'}
              </span>
            </label>

            {/* Error Display */}
            {error && (
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                  <p className="text-sm text-red-800">{error}</p>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={processing || !stripe || !acceptedTerms || session.session.has_active_subscription}
              className={`
                w-full py-4 px-6 rounded-lg font-semibold text-white transition
                ${processing || !acceptedTerms || session.session.has_active_subscription
                  ? 'bg-gray-400 cursor-not-allowed'
                  : 'bg-primary-600 hover:bg-primary-700 active:bg-primary-800'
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

            {/* Security Notice */}
            <div className="text-center">
              <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
                <CheckCircle className="w-4 h-4" />
                <span>Secure payment powered by Stripe</span>
              </div>
            </div>
          </form>
        </div>

        {/* Help Text */}
        <div className="mt-8 text-center text-sm text-gray-500">
          <p>Questions about your payment?</p>
          <p className="mt-1">Contact {session.session.school_name} for assistance.</p>
        </div>
      </div>
    </div>
  );
}

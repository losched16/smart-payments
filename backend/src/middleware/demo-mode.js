// Demo Mode Middleware
// Intercepts payment processing in demo mode and simulates success

const demoModeHandler = async (req, res, next) => {
  // Only apply to /process endpoint in demo mode
  if (process.env.DEMO_MODE !== 'true' || !req.path.includes('/process')) {
    return next();
  }

  const { token } = req.params;
  const { payment_plan_id, payment_method_type } = req.body;

  try {
    // Get session
    const sessionResult = await req.db.query(
      `SELECT cs.*, s.school_id, st.id as student_id
       FROM checkout_sessions cs
       JOIN schools s ON cs.school_id = s.id
       JOIN students st ON cs.student_id = st.id
       WHERE cs.token = $1`,
      [token]
    );

    if (sessionResult.rows.length === 0) {
      return next();
    }

    const session = sessionResult.rows[0];
    const finalAmount = session.amount - (session.discount_amount || 0);

    // Calculate surcharge for demo
    let surcharge = 0;
    if (payment_method_type === 'card') {
      surcharge = Math.round((finalAmount * 0.029) + 30);
    }
    const netAmount = finalAmount + surcharge;

    const agencyFeeAmount = session.item_type === 'tuition' ? 2500 : 0;

    // Check if subscription
    if (payment_plan_id) {
      // Get plan
      const planResult = await req.db.query(
        'SELECT * FROM payment_plans WHERE id = $1',
        [payment_plan_id]
      );
      
      if (planResult.rows.length === 0) {
        return next();
      }

      const plan = planResult.rows[0];
      const paymentAmount = Math.round(finalAmount / plan.number_of_payments);
      const nextPaymentDate = new Date();
      nextPaymentDate.setDate(nextPaymentDate.getDate() + (plan.interval_days || 30));

      // Create demo subscription
      const subscriptionResult = await req.db.query(
        `INSERT INTO subscriptions (
          school_id, student_id, payment_plan_id,
          stripe_subscription_id, stripe_customer_id,
          plan_type, total_amount, payment_amount,
          number_of_payments, payments_completed,
          payment_method_type, payment_method_last4,
          interval_days, next_payment_date, status, description
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        RETURNING *`,
        [
          session.school_id,
          session.student_id,
          plan.id,
          'sub_demo_' + Date.now(),
          'cus_demo_' + Date.now(),
          plan.plan_type,
          finalAmount,
          paymentAmount,
          plan.number_of_payments,
          0,
          payment_method_type,
          req.body.payment_method_last4 || (payment_method_type === 'card' ? '4242' : '6789'),
          plan.interval_days,
          nextPaymentDate,
          'active',
          session.description
        ]
      );

      // Update session
      await req.db.query(
        'UPDATE checkout_sessions SET status = $1, completed_at = NOW() WHERE id = $2',
        ['completed', session.id]
      );

      return res.json({
        success: true,
        type: 'subscription',
        subscription: subscriptionResult.rows[0],
        agency_fee_charged: agencyFeeAmount > 0,
        demo_mode: true,
        message: 'Demo mode: No real charges made'
      });

    } else {
      // One-time payment demo
      const paymentResult = await req.db.query(
        `INSERT INTO payments (
          school_id, student_id, checkout_session_id,
          stripe_payment_intent_id, stripe_charge_id,
          amount, surcharge_amount, net_amount,
          payment_method_type, payment_method_last4,
          agency_fee_amount, agency_fee_charged,
          status, description, item_type, paid_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())
        RETURNING *`,
        [
          session.school_id,
          session.student_id,
          session.id,
          'pi_demo_' + Date.now(),
          'ch_demo_' + Date.now(),
          finalAmount,
          surcharge,
          netAmount,
          payment_method_type,
          req.body.payment_method_last4 || (payment_method_type === 'card' ? '4242' : '6789'),
          agencyFeeAmount,
          agencyFeeAmount > 0,
          'succeeded',
          session.description,
          session.item_type
        ]
      );

      // Update session
      await req.db.query(
        'UPDATE checkout_sessions SET status = $1, completed_at = NOW() WHERE id = $2',
        ['completed', session.id]
      );

      return res.json({
        success: true,
        type: 'payment',
        payment: {
          ...paymentResult.rows[0],
          client_secret: 'demo_secret_no_stripe_needed'
        },
        agency_fee_charged: agencyFeeAmount > 0,
        demo_mode: true,
        message: 'Demo mode: No real charges made'
      });
    }

  } catch (error) {
    console.error('Demo mode error:', error);
    return next();
  }
};

module.exports = demoModeHandler;

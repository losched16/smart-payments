const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://localhost:5432/smart_payments'
});

async function seedDemoData() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    console.log('🌱 Seeding demo data...');

    // Create demo school
    const schoolResult = await client.query(`
      INSERT INTO schools (ghl_location_id, name, stripe_account_id, stripe_account_status, connect_onboarding_complete)
      VALUES ('demo_location_123', 'Springfield Elementary School', 'acct_demo_123', 'active', true)
      ON CONFLICT (ghl_location_id) DO UPDATE SET name = EXCLUDED.name
      RETURNING *
    `);
    const school = schoolResult.rows[0];
    console.log('✅ Created demo school:', school.name);

    // Create demo students
    const students = [
      { name: 'Emma Johnson', contact_id: 'contact_001' },
      { name: 'Liam Smith', contact_id: 'contact_002' },
      { name: 'Olivia Brown', contact_id: 'contact_003' }
    ];

    for (const student of students) {
      await client.query(`
        INSERT INTO students (school_id, ghl_contact_id, student_name, parent_email)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (school_id, ghl_contact_id, student_name) DO NOTHING
      `, [school.id, student.contact_id, student.name, 'parent@demo.com']);
    }
    console.log('✅ Created demo students');

    // Create payment plans
    const plans = [
      { name: 'Pay in Full', type: 'pay_in_full', payments: 1, interval: null },
      { name: 'Monthly Plan (10 payments)', type: 'monthly', payments: 10, interval: 30 },
      { name: '2-Pay Plan', type: 'two_pay', payments: 2, interval: 90 },
      { name: 'Quarterly Plan (4 payments)', type: 'custom', payments: 4, interval: 90 }
    ];

    for (let i = 0; i < plans.length; i++) {
      const plan = plans[i];
      await client.query(`
        INSERT INTO payment_plans (school_id, plan_name, plan_type, number_of_payments, interval_days, display_order, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, true)
        ON CONFLICT DO NOTHING
      `, [school.id, plan.name, plan.type, plan.payments, plan.interval, i + 1]);
    }
    console.log('✅ Created payment plans');

    // Create demo checkout sessions
    const studentResult = await client.query(
      'SELECT * FROM students WHERE school_id = $1 LIMIT 1',
      [school.id]
    );
    const student = studentResult.rows[0];

    if (student) {
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      const sessions = [
        {
          token: 'demo_token_tuition',
          amount: 50000,
          description: '2024-25 School Tuition',
          item_type: 'tuition',
          discount: 5000,
          discount_reason: 'Sibling discount'
        },
        {
          token: 'demo_token_event',
          amount: 2500,
          description: 'Spring Gala Tickets (Family of 4)',
          item_type: 'event',
          discount: 0,
          discount_reason: null
        }
      ];

      for (const session of sessions) {
        await client.query(`
          INSERT INTO checkout_sessions (
            token, signature, school_id, student_id, ghl_contact_id,
            student_name, amount, description, item_type,
            discount_amount, discount_reason, expires_at, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending')
          ON CONFLICT (token) DO UPDATE SET expires_at = EXCLUDED.expires_at
        `, [
          session.token,
          'demo_signature',
          school.id,
          student.id,
          student.ghl_contact_id,
          student.student_name,
          session.amount,
          session.description,
          session.item_type,
          session.discount,
          session.discount_reason,
          expiresAt
        ]);
      }
      console.log('✅ Created demo checkout sessions');
    }

    // Create demo payments history
    if (student) {
      const payments = [
        {
          amount: 45000,
          surcharge: 0,
          method: 'us_bank_account',
          status: 'succeeded',
          description: '2023-24 Tuition - Payment 1 of 10'
        },
        {
          amount: 45000,
          surcharge: 0,
          method: 'us_bank_account',
          status: 'succeeded',
          description: '2023-24 Tuition - Payment 2 of 10'
        },
        {
          amount: 2500,
          surcharge: 102,
          method: 'card',
          status: 'succeeded',
          description: 'Fall Festival Tickets'
        }
      ];

      for (const payment of payments) {
        await client.query(`
          INSERT INTO payments (
            school_id, student_id, amount, surcharge_amount, net_amount,
            payment_method_type, payment_method_last4, status,
            description, item_type, paid_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW() - INTERVAL '30 days')
        `, [
          school.id,
          student.id,
          payment.amount,
          payment.surcharge,
          payment.amount + payment.surcharge,
          payment.method,
          payment.method === 'card' ? '4242' : '6789',
          payment.status,
          payment.description,
          'tuition'
        ]);
      }
      console.log('✅ Created demo payment history');
    }

    // Create demo subscription
    if (student) {
      const planResult = await client.query(
        'SELECT * FROM payment_plans WHERE school_id = $1 AND plan_type = $2 LIMIT 1',
        [school.id, 'monthly']
      );
      const plan = planResult.rows[0];

      if (plan) {
        const nextPayment = new Date();
        nextPayment.setDate(nextPayment.getDate() + 30);

        await client.query(`
          INSERT INTO subscriptions (
            school_id, student_id, payment_plan_id,
            stripe_subscription_id, stripe_customer_id,
            plan_type, total_amount, payment_amount,
            number_of_payments, payments_completed,
            payment_method_type, payment_method_last4,
            interval_days, next_payment_date, status, description
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
          ON CONFLICT DO NOTHING
        `, [
          school.id,
          student.id,
          plan.id,
          'sub_demo_123',
          'cus_demo_123',
          'monthly',
          45000,
          4500,
          10,
          2,
          'us_bank_account',
          '6789',
          30,
          nextPayment,
          'active',
          '2024-25 Tuition Plan'
        ]);
        console.log('✅ Created demo subscription');
      }
    }

    await client.query('COMMIT');
    console.log('\n✨ Demo data seeded successfully!');
    console.log('\n📋 Demo URLs:');
    console.log(`   Tuition Checkout: http://localhost:5173/checkout/demo_token_tuition`);
    console.log(`   Event Checkout:   http://localhost:5173/checkout/demo_token_event`);
    console.log('\n💡 Use any email/phone to test. No real payment processing in demo mode.');

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding demo data:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seedDemoData().catch(console.error);

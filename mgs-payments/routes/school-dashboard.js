import express from 'express';
import { pool } from '../src/db.js';
import { verifySchoolSession } from './school-auth.js';

const router = express.Router();

// Apply auth middleware to all routes
router.use(verifySchoolSession);

// GET /api/school/dashboard - Main dashboard stats
router.get('/dashboard', async (req, res) => {
  try {
    const schoolId = req.school.id;

    // Get stats
    const statsResult = await pool.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN p.status = 'SUCCEEDED' THEN p.amount ELSE 0 END), 0) as total_collected,
        COUNT(DISTINCT CASE WHEN s.status = 'ACTIVE' THEN s.id END) as active_plans,
        COUNT(DISTINCT CASE WHEN s.status = 'ACTIVE' AND s.next_payment_date >= CURRENT_DATE THEN s.id END) as on_time,
        COUNT(DISTINCT CASE WHEN s.status = 'ACTIVE' AND s.next_payment_date < CURRENT_DATE THEN s.id END) as late
      FROM subscriptions s
      LEFT JOIN payments p ON p.subscription_id = s.id
      WHERE s.school_id = $1
    `, [schoolId]);

    const stats = statsResult.rows[0];

    // Get recent payments
    const recentPayments = await pool.query(`
      SELECT p.*, 
        par.first_name as parent_first_name, par.last_name as parent_last_name
      FROM payments p
      LEFT JOIN parents par ON p.parent_id = par.id
      WHERE p.school_id = $1
      ORDER BY p.created_at DESC
      LIMIT 5
    `, [schoolId]);

    // Get upcoming payments
    const upcomingPayments = await pool.query(`
      SELECT s.*, 
        st.first_name as student_first_name, st.last_name as student_last_name
      FROM subscriptions s
      LEFT JOIN students st ON s.student_id = st.id
      WHERE s.school_id = $1 AND s.status = 'ACTIVE'
      ORDER BY s.next_payment_date ASC
      LIMIT 5
    `, [schoolId]);

    res.json({
      stats: {
        totalCollected: parseInt(stats.total_collected) || 0,
        activePlans: parseInt(stats.active_plans) || 0,
        onTime: parseInt(stats.on_time) || 0,
        late: parseInt(stats.late) || 0,
      },
      recentPayments: recentPayments.rows.map(p => ({
        id: p.id,
        totalAmount: p.amount,
        status: p.status,
        description: p.description,
        createdAt: p.created_at,
        parent: { firstName: p.parent_first_name, lastName: p.parent_last_name },
      })),
      upcomingPayments: upcomingPayments.rows.map(s => ({
        id: s.id,
        amountPerPayment: s.amount_per_payment,
        nextPaymentDate: s.next_payment_date,
        student: { firstName: s.student_first_name, lastName: s.student_last_name },
      })),
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to load dashboard' });
  }
});

// GET /api/school/payment-tracker
router.get('/payment-tracker', async (req, res) => {
  try {
    const schoolId = req.school.id;
    const { filter } = req.query;

    let whereClause = 'WHERE s.school_id = $1';
    if (filter === 'on-time') {
      whereClause += " AND s.status = 'ACTIVE' AND s.next_payment_date >= CURRENT_DATE";
    } else if (filter === 'late') {
      whereClause += " AND s.status = 'ACTIVE' AND s.next_payment_date < CURRENT_DATE";
    } else if (filter === 'paused') {
      whereClause += " AND s.status = 'PAUSED'";
    } else if (filter === 'completed') {
      whereClause += " AND s.status = 'COMPLETED'";
    }

    const subscriptions = await pool.query(`
      SELECT s.*,
        st.first_name as student_first_name, st.last_name as student_last_name,
        par.first_name as parent_first_name, par.last_name as parent_last_name,
        tp.name as plan_name
      FROM subscriptions s
      LEFT JOIN students st ON s.student_id = st.id
      LEFT JOIN parents par ON s.parent_id = par.id
      LEFT JOIN tuition_plans tp ON s.tuition_plan_id = tp.id
      ${whereClause}
      ORDER BY s.next_payment_date ASC
    `, [schoolId]);

    const summary = await pool.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN status = 'ACTIVE' AND next_payment_date >= CURRENT_DATE THEN 1 END) as on_time,
        COUNT(CASE WHEN status = 'ACTIVE' AND next_payment_date < CURRENT_DATE THEN 1 END) as late,
        COUNT(CASE WHEN status = 'PAUSED' THEN 1 END) as paused,
        COUNT(CASE WHEN status = 'COMPLETED' THEN 1 END) as completed
      FROM subscriptions WHERE school_id = $1
    `, [schoolId]);

    res.json({
      subscriptions: subscriptions.rows.map(s => ({
        id: s.id,
        status: s.status,
        amountPerPayment: s.amount_per_payment,
        paymentsCompleted: s.payments_completed,
        totalPayments: s.total_payments,
        nextPaymentDate: s.next_payment_date,
        paymentMethod: s.payment_method,
        hasLateFee: s.has_late_fee,
        student: { firstName: s.student_first_name, lastName: s.student_last_name },
        parent: { firstName: s.parent_first_name, lastName: s.parent_last_name },
        tuitionPlan: { name: s.plan_name },
      })),
      summary: {
        total: parseInt(summary.rows[0].total) || 0,
        onTime: parseInt(summary.rows[0].on_time) || 0,
        late: parseInt(summary.rows[0].late) || 0,
        paused: parseInt(summary.rows[0].paused) || 0,
        completed: parseInt(summary.rows[0].completed) || 0,
      },
    });
  } catch (error) {
    console.error('Payment tracker error:', error);
    res.status(500).json({ error: 'Failed to load payment tracker' });
  }
});

// GET /api/school/families
router.get('/families', async (req, res) => {
  try {
    const schoolId = req.school.id;

    const parents = await pool.query(`
      SELECT DISTINCT p.*
      FROM parents p
      WHERE p.school_id = $1
      ORDER BY p.last_name, p.first_name
    `, [schoolId]);

    const familiesWithStudents = await Promise.all(
      parents.rows.map(async (parent) => {
        const students = await pool.query(`
          SELECT st.*, 
            json_agg(
              json_build_object(
                'id', s.id,
                'status', s.status,
                'paymentsCompleted', s.payments_completed,
                'totalPayments', s.total_payments,
                'tuitionPlan', json_build_object('name', tp.name)
              )
            ) FILTER (WHERE s.id IS NOT NULL) as subscriptions
          FROM students st
          LEFT JOIN subscriptions s ON s.student_id = st.id
          LEFT JOIN tuition_plans tp ON s.tuition_plan_id = tp.id
          WHERE st.parent_id = $1
          GROUP BY st.id
        `, [parent.id]);

        return {
          id: parent.id,
          firstName: parent.first_name,
          lastName: parent.last_name,
          email: parent.email,
          phone: parent.phone,
          stripeCustomerId: parent.stripe_customer_id,
          students: students.rows.map(st => ({
            id: st.id,
            firstName: st.first_name,
            lastName: st.last_name,
            grade: st.grade,
            subscriptions: st.subscriptions || [],
          })),
        };
      })
    );

    res.json({ families: familiesWithStudents });
  } catch (error) {
    console.error('Families error:', error);
    res.status(500).json({ error: 'Failed to load families' });
  }
});

// GET /api/school/tuition-plans
router.get('/tuition-plans', async (req, res) => {
  try {
    const plans = await pool.query(
      'SELECT * FROM tuition_plans WHERE school_id = $1 ORDER BY created_at DESC',
      [req.school.id]
    );

    res.json({
      plans: plans.rows.map(p => ({
        id: p.id,
        name: p.name,
        description: p.description,
        planType: p.plan_type,
        totalAmount: p.total_amount,
        numberOfPayments: p.number_of_payments,
        monthsBetweenPayments: p.months_between_payments,
        requiresDeposit: p.requires_deposit,
        depositAmount: p.deposit_amount,
        isActive: p.is_active,
        createdAt: p.created_at,
      })),
    });
  } catch (error) {
    console.error('Tuition plans error:', error);
    res.status(500).json({ error: 'Failed to load tuition plans' });
  }
});

// POST /api/school/tuition-plans
router.post('/tuition-plans', async (req, res) => {
  try {
    const { name, description, planType, totalAmount, numberOfPayments, monthsBetweenPayments, requiresDeposit, depositAmount } = req.body;

    const result = await pool.query(`
      INSERT INTO tuition_plans (school_id, name, description, plan_type, total_amount, number_of_payments, months_between_payments, requires_deposit, deposit_amount)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [req.school.id, name, description, planType, totalAmount, numberOfPayments, monthsBetweenPayments || 1, requiresDeposit || false, depositAmount]);

    res.json({ plan: result.rows[0] });
  } catch (error) {
    console.error('Create tuition plan error:', error);
    res.status(500).json({ error: 'Failed to create tuition plan' });
  }
});

// PATCH /api/school/tuition-plans/:id
router.patch('/tuition-plans/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const fields = [];
    const values = [id, req.school.id];
    let paramIndex = 3;

    const fieldMap = {
      name: 'name',
      description: 'description',
      planType: 'plan_type',
      totalAmount: 'total_amount',
      numberOfPayments: 'number_of_payments',
      monthsBetweenPayments: 'months_between_payments',
      requiresDeposit: 'requires_deposit',
      depositAmount: 'deposit_amount',
      isActive: 'is_active',
    };

    for (const [key, dbField] of Object.entries(fieldMap)) {
      if (updates[key] !== undefined) {
        fields.push(`${dbField} = $${paramIndex}`);
        values.push(updates[key]);
        paramIndex++;
      }
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    const result = await pool.query(
      `UPDATE tuition_plans SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $1 AND school_id = $2 RETURNING *`,
      values
    );

    res.json({ plan: result.rows[0] });
  } catch (error) {
    console.error('Update tuition plan error:', error);
    res.status(500).json({ error: 'Failed to update tuition plan' });
  }
});

// GET /api/school/products
router.get('/products', async (req, res) => {
  try {
    const products = await pool.query(
      'SELECT * FROM products WHERE school_id = $1 ORDER BY created_at DESC',
      [req.school.id]
    );

    res.json({
      products: products.rows.map(p => ({
        id: p.id,
        name: p.name,
        description: p.description,
        category: p.category,
        amount: p.amount,
        allowCustomAmount: p.allow_custom_amount,
        minAmount: p.min_amount,
        maxAmount: p.max_amount,
        allowQuantity: p.allow_quantity,
        maxQuantityPerOrder: p.max_quantity_per_order,
        chargeSetupFee: p.charge_setup_fee,
        isActive: p.is_active,
      })),
    });
  } catch (error) {
    console.error('Products error:', error);
    res.status(500).json({ error: 'Failed to load products' });
  }
});

// POST /api/school/products
router.post('/products', async (req, res) => {
  try {
    const { name, description, category, amount, allowCustomAmount, minAmount, maxAmount, allowQuantity, maxQuantityPerOrder, chargeSetupFee } = req.body;

    const result = await pool.query(`
      INSERT INTO products (school_id, name, description, category, amount, allow_custom_amount, min_amount, max_amount, allow_quantity, max_quantity_per_order, charge_setup_fee)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `, [req.school.id, name, description, category || 'OTHER', amount, allowCustomAmount || false, minAmount, maxAmount, allowQuantity || false, maxQuantityPerOrder, chargeSetupFee || false]);

    res.json({ product: result.rows[0] });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// PATCH /api/school/products/:id
router.patch('/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const fields = [];
    const values = [id, req.school.id];
    let paramIndex = 3;

    const fieldMap = {
      name: 'name',
      description: 'description',
      category: 'category',
      amount: 'amount',
      allowCustomAmount: 'allow_custom_amount',
      minAmount: 'min_amount',
      maxAmount: 'max_amount',
      allowQuantity: 'allow_quantity',
      maxQuantityPerOrder: 'max_quantity_per_order',
      chargeSetupFee: 'charge_setup_fee',
      isActive: 'is_active',
    };

    for (const [key, dbField] of Object.entries(fieldMap)) {
      if (updates[key] !== undefined) {
        fields.push(`${dbField} = $${paramIndex}`);
        values.push(updates[key]);
        paramIndex++;
      }
    }

    const result = await pool.query(
      `UPDATE products SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $1 AND school_id = $2 RETURNING *`,
      values
    );

    res.json({ product: result.rows[0] });
  } catch (error) {
    console.error('Update product error:', error);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

// GET /api/school/discounts
router.get('/discounts', async (req, res) => {
  try {
    const discounts = await pool.query(
      'SELECT * FROM discounts WHERE school_id = $1 ORDER BY created_at DESC',
      [req.school.id]
    );

    res.json({
      discounts: discounts.rows.map(d => ({
        id: d.id,
        name: d.name,
        description: d.description,
        code: d.code,
        discountType: d.discount_type,
        percentOff: d.percent_off,
        amountOff: d.amount_off,
        maxUses: d.max_uses,
        usesCount: d.uses_count,
        maxUsesPerContact: d.max_uses_per_contact,
        validUntil: d.valid_until,
        appliesToTuition: d.applies_to_tuition,
        appliesToProducts: d.applies_to_products,
        isActive: d.is_active,
      })),
    });
  } catch (error) {
    console.error('Discounts error:', error);
    res.status(500).json({ error: 'Failed to load discounts' });
  }
});

// POST /api/school/discounts
router.post('/discounts', async (req, res) => {
  try {
    const { name, description, code, discountType, percentOff, amountOff, maxUses, maxUsesPerContact, validUntil, appliesToTuition, appliesToProducts } = req.body;

    const result = await pool.query(`
      INSERT INTO discounts (school_id, name, description, code, discount_type, percent_off, amount_off, max_uses, max_uses_per_contact, valid_until, applies_to_tuition, applies_to_products)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `, [req.school.id, name, description, code, discountType, percentOff, amountOff, maxUses, maxUsesPerContact, validUntil, appliesToTuition !== false, appliesToProducts || false]);

    res.json({ discount: result.rows[0] });
  } catch (error) {
    console.error('Create discount error:', error);
    res.status(500).json({ error: 'Failed to create discount' });
  }
});

// PATCH /api/school/discounts/:id
router.patch('/discounts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const fields = [];
    const values = [id, req.school.id];
    let paramIndex = 3;

    const fieldMap = {
      name: 'name',
      description: 'description',
      code: 'code',
      discountType: 'discount_type',
      percentOff: 'percent_off',
      amountOff: 'amount_off',
      maxUses: 'max_uses',
      maxUsesPerContact: 'max_uses_per_contact',
      validUntil: 'valid_until',
      appliesToTuition: 'applies_to_tuition',
      appliesToProducts: 'applies_to_products',
      isActive: 'is_active',
    };

    for (const [key, dbField] of Object.entries(fieldMap)) {
      if (updates[key] !== undefined) {
        fields.push(`${dbField} = $${paramIndex}`);
        values.push(updates[key]);
        paramIndex++;
      }
    }

    const result = await pool.query(
      `UPDATE discounts SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $1 AND school_id = $2 RETURNING *`,
      values
    );

    res.json({ discount: result.rows[0] });
  } catch (error) {
    console.error('Update discount error:', error);
    res.status(500).json({ error: 'Failed to update discount' });
  }
});

// GET /api/school/settings
router.get('/settings', async (req, res) => {
  try {
    res.json({
      settings: {
        id: req.school.id,
        name: req.school.name,
        email: req.school.email,
        phone: req.school.phone,
        logoUrl: req.school.logo_url,
        primaryColor: req.school.primary_color,
        stripeOnboardingComplete: req.school.stripe_onboarding_complete,
        cardSurchargePercent: req.school.card_surcharge_percent,
        lateFeeEnabled: req.school.late_fee_enabled,
        lateFeeGraceDays: req.school.late_fee_grace_days,
        lateFeeType: req.school.late_fee_type,
        lateFeeAmount: req.school.late_fee_amount,
        lateFeeMaxAmount: req.school.late_fee_max_amount,
        lateFeeAddToNext: req.school.late_fee_add_to_next,
        ghlFieldPaymentStatus: req.school.ghl_field_payment_status,
        ghlFieldBalanceRemaining: req.school.ghl_field_balance_remaining,
        ghlFieldNextPaymentDate: req.school.ghl_field_next_payment_date,
        ghlFieldPaymentsCompleted: req.school.ghl_field_payments_completed,
        confirmationRedirectUrl: req.school.confirmation_redirect_url,
      },
    });
  } catch (error) {
    console.error('Settings error:', error);
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

// PATCH /api/school/settings
router.patch('/settings', async (req, res) => {
  try {
    const updates = req.body;
    const fields = [];
    const values = [req.school.id];
    let paramIndex = 2;

    const fieldMap = {
      name: 'name',
      email: 'email',
      phone: 'phone',
      logoUrl: 'logo_url',
      primaryColor: 'primary_color',
      cardSurchargePercent: 'card_surcharge_percent',
      lateFeeEnabled: 'late_fee_enabled',
      lateFeeGraceDays: 'late_fee_grace_days',
      lateFeeType: 'late_fee_type',
      lateFeeAmount: 'late_fee_amount',
      lateFeeMaxAmount: 'late_fee_max_amount',
      lateFeeAddToNext: 'late_fee_add_to_next',
      ghlFieldPaymentStatus: 'ghl_field_payment_status',
      ghlFieldBalanceRemaining: 'ghl_field_balance_remaining',
      ghlFieldNextPaymentDate: 'ghl_field_next_payment_date',
      ghlFieldPaymentsCompleted: 'ghl_field_payments_completed',
      confirmationRedirectUrl: 'confirmation_redirect_url',
    };

    for (const [key, dbField] of Object.entries(fieldMap)) {
      if (updates[key] !== undefined) {
        fields.push(`${dbField} = $${paramIndex}`);
        values.push(updates[key]);
        paramIndex++;
      }
    }

    if (fields.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    const result = await pool.query(
      `UPDATE schools SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $1 RETURNING *`,
      values
    );

    req.school = result.rows[0];

    res.json({
      settings: {
        id: req.school.id,
        name: req.school.name,
        email: req.school.email,
        phone: req.school.phone,
        logoUrl: req.school.logo_url,
        primaryColor: req.school.primary_color,
        stripeOnboardingComplete: req.school.stripe_onboarding_complete,
        cardSurchargePercent: req.school.card_surcharge_percent,
      },
    });
  } catch (error) {
    console.error('Update settings error:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

export default router;

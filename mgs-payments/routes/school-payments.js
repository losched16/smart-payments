import express from 'express';
import crypto from 'crypto';
import { pool } from '../src/db.js';
import { verifySchoolSession } from './school-auth.js';

const router = express.Router();

// Apply auth middleware
router.use(verifySchoolSession);

// GET /api/school/subscriptions/:id
router.get('/subscriptions/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const subscription = await pool.query(`
      SELECT s.*,
        st.first_name as student_first_name, st.last_name as student_last_name,
        par.first_name as parent_first_name, par.last_name as parent_last_name,
        par.email as parent_email, par.phone as parent_phone,
        tp.name as plan_name
      FROM subscriptions s
      LEFT JOIN students st ON s.student_id = st.id
      LEFT JOIN parents par ON s.parent_id = par.id
      LEFT JOIN tuition_plans tp ON s.tuition_plan_id = tp.id
      WHERE s.id = $1 AND s.school_id = $2
    `, [id, req.school.id]);

    if (subscription.rows.length === 0) {
      return res.status(404).json({ error: 'Subscription not found' });
    }

    const s = subscription.rows[0];

    const payments = await pool.query(`
      SELECT * FROM payments 
      WHERE subscription_id = $1 
      ORDER BY created_at DESC
    `, [id]);

    res.json({
      subscription: {
        id: s.id,
        status: s.status,
        amountPerPayment: s.amount_per_payment,
        paymentsCompleted: s.payments_completed,
        totalPayments: s.total_payments,
        nextPaymentDate: s.next_payment_date,
        paymentMethod: s.payment_method,
        hasLateFee: s.has_late_fee,
        lateFeeAmount: s.late_fee_amount,
        creditBalance: s.credit_balance,
        pauseUntil: s.pause_until,
        createdAt: s.created_at,
        student: { firstName: s.student_first_name, lastName: s.student_last_name },
        parent: { 
          firstName: s.parent_first_name, 
          lastName: s.parent_last_name,
          email: s.parent_email,
          phone: s.parent_phone,
        },
        tuitionPlan: { name: s.plan_name },
        payments: payments.rows.map(p => ({
          id: p.id,
          paymentNumber: p.payment_number,
          totalAmount: p.amount,
          status: p.status,
          isManual: p.is_manual,
          createdAt: p.created_at,
        })),
      },
    });
  } catch (error) {
    console.error('Get subscription error:', error);
    res.status(500).json({ error: 'Failed to load subscription' });
  }
});

// POST /api/school/subscriptions/:id/pause
router.post('/subscriptions/:id/pause', async (req, res) => {
  try {
    const { id } = req.params;
    const { pauseUntil } = req.body;

    await pool.query(`
      UPDATE subscriptions 
      SET status = 'PAUSED', pause_until = $3, updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id, pauseUntil || null]);

    res.json({ success: true });
  } catch (error) {
    console.error('Pause subscription error:', error);
    res.status(500).json({ error: 'Failed to pause subscription' });
  }
});

// POST /api/school/subscriptions/:id/resume
router.post('/subscriptions/:id/resume', async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query(`
      UPDATE subscriptions 
      SET status = 'ACTIVE', pause_until = NULL, updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id]);

    res.json({ success: true });
  } catch (error) {
    console.error('Resume subscription error:', error);
    res.status(500).json({ error: 'Failed to resume subscription' });
  }
});

// POST /api/school/subscriptions/:id/cancel
router.post('/subscriptions/:id/cancel', async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query(`
      UPDATE subscriptions 
      SET status = 'CANCELLED', updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id]);

    res.json({ success: true });
  } catch (error) {
    console.error('Cancel subscription error:', error);
    res.status(500).json({ error: 'Failed to cancel subscription' });
  }
});

// POST /api/school/subscriptions/:id/apply-credit
router.post('/subscriptions/:id/apply-credit', async (req, res) => {
  try {
    const { id } = req.params;
    const { amount } = req.body;

    await pool.query(`
      UPDATE subscriptions 
      SET credit_balance = COALESCE(credit_balance, 0) + $3, updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id, amount]);

    res.json({ success: true });
  } catch (error) {
    console.error('Apply credit error:', error);
    res.status(500).json({ error: 'Failed to apply credit' });
  }
});

// POST /api/school/subscriptions/:id/waive-late-fee
router.post('/subscriptions/:id/waive-late-fee', async (req, res) => {
  try {
    const { id } = req.params;

    await pool.query(`
      UPDATE subscriptions 
      SET has_late_fee = false, late_fee_amount = 0, updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id]);

    res.json({ success: true });
  } catch (error) {
    console.error('Waive late fee error:', error);
    res.status(500).json({ error: 'Failed to waive late fee' });
  }
});

// POST /api/school/subscriptions/:id/extend
router.post('/subscriptions/:id/extend', async (req, res) => {
  try {
    const { id } = req.params;
    const { additionalPayments } = req.body;

    await pool.query(`
      UPDATE subscriptions 
      SET total_payments = total_payments + $3, updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id, additionalPayments]);

    res.json({ success: true });
  } catch (error) {
    console.error('Extend subscription error:', error);
    res.status(500).json({ error: 'Failed to extend subscription' });
  }
});

// POST /api/school/subscriptions/:id/change-method
router.post('/subscriptions/:id/change-method', async (req, res) => {
  try {
    const { id } = req.params;
    const { paymentMethod } = req.body;

    await pool.query(`
      UPDATE subscriptions 
      SET payment_method = $3, updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id, paymentMethod]);

    res.json({ success: true });
  } catch (error) {
    console.error('Change method error:', error);
    res.status(500).json({ error: 'Failed to change payment method' });
  }
});

// POST /api/school/payments/:id/refund
router.post('/payments/:id/refund', async (req, res) => {
  try {
    const { id } = req.params;
    const { amount } = req.body;

    const payment = await pool.query('SELECT * FROM payments WHERE id = $1', [id]);

    if (payment.rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    const p = payment.rows[0];

    await pool.query(`
      UPDATE payments 
      SET status = $2, refunded_amount = COALESCE(refunded_amount, 0) + $3, updated_at = NOW()
      WHERE id = $1
    `, [id, amount >= p.amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED', amount]);

    res.json({ success: true });
  } catch (error) {
    console.error('Refund error:', error);
    res.status(500).json({ error: 'Failed to process refund' });
  }
});

// POST /api/school/payments/record-manual
router.post('/payments/record-manual', async (req, res) => {
  try {
    const { parentId, subscriptionId, amount, description, paymentMethod, referenceNumber, notes } = req.body;

    const result = await pool.query(`
      INSERT INTO payments (school_id, parent_id, subscription_id, amount, description, payment_method, reference_number, notes, status, is_manual)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SUCCEEDED', true)
      RETURNING *
    `, [req.school.id, parentId, subscriptionId, amount, description, paymentMethod, referenceNumber, notes]);

    if (subscriptionId) {
      await pool.query(`
        UPDATE subscriptions 
        SET payments_completed = payments_completed + 1,
            status = CASE WHEN payments_completed + 1 >= total_payments THEN 'COMPLETED' ELSE status END,
            updated_at = NOW()
        WHERE id = $1
      `, [subscriptionId]);
    }

    res.json({ payment: result.rows[0] });
  } catch (error) {
    console.error('Record manual payment error:', error);
    res.status(500).json({ error: 'Failed to record payment' });
  }
});

// POST /api/school/students
router.post('/students', async (req, res) => {
  try {
    const { parentId, firstName, lastName, grade } = req.body;

    const result = await pool.query(`
      INSERT INTO students (school_id, parent_id, first_name, last_name, grade)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [req.school.id, parentId, firstName, lastName, grade]);

    res.json({ student: result.rows[0] });
  } catch (error) {
    console.error('Add student error:', error);
    res.status(500).json({ error: 'Failed to add student' });
  }
});

// GET /api/school/invoices
router.get('/invoices', async (req, res) => {
  try {
    const invoices = await pool.query(`
      SELECT i.*,
        par.first_name as parent_first_name, par.last_name as parent_last_name, par.email as parent_email
      FROM invoices i
      LEFT JOIN parents par ON i.parent_id = par.id
      WHERE i.school_id = $1
      ORDER BY i.created_at DESC
    `, [req.school.id]);

    res.json({
      invoices: invoices.rows.map(i => ({
        id: i.id,
        invoiceNumber: i.invoice_number,
        status: i.status,
        totalAmount: i.total_amount,
        paidAmount: i.paid_amount,
        dueDate: i.due_date,
        createdAt: i.created_at,
        parent: {
          firstName: i.parent_first_name,
          lastName: i.parent_last_name,
          email: i.parent_email,
        },
        checkoutLink: i.checkout_link_token ? { token: i.checkout_link_token } : null,
      })),
    });
  } catch (error) {
    console.error('Invoices error:', error);
    res.status(500).json({ error: 'Failed to load invoices' });
  }
});

// POST /api/school/invoices
router.post('/invoices', async (req, res) => {
  try {
    const { parentId, studentId, dueDate, notes, items } = req.body;

    const totalAmount = items.reduce((sum, item) => sum + (item.unitAmount * item.quantity), 0);

    const countResult = await pool.query(
      'SELECT COUNT(*) FROM invoices WHERE school_id = $1',
      [req.school.id]
    );
    const invoiceNumber = `INV-${String(parseInt(countResult.rows[0].count) + 1).padStart(5, '0')}`;

    const result = await pool.query(`
      INSERT INTO invoices (school_id, parent_id, student_id, invoice_number, total_amount, due_date, notes, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'DRAFT')
      RETURNING *
    `, [req.school.id, parentId, studentId, invoiceNumber, totalAmount, dueDate, notes]);

    const invoice = result.rows[0];

    for (const item of items) {
      await pool.query(`
        INSERT INTO invoice_items (invoice_id, description, quantity, unit_amount, total_amount)
        VALUES ($1, $2, $3, $4, $5)
      `, [invoice.id, item.description, item.quantity, item.unitAmount, item.unitAmount * item.quantity]);
    }

    res.json({ invoice });
  } catch (error) {
    console.error('Create invoice error:', error);
    res.status(500).json({ error: 'Failed to create invoice' });
  }
});

// POST /api/school/invoices/:id/send
router.post('/invoices/:id/send', async (req, res) => {
  try {
    const { id } = req.params;

    const token = crypto.randomBytes(32).toString('hex');

    const invoice = await pool.query(
      'SELECT * FROM invoices WHERE id = $1 AND school_id = $2',
      [id, req.school.id]
    );

    if (invoice.rows.length === 0) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    await pool.query(`
      INSERT INTO checkout_links (school_id, token, invoice_id, amount, description, parent_id)
      VALUES ($1, $2, $3, $4, $5, $6)
    `, [req.school.id, token, id, invoice.rows[0].total_amount, `Invoice ${invoice.rows[0].invoice_number}`, invoice.rows[0].parent_id]);

    await pool.query(`
      UPDATE invoices 
      SET status = 'SENT', checkout_link_token = $3, sent_at = NOW(), updated_at = NOW()
      WHERE id = $1 AND school_id = $2
    `, [id, req.school.id, token]);

    const checkoutUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/checkout/${token}`;

    res.json({ success: true, checkoutUrl });
  } catch (error) {
    console.error('Send invoice error:', error);
    res.status(500).json({ error: 'Failed to send invoice' });
  }
});

// GET /api/school/checkout-links
router.get('/checkout-links', async (req, res) => {
  try {
    const links = await pool.query(`
      SELECT cl.*,
        par.first_name as parent_first_name, par.last_name as parent_last_name,
        st.first_name as student_first_name, st.last_name as student_last_name
      FROM checkout_links cl
      LEFT JOIN parents par ON cl.parent_id = par.id
      LEFT JOIN students st ON cl.student_id = st.id
      WHERE cl.school_id = $1
      ORDER BY cl.created_at DESC
    `, [req.school.id]);

    res.json({
      links: links.rows.map(l => ({
        id: l.id,
        token: l.token,
        amount: l.amount,
        description: l.description,
        expiresAt: l.expires_at,
        usedAt: l.used_at,
        createdAt: l.created_at,
        parent: l.parent_first_name ? { firstName: l.parent_first_name, lastName: l.parent_last_name } : null,
        student: l.student_first_name ? { firstName: l.student_first_name, lastName: l.student_last_name } : null,
      })),
    });
  } catch (error) {
    console.error('Checkout links error:', error);
    res.status(500).json({ error: 'Failed to load checkout links' });
  }
});

// POST /api/school/checkout-links
router.post('/checkout-links', async (req, res) => {
  try {
    const { tuitionPlanId, productId, parentId, studentId, amount, description, quantity, allowPaymentPlanChoice, expiresIn } = req.body;

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + (expiresIn || 7));

    let finalAmount = amount;
    let finalDescription = description;

    if (tuitionPlanId) {
      const plan = await pool.query('SELECT * FROM tuition_plans WHERE id = $1', [tuitionPlanId]);
      if (plan.rows.length > 0) {
        finalAmount = plan.rows[0].total_amount;
        finalDescription = plan.rows[0].name;
      }
    }

    if (productId) {
      const product = await pool.query('SELECT * FROM products WHERE id = $1', [productId]);
      if (product.rows.length > 0) {
        finalAmount = product.rows[0].amount * (quantity || 1);
        finalDescription = product.rows[0].name;
      }
    }

    const result = await pool.query(`
      INSERT INTO checkout_links (school_id, token, tuition_plan_id, product_id, parent_id, student_id, amount, description, expires_at, allow_payment_plan_choice)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `, [req.school.id, token, tuitionPlanId, productId, parentId, studentId, finalAmount, finalDescription, expiresAt, allowPaymentPlanChoice !== false]);

    res.json({
      link: {
        id: result.rows[0].id,
        token: result.rows[0].token,
        amount: result.rows[0].amount,
        description: result.rows[0].description,
        expiresAt: result.rows[0].expires_at,
      },
    });
  } catch (error) {
    console.error('Create checkout link error:', error);
    res.status(500).json({ error: 'Failed to create checkout link' });
  }
});

export default router;

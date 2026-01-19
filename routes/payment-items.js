const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const { generateSecureToken } = require('../utils/crypto');

/**
 * Create a secure payment link
 * POST /api/payment-items
 */
router.post('/', async (req, res) => {
  try {
    const {
      ghlLocationId,
      ghlContactId,
      studentName,
      description,
      amount,
      isTuition,
      paymentType,
      expiresInHours
    } = req.body;

    // Validate required fields
    if (!ghlLocationId || !ghlContactId || !studentName || !description || !amount) {
      return res.status(400).json({
        error: 'Missing required fields: ghlLocationId, ghlContactId, studentName, description, amount'
      });
    }

    // Get school
    const school = db.prepare('SELECT * FROM schools WHERE ghl_location_id = ?').get(ghlLocationId);

    if (!school) {
      return res.status(404).json({ error: 'School not found. Please complete onboarding first.' });
    }

    if (!school.onboarding_complete) {
      return res.status(400).json({ error: 'School onboarding is not complete' });
    }

    // Generate secure token
    const token = generateSecureToken();

    // Calculate expiration (default 7 days)
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + (expiresInHours || 168));

    // Insert payment item
    const result = db.prepare(`
      INSERT INTO payment_items (
        token, school_id, ghl_contact_id, student_name, description, 
        amount, is_tuition, payment_type, expires_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      token,
      school.id,
      ghlContactId,
      studentName,
      description,
      amount,
      isTuition ? 1 : 0,
      paymentType || 'other',
      expiresAt.toISOString()
    );

    // Generate checkout URL
    const checkoutUrl = `${process.env.APP_URL}/checkout/${token}`;

    res.json({
      success: true,
      paymentItemId: result.lastInsertRowid,
      token,
      checkoutUrl,
      expiresAt: expiresAt.toISOString()
    });
  } catch (err) {
    console.error('Error creating payment item:', err);
    res.status(500).json({ error: 'Failed to create payment link', details: err.message });
  }
});

/**
 * Get payment item details by token
 * GET /api/payment-items/:token
 */
router.get('/:token', async (req, res) => {
  try {
    const { token } = req.params;

    const paymentItem = db.prepare(`
      SELECT pi.*, s.school_name, s.stripe_account_id, s.ghl_location_id
      FROM payment_items pi
      JOIN schools s ON pi.school_id = s.id
      WHERE pi.token = ?
    `).get(token);

    if (!paymentItem) {
      return res.status(404).json({ error: 'Payment link not found or expired' });
    }

    // Check if expired
    if (new Date(paymentItem.expires_at) < new Date()) {
      return res.status(410).json({ error: 'Payment link has expired' });
    }

    // Check if already used
    if (paymentItem.used) {
      return res.status(410).json({ error: 'Payment link has already been used' });
    }

    res.json({
      studentName: paymentItem.student_name,
      description: paymentItem.description,
      amount: paymentItem.amount,
      isTuition: paymentItem.is_tuition === 1,
      paymentType: paymentItem.payment_type,
      schoolName: paymentItem.school_name,
      ghlLocationId: paymentItem.ghl_location_id,
      ghlContactId: paymentItem.ghl_contact_id
    });
  } catch (err) {
    console.error('Error fetching payment item:', err);
    res.status(500).json({ error: 'Failed to fetch payment details' });
  }
});

/**
 * Mark payment item as used
 * POST /api/payment-items/:token/use
 */
router.post('/:token/use', async (req, res) => {
  try {
    const { token } = req.params;

    db.prepare('UPDATE payment_items SET used = 1 WHERE token = ?').run(token);

    res.json({ success: true });
  } catch (err) {
    console.error('Error marking payment item as used:', err);
    res.status(500).json({ error: 'Failed to update payment item' });
  }
});

/**
 * List all payment items for a school
 * GET /api/payment-items/school/:ghlLocationId
 */
router.get('/school/:ghlLocationId', async (req, res) => {
  try {
    const { ghlLocationId } = req.params;

    const school = db.prepare('SELECT * FROM schools WHERE ghl_location_id = ?').get(ghlLocationId);

    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }

    const items = db.prepare(`
      SELECT * FROM payment_items 
      WHERE school_id = ?
      ORDER BY created_at DESC
      LIMIT 100
    `).all(school.id);

    res.json({
      items: items.map(item => ({
        id: item.id,
        token: item.token,
        studentName: item.student_name,
        description: item.description,
        amount: item.amount,
        isTuition: item.is_tuition === 1,
        used: item.used === 1,
        expiresAt: item.expires_at,
        createdAt: item.created_at,
        checkoutUrl: `${process.env.APP_URL}/checkout/${item.token}`
      }))
    });
  } catch (err) {
    console.error('Error listing payment items:', err);
    res.status(500).json({ error: 'Failed to list payment items' });
  }
});

module.exports = router;

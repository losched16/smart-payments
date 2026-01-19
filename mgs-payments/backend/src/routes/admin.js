const express = require('express');
const { body, validationResult } = require('express-validator');
const db = require('../config/database');
const logger = require('../utils/logger');

const router = express.Router();

// Simple admin auth middleware (enhance with JWT in production)
const adminAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No authorization token' });
  }
  // TODO: Validate JWT token
  next();
};

/**
 * GET /api/admin/dashboard
 * Get dashboard statistics
 */
router.get('/dashboard', adminAuth, async (req, res) => {
  try {
    // Get overall stats
    const statsResult = await db.query('SELECT * FROM dashboard_stats');
    const stats = statsResult.rows[0];

    // Get recent payments
    const recentPaymentsResult = await db.query(
      `SELECT p.*, s.name as school_name, st.student_name
       FROM payments p
       JOIN schools s ON p.school_id = s.id
       JOIN students st ON p.student_id = st.id
       ORDER BY p.created_at DESC
       LIMIT 10`
    );

    // Get school stats
    const schoolStatsResult = await db.query(
      'SELECT * FROM school_payment_stats ORDER BY total_revenue DESC'
    );

    res.json({
      success: true,
      stats: {
        active_schools: stats.active_schools,
        total_students: stats.total_students,
        active_subscriptions: stats.active_subscriptions,
        total_revenue: stats.total_revenue,
        revenue_last_30_days: stats.revenue_last_30_days,
        total_payments: stats.total_payments,
        payments_last_7_days: stats.payments_last_7_days
      },
      recent_payments: recentPaymentsResult.rows,
      school_stats: schoolStatsResult.rows
    });

  } catch (error) {
    logger.error('Error getting dashboard stats:', error);
    res.status(500).json({
      error: 'Failed to get dashboard data',
      message: error.message
    });
  }
});

/**
 * GET /api/admin/schools
 * List all schools
 */
router.get('/schools', adminAuth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT s.*,
        COUNT(DISTINCT st.id) as student_count,
        COUNT(DISTINCT CASE WHEN sub.status = 'active' THEN sub.id END) as active_subscription_count
       FROM schools s
       LEFT JOIN students st ON st.school_id = s.id
       LEFT JOIN subscriptions sub ON sub.student_id = st.id
       GROUP BY s.id
       ORDER BY s.created_at DESC`
    );

    res.json({
      success: true,
      schools: result.rows
    });

  } catch (error) {
    logger.error('Error getting schools:', error);
    res.status(500).json({
      error: 'Failed to get schools',
      message: error.message
    });
  }
});

/**
 * GET /api/admin/payments
 * List all payments with filters
 */
router.get('/payments', adminAuth, async (req, res) => {
  try {
    const {
      school_id,
      status,
      item_type,
      date_from,
      date_to,
      limit = 50,
      offset = 0
    } = req.query;

    let query = `
      SELECT p.*, s.name as school_name, st.student_name, st.ghl_contact_id
      FROM payments p
      JOIN schools s ON p.school_id = s.id
      JOIN students st ON p.student_id = st.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (school_id) {
      query += ` AND p.school_id = $${paramIndex}`;
      params.push(school_id);
      paramIndex++;
    }

    if (status) {
      query += ` AND p.status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    if (item_type) {
      query += ` AND p.item_type = $${paramIndex}`;
      params.push(item_type);
      paramIndex++;
    }

    if (date_from) {
      query += ` AND p.created_at >= $${paramIndex}`;
      params.push(date_from);
      paramIndex++;
    }

    if (date_to) {
      query += ` AND p.created_at <= $${paramIndex}`;
      params.push(date_to);
      paramIndex++;
    }

    query += ` ORDER BY p.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await db.query(query, params);

    // Get total count
    let countQuery = `
      SELECT COUNT(*) as total
      FROM payments p
      WHERE 1=1
    `;
    const countParams = params.slice(0, -2); // Remove limit and offset

    if (school_id) countQuery += ` AND p.school_id = $1`;
    if (status) countQuery += ` AND p.status = $${countParams.indexOf(status) + 1}`;
    if (item_type) countQuery += ` AND p.item_type = $${countParams.indexOf(item_type) + 1}`;
    if (date_from) countQuery += ` AND p.created_at >= $${countParams.indexOf(date_from) + 1}`;
    if (date_to) countQuery += ` AND p.created_at <= $${countParams.indexOf(date_to) + 1}`;

    const countResult = await db.query(countQuery, countParams);

    res.json({
      success: true,
      payments: result.rows,
      total: parseInt(countResult.rows[0].total),
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

  } catch (error) {
    logger.error('Error getting payments:', error);
    res.status(500).json({
      error: 'Failed to get payments',
      message: error.message
    });
  }
});

/**
 * GET /api/admin/subscriptions
 * List all subscriptions
 */
router.get('/subscriptions', adminAuth, async (req, res) => {
  try {
    const { school_id, status, limit = 50, offset = 0 } = req.query;

    let query = `
      SELECT sub.*, s.name as school_name, st.student_name, st.ghl_contact_id
      FROM subscriptions sub
      JOIN schools s ON sub.school_id = s.id
      JOIN students st ON sub.student_id = st.id
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (school_id) {
      query += ` AND sub.school_id = $${paramIndex}`;
      params.push(school_id);
      paramIndex++;
    }

    if (status) {
      query += ` AND sub.status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    query += ` ORDER BY sub.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parseInt(limit), parseInt(offset));

    const result = await db.query(query, params);

    res.json({
      success: true,
      subscriptions: result.rows,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

  } catch (error) {
    logger.error('Error getting subscriptions:', error);
    res.status(500).json({
      error: 'Failed to get subscriptions',
      message: error.message
    });
  }
});

/**
 * POST /api/admin/generate-checkout
 * Generate a checkout link (same as /api/checkout/create but with admin auth)
 */
router.post('/generate-checkout',
  [
    adminAuth,
    body('school_id').isUUID(),
    body('ghl_contact_id').notEmpty(),
    body('student_name').notEmpty(),
    body('amount').isInt({ min: 100 }),
    body('description').notEmpty(),
    body('item_type').isIn(['tuition', 'event', 'merchandise', 'other'])
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    try {
      // Forward to checkout creation
      const checkoutController = require('./checkout');
      req.url = '/create';
      checkoutController.handle(req, res);

    } catch (error) {
      logger.error('Error generating checkout:', error);
      res.status(500).json({
        error: 'Failed to generate checkout link',
        message: error.message
      });
    }
  }
);

/**
 * GET /api/admin/ghl-sync-status
 * Get GHL sync status
 */
router.get('/ghl-sync-status', adminAuth, async (req, res) => {
  try {
    const result = await db.query(
      `SELECT gss.*, 
        CASE 
          WHEN gss.entity_type = 'payment' THEN (SELECT description FROM payments WHERE id = gss.entity_id)
          WHEN gss.entity_type = 'subscription' THEN (SELECT description FROM subscriptions WHERE id = gss.entity_id)
        END as description
       FROM ghl_sync_status gss
       WHERE gss.sync_status IN ('pending', 'failed')
       ORDER BY gss.created_at DESC
       LIMIT 50`
    );

    res.json({
      success: true,
      sync_issues: result.rows
    });

  } catch (error) {
    logger.error('Error getting GHL sync status:', error);
    res.status(500).json({
      error: 'Failed to get sync status',
      message: error.message
    });
  }
});

/**
 * POST /api/admin/retry-ghl-sync/:entityType/:entityId
 * Retry GHL sync for a specific entity
 */
router.post('/retry-ghl-sync/:entityType/:entityId', adminAuth, async (req, res) => {
  try {
    const { entityType, entityId } = req.params;

    if (!['payment', 'subscription'].includes(entityType)) {
      return res.status(400).json({ error: 'Invalid entity type' });
    }

    // Get entity
    let entity, student;
    if (entityType === 'payment') {
      const result = await db.query(
        'SELECT p.*, st.* FROM payments p JOIN students st ON p.student_id = st.id WHERE p.id = $1',
        [entityId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Payment not found' });
      }
      entity = result.rows[0];
      student = result.rows[0];
    } else {
      const result = await db.query(
        'SELECT sub.*, st.* FROM subscriptions sub JOIN students st ON sub.student_id = st.id WHERE sub.id = $1',
        [entityId]
      );
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Subscription not found' });
      }
      entity = result.rows[0];
      student = result.rows[0];
    }

    // Retry sync
    const ghlService = require('../services/ghl');
    let result;
    
    if (entityType === 'payment') {
      result = await ghlService.syncPaymentToContact(entity, student);
    } else {
      result = await ghlService.syncSubscriptionToContact(entity, student);
    }

    if (result.success) {
      // Update sync status
      await db.query(
        `UPDATE ghl_sync_status
         SET sync_status = 'synced', last_synced_at = CURRENT_TIMESTAMP
         WHERE entity_type = $1 AND entity_id = $2`,
        [entityType, entityId]
      );
    }

    res.json({
      success: result.success,
      message: result.success ? 'Sync completed successfully' : 'Sync failed',
      error: result.error
    });

  } catch (error) {
    logger.error('Error retrying GHL sync:', error);
    res.status(500).json({
      error: 'Failed to retry sync',
      message: error.message
    });
  }
});

module.exports = router;

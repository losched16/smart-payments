const axios = require('axios');
const logger = require('../utils/logger');

const GHL_API_URL = process.env.GHL_API_URL || 'https://services.leadconnectorhq.com';
const GHL_API_KEY = process.env.GHL_API_KEY;

/**
 * Create axios instance with auth
 */
const ghlClient = axios.create({
  baseURL: GHL_API_URL,
  headers: {
    'Authorization': `Bearer ${GHL_API_KEY}`,
    'Content-Type': 'application/json'
  }
});

/**
 * Sync payment to GHL contact
 */
async function syncPaymentToContact(payment, student, subscription = null) {
  if (!process.env.ENABLE_GHL_SYNC || process.env.ENABLE_GHL_SYNC === 'false') {
    logger.debug('GHL sync disabled, skipping');
    return { success: true, skipped: true };
  }

  try {
    const contactId = student.ghl_contact_id;
    const locationId = student.school_id; // Assuming school stores GHL location ID

    // Prepare custom fields
    const customFields = {
      payment_status: payment.status,
      last_payment_amount: (payment.net_amount / 100).toFixed(2),
      last_payment_date: payment.paid_at || payment.created_at,
      total_paid: (student.total_paid / 100).toFixed(2)
    };

    // Add subscription fields if applicable
    if (subscription) {
      customFields.payment_plan_type = subscription.plan_type;
      customFields.next_payment_date = subscription.next_payment_date;
      customFields.payments_remaining = subscription.number_of_payments - subscription.payments_completed;
    }

    // Update contact
    await ghlClient.patch(`/contacts/${contactId}`, {
      customFields
    });

    // Add note to contact
    const note = `Payment ${payment.status}: $${(payment.net_amount / 100).toFixed(2)} - ${payment.description}`;
    await ghlClient.post(`/contacts/${contactId}/notes`, {
      body: note
    });

    // Add tag
    const tag = payment.status === 'succeeded' ? 'payment_received' : 'payment_failed';
    await ghlClient.post(`/contacts/${contactId}/tags`, {
      tags: [tag]
    });

    logger.info('Synced payment to GHL:', {
      contactId,
      paymentId: payment.id,
      status: payment.status
    });

    return { success: true };
  } catch (error) {
    logger.error('Error syncing payment to GHL:', {
      error: error.message,
      paymentId: payment.id
    });

    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Sync subscription to GHL contact
 */
async function syncSubscriptionToContact(subscription, student) {
  if (!process.env.ENABLE_GHL_SYNC || process.env.ENABLE_GHL_SYNC === 'false') {
    logger.debug('GHL sync disabled, skipping');
    return { success: true, skipped: true };
  }

  try {
    const contactId = student.ghl_contact_id;

    // Update custom fields
    const customFields = {
      payment_plan_type: subscription.plan_type,
      payment_plan_status: subscription.status,
      next_payment_date: subscription.next_payment_date,
      payments_remaining: subscription.number_of_payments - subscription.payments_completed,
      payment_amount: (subscription.payment_amount / 100).toFixed(2),
      total_plan_amount: (subscription.total_amount / 100).toFixed(2)
    };

    await ghlClient.patch(`/contacts/${contactId}`, {
      customFields
    });

    // Add note
    const note = `Payment plan ${subscription.status}: ${subscription.plan_type} - $${(subscription.total_amount / 100).toFixed(2)} total`;
    await ghlClient.post(`/contacts/${contactId}/notes`, {
      body: note
    });

    // Add tag
    const tag = subscription.status === 'active' ? 'payment_plan_active' : 'payment_plan_inactive';
    await ghlClient.post(`/contacts/${contactId}/tags`, {
      tags: [tag]
    });

    // Create opportunity for tuition
    if (subscription.plan_type !== 'other') {
      await ghlClient.post('/opportunities', {
        contact_id: contactId,
        name: `${subscription.description} - Payment Plan`,
        monetary_value: subscription.total_amount / 100,
        status: subscription.status === 'active' ? 'open' : 'closed'
      });
    }

    logger.info('Synced subscription to GHL:', {
      contactId,
      subscriptionId: subscription.id,
      status: subscription.status
    });

    return { success: true };
  } catch (error) {
    logger.error('Error syncing subscription to GHL:', {
      error: error.message,
      subscriptionId: subscription.id
    });

    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Get contact from GHL
 */
async function getContact(contactId) {
  try {
    const response = await ghlClient.get(`/contacts/${contactId}`);
    return response.data.contact;
  } catch (error) {
    logger.error('Error getting contact from GHL:', {
      error: error.message,
      contactId
    });
    throw error;
  }
}

/**
 * Create custom fields in GHL if they don't exist
 */
async function ensureCustomFields(locationId) {
  const fields = [
    { key: 'payment_status', name: 'Payment Status', dataType: 'TEXT' },
    { key: 'payment_plan_type', name: 'Payment Plan Type', dataType: 'TEXT' },
    { key: 'payment_plan_status', name: 'Payment Plan Status', dataType: 'TEXT' },
    { key: 'total_paid', name: 'Total Paid', dataType: 'TEXT' },
    { key: 'next_payment_date', name: 'Next Payment Date', dataType: 'TEXT' },
    { key: 'payments_remaining', name: 'Payments Remaining', dataType: 'TEXT' },
    { key: 'last_payment_amount', name: 'Last Payment Amount', dataType: 'TEXT' },
    { key: 'last_payment_date', name: 'Last Payment Date', dataType: 'TEXT' },
    { key: 'payment_amount', name: 'Payment Amount', dataType: 'TEXT' },
    { key: 'total_plan_amount', name: 'Total Plan Amount', dataType: 'TEXT' }
  ];

  try {
    for (const field of fields) {
      try {
        await ghlClient.post(`/locations/${locationId}/customFields`, field);
        logger.info(`Created custom field: ${field.key}`);
      } catch (error) {
        if (error.response?.status === 409) {
          // Field already exists, skip
          logger.debug(`Custom field already exists: ${field.key}`);
        } else {
          throw error;
        }
      }
    }
  } catch (error) {
    logger.error('Error creating custom fields:', error);
    throw error;
  }
}

/**
 * Send notification to school admin
 */
async function notifySchoolAdmin(locationId, message, type = 'info') {
  try {
    // This would send a notification through GHL
    // Implementation depends on GHL's notification API
    logger.info('School notification:', { locationId, message, type });
  } catch (error) {
    logger.error('Error sending notification:', error);
  }
}

module.exports = {
  syncPaymentToContact,
  syncSubscriptionToContact,
  getContact,
  ensureCustomFields,
  notifySchoolAdmin
};

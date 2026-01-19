import axios from 'axios';
import dotenv from 'dotenv';

dotenv.config();

const ghlApi = axios.create({
  baseURL: process.env.GHL_API_BASE_URL,
  headers: {
    'Authorization': `Bearer ${process.env.GHL_API_KEY}`,
    'Content-Type': 'application/json'
  }
});

// Get contact details
export async function getContact(contactId) {
  try {
    const response = await ghlApi.get(`/contacts/${contactId}`);
    return response.data.contact;
  } catch (error) {
    console.error('Error fetching GHL contact:', error.response?.data || error.message);
    throw error;
  }
}

// Add note to contact
export async function addContactNote(contactId, note) {
  try {
    await ghlApi.post(`/contacts/${contactId}/notes`, {
      body: note
    });
  } catch (error) {
    console.error('Error adding GHL note:', error.response?.data || error.message);
  }
}

// Add tag to contact
export async function addContactTag(contactId, tag) {
  try {
    await ghlApi.post(`/contacts/${contactId}/tags`, {
      tags: [tag]
    });
  } catch (error) {
    console.error('Error adding GHL tag:', error.response?.data || error.message);
  }
}

// Create custom field value
export async function updateContactCustomField(contactId, fieldKey, value) {
  try {
    await ghlApi.put(`/contacts/${contactId}`, {
      customFields: {
        [fieldKey]: value
      }
    });
  } catch (error) {
    console.error('Error updating GHL custom field:', error.response?.data || error.message);
  }
}

// Log payment transaction in GHL
export async function logPaymentTransaction(contactId, transaction) {
  const note = `
💰 Payment Received
Amount: $${(transaction.amount / 100).toFixed(2)}
${transaction.surcharge_amount > 0 ? `Surcharge: $${(transaction.surcharge_amount / 100).toFixed(2)}\n` : ''}
Method: ${transaction.payment_method_type.toUpperCase()}
Item: ${transaction.item_name || 'Payment'}
Student: ${transaction.student_name}
Type: ${transaction.payment_type === 'subscription' ? 'Subscription Payment' : 'One-Time'}
Status: ${transaction.status}
Transaction ID: ${transaction.id}
Date: ${new Date(transaction.created_at).toLocaleString()}
  `.trim();
  
  await addContactNote(contactId, note);
  
  // Add tag based on payment status
  if (transaction.status === 'succeeded') {
    await addContactTag(contactId, 'payment-received');
  }
}

// Log subscription creation in GHL
export async function logSubscriptionCreation(contactId, subscription) {
  const note = `
🔄 Payment Plan Created
Student: ${subscription.student_name}
Plan: ${subscription.plan_type === 'monthly' ? 'Monthly Autopay' : '2-Pay Plan'}
Total Payments: ${subscription.total_payments}
Amount per Payment: $${(subscription.amount_per_payment / 100).toFixed(2)}
Payment Method: ${subscription.payment_method_type.toUpperCase()}
Next Payment: ${new Date(subscription.next_payment_date).toLocaleDateString()}
Subscription ID: ${subscription.id}
  `.trim();
  
  await addContactNote(contactId, note);
  await addContactTag(contactId, 'active-payment-plan');
}

// Log subscription completion in GHL
export async function logSubscriptionCompletion(contactId, subscription) {
  const note = `
✅ Payment Plan Completed
Student: ${subscription.student_name}
Total Payments Made: ${subscription.payments_completed}/${subscription.total_payments}
Subscription ID: ${subscription.id}
  `.trim();
  
  await addContactNote(contactId, note);
  await addContactTag(contactId, 'payment-plan-complete');
}

// Update payment plan status in custom field
export async function updatePaymentPlanStatus(contactId, studentName, status, remaining) {
  const fieldValue = `${studentName}: ${status} (${remaining} payments remaining)`;
  await updateContactCustomField(contactId, 'payment_plan_status', fieldValue);
}

export default ghlApi;

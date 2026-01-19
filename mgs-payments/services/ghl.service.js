const axios = require('axios');

class GHLService {
  constructor() {
    this.apiKey = process.env.GHL_API_KEY;
    this.apiUrl = process.env.GHL_API_URL || 'https://rest.gohighlevel.com/v1';
  }

  /**
   * Get contact information from GHL
   */
  async getContact(contactId, locationId) {
    try {
      const response = await axios.get(`${this.apiUrl}/contacts/${contactId}`, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Version': '2021-07-28'
        },
        params: {
          locationId
        }
      });
      
      return response.data.contact;
    } catch (err) {
      console.error('Error fetching contact from GHL:', err.message);
      throw new Error('Failed to fetch contact information');
    }
  }

  /**
   * Update contact with payment information
   */
  async updateContactPaymentStatus(contactId, locationId, paymentData) {
    try {
      const customFields = {
        'last_payment_date': new Date().toISOString(),
        'last_payment_amount': paymentData.amount / 100,
        'payment_status': paymentData.status,
        'subscription_status': paymentData.subscriptionStatus || 'none'
      };

      await axios.put(
        `${this.apiUrl}/contacts/${contactId}`,
        {
          locationId,
          customFields
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            'Version': '2021-07-28'
          }
        }
      );

      return true;
    } catch (err) {
      console.error('Error updating contact in GHL:', err.message);
      return false;
    }
  }

  /**
   * Add note to contact timeline
   */
  async addContactNote(contactId, locationId, note) {
    try {
      await axios.post(
        `${this.apiUrl}/contacts/${contactId}/notes`,
        {
          body: note,
          locationId
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            'Version': '2021-07-28'
          }
        }
      );

      return true;
    } catch (err) {
      console.error('Error adding note to GHL contact:', err.message);
      return false;
    }
  }

  /**
   * Create a task/reminder for payment follow-up
   */
  async createPaymentTask(contactId, locationId, taskData) {
    try {
      await axios.post(
        `${this.apiUrl}/contacts/${contactId}/tasks`,
        {
          title: taskData.title,
          body: taskData.body,
          dueDate: taskData.dueDate,
          locationId
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
            'Version': '2021-07-28'
          }
        }
      );

      return true;
    } catch (err) {
      console.error('Error creating task in GHL:', err.message);
      return false;
    }
  }

  /**
   * Log successful payment to contact
   */
  async logPayment(contactId, locationId, paymentDetails) {
    const note = `
💳 Payment Received
Amount: $${(paymentDetails.amount / 100).toFixed(2)}
Method: ${paymentDetails.paymentMethod}
Student: ${paymentDetails.studentName}
Type: ${paymentDetails.paymentType}
${paymentDetails.subscriptionInfo ? `Subscription: ${paymentDetails.subscriptionInfo}` : ''}
Status: ${paymentDetails.status}
Transaction ID: ${paymentDetails.transactionId}
    `.trim();

    await this.addContactNote(contactId, locationId, note);
    await this.updateContactPaymentStatus(contactId, locationId, {
      amount: paymentDetails.amount,
      status: paymentDetails.status,
      subscriptionStatus: paymentDetails.subscriptionInfo || 'none'
    });
  }

  /**
   * Log failed payment
   */
  async logFailedPayment(contactId, locationId, paymentDetails) {
    const note = `
❌ Payment Failed
Amount: $${(paymentDetails.amount / 100).toFixed(2)}
Student: ${paymentDetails.studentName}
Reason: ${paymentDetails.failureReason || 'Unknown'}
    `.trim();

    await this.addContactNote(contactId, locationId, note);
  }
}

module.exports = new GHLService();

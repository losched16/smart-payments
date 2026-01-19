import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import jwt from 'jsonwebtoken';
import { checkoutTokenQueries, schoolQueries, paymentItemQueries } from '../models/database.js';

const router = express.Router();

// Generate secure checkout link
router.post('/generate', async (req, res) => {
  try {
    const {
      ghl_location_id,
      ghl_contact_id,
      student_name,
      item_type,
      item_name,
      amount,
      expires_in_hours = 72
    } = req.body;
    
    // Validation
    if (!ghl_location_id || !ghl_contact_id || !student_name || !amount) {
      return res.status(400).json({
        error: 'Missing required fields: ghl_location_id, ghl_contact_id, student_name, amount'
      });
    }
    
    if (amount < 50) {
      return res.status(400).json({
        error: 'Amount must be at least $0.50 (50 cents)'
      });
    }
    
    // Find school
    const school = schoolQueries.findByLocationId.get(ghl_location_id);
    if (!school) {
      return res.status(404).json({
        error: 'School not found. Please complete onboarding first.'
      });
    }
    
    if (!school.onboarding_complete) {
      return res.status(400).json({
        error: 'School onboarding not complete. Please complete Stripe Connect setup first.'
      });
    }
    
    // Create or find payment item
    let paymentItemId;
    const existingItems = paymentItemQueries.findBySchool.all(school.id);
    const matchingItem = existingItems.find(
      item => item.item_name === item_name && item.base_amount === amount
    );
    
    if (matchingItem) {
      paymentItemId = matchingItem.id;
    } else {
      paymentItemId = uuidv4();
      paymentItemQueries.create.run(
        paymentItemId,
        school.id,
        item_type || 'other',
        item_name || 'Payment',
        amount
      );
    }
    
    // Create checkout token
    const tokenId = uuidv4();
    const expiresAt = new Date(Date.now() + expires_in_hours * 60 * 60 * 1000).toISOString();
    
    checkoutTokenQueries.create.run(
      tokenId,
      school.id,
      ghl_contact_id,
      student_name,
      paymentItemId,
      amount,
      expiresAt
    );
    
    // Generate JWT for additional security
    const token = jwt.sign(
      {
        token_id: tokenId,
        school_id: school.id,
        contact_id: ghl_contact_id
      },
      process.env.JWT_SECRET,
      { expiresIn: `${expires_in_hours}h` }
    );
    
    const checkoutUrl = `${process.env.BASE_URL}/checkout/${token}`;
    
    res.json({
      success: true,
      checkout_url: checkoutUrl,
      token_id: tokenId,
      expires_at: expiresAt,
      school_name: school.school_name,
      student_name,
      amount: amount / 100
    });
    
  } catch (error) {
    console.error('Checkout link generation error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Verify and get checkout token details
router.get('/verify/:token', async (req, res) => {
  try {
    const { token } = req.params;
    
    // Verify JWT
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get token details
    const checkoutToken = checkoutTokenQueries.findById.get(decoded.token_id);
    
    if (!checkoutToken) {
      return res.status(404).json({
        error: 'Checkout link not found or expired'
      });
    }
    
    if (checkoutToken.used) {
      return res.status(400).json({
        error: 'This checkout link has already been used'
      });
    }
    
    // Get related data
    const school = schoolQueries.findById.get(checkoutToken.school_id);
    const paymentItem = paymentItemQueries.findById.get(checkoutToken.payment_item_id);
    
    res.json({
      success: true,
      school_name: school.school_name,
      school_id: school.id,
      contact_id: checkoutToken.ghl_contact_id,
      student_name: checkoutToken.student_name,
      item_name: paymentItem.item_name,
      item_type: paymentItem.item_type,
      amount: checkoutToken.amount,
      is_tuition: paymentItem.item_type === 'tuition',
      stripe_account_id: school.stripe_account_id
    });
    
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(400).json({ error: 'Checkout link has expired' });
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(400).json({ error: 'Invalid checkout link' });
    }
    console.error('Token verification error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

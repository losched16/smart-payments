import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import stripe, { createAccountLink } from '../services/stripe.js';
import { schoolQueries } from '../models/database.js';

const router = express.Router();

// Start school onboarding
router.post('/start', async (req, res) => {
  try {
    const { ghl_location_id, school_name, email } = req.body;
    
    if (!ghl_location_id || !school_name || !email) {
      return res.status(400).json({ 
        error: 'Missing required fields: ghl_location_id, school_name, email' 
      });
    }
    
    // Check if school already exists
    let school = schoolQueries.findByLocationId.get(ghl_location_id);
    
    if (!school) {
      // Create Stripe Connect account
      const account = await stripe.accounts.create({
        type: 'express',
        country: 'US',
        email,
        capabilities: {
          card_payments: { requested: true },
          us_bank_account_ach_payments: { requested: true },
          transfers: { requested: true },
        },
        business_type: 'company',
        company: {
          name: school_name
        }
      });
      
      // Save school to database
      const schoolId = uuidv4();
      schoolQueries.create.run(
        schoolId,
        ghl_location_id,
        school_name,
        account.id,
        0
      );
      
      school = schoolQueries.findById.get(schoolId);
    }
    
    // Generate account link
    const accountLinkUrl = await createAccountLink(school.stripe_account_id, school.id);
    
    res.json({
      success: true,
      school_id: school.id,
      onboarding_url: accountLinkUrl
    });
    
  } catch (error) {
    console.error('Onboarding start error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Handle onboarding refresh
router.get('/refresh', async (req, res) => {
  try {
    const { school_id } = req.query;
    
    if (!school_id) {
      return res.status(400).send('Missing school_id');
    }
    
    const school = schoolQueries.findById.get(school_id);
    
    if (!school) {
      return res.status(404).send('School not found');
    }
    
    const accountLinkUrl = await createAccountLink(school.stripe_account_id, school.id);
    res.redirect(accountLinkUrl);
    
  } catch (error) {
    console.error('Onboarding refresh error:', error);
    res.status(500).send('Error refreshing onboarding');
  }
});

// Handle onboarding completion
router.get('/complete', async (req, res) => {
  try {
    const { school_id } = req.query;
    
    if (!school_id) {
      return res.status(400).send('Missing school_id');
    }
    
    const school = schoolQueries.findById.get(school_id);
    
    if (!school) {
      return res.status(404).send('School not found');
    }
    
    // Verify account setup
    const account = await stripe.accounts.retrieve(school.stripe_account_id);
    
    if (account.charges_enabled && account.payouts_enabled) {
      schoolQueries.updateStripeAccount.run(
        school.stripe_account_id,
        1,
        school.id
      );
      
      res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Onboarding Complete</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              min-height: 100vh;
              display: flex;
              align-items: center;
              justify-content: center;
              margin: 0;
              padding: 20px;
            }
            .container {
              background: white;
              border-radius: 20px;
              padding: 40px;
              max-width: 500px;
              text-align: center;
              box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            }
            .checkmark {
              font-size: 64px;
              color: #10b981;
              margin-bottom: 20px;
            }
            h1 {
              color: #1f2937;
              margin-bottom: 16px;
            }
            p {
              color: #6b7280;
              line-height: 1.6;
              margin-bottom: 24px;
            }
            .button {
              background: #667eea;
              color: white;
              padding: 12px 32px;
              border-radius: 8px;
              text-decoration: none;
              display: inline-block;
              font-weight: 600;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="checkmark">✓</div>
            <h1>Setup Complete!</h1>
            <p>Your school's payment account has been successfully connected. You can now start accepting payments from parents.</p>
            <p><strong>${school.school_name}</strong></p>
          </div>
        </body>
        </html>
      `);
    } else {
      res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Setup In Progress</title>
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
              background: linear-gradient(135deg, #f59e0b 0%, #ef4444 100%);
              min-height: 100vh;
              display: flex;
              align-items: center;
              justify-content: center;
              margin: 0;
              padding: 20px;
            }
            .container {
              background: white;
              border-radius: 20px;
              padding: 40px;
              max-width: 500px;
              text-align: center;
              box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            }
            .icon {
              font-size: 64px;
              margin-bottom: 20px;
            }
            h1 {
              color: #1f2937;
              margin-bottom: 16px;
            }
            p {
              color: #6b7280;
              line-height: 1.6;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="icon">⏳</div>
            <h1>Setup In Progress</h1>
            <p>Your account setup is still being processed. Please check back in a few minutes or contact support if this persists.</p>
          </div>
        </body>
        </html>
      `);
    }
    
  } catch (error) {
    console.error('Onboarding complete error:', error);
    res.status(500).send('Error completing onboarding');
  }
});

// Check onboarding status
router.get('/status/:school_id', async (req, res) => {
  try {
    const { school_id } = req.params;
    const school = schoolQueries.findById.get(school_id);
    
    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }
    
    const account = await stripe.accounts.retrieve(school.stripe_account_id);
    
    res.json({
      school_id: school.id,
      school_name: school.school_name,
      onboarding_complete: school.onboarding_complete === 1,
      charges_enabled: account.charges_enabled,
      payouts_enabled: account.payouts_enabled,
      details_submitted: account.details_submitted
    });
    
  } catch (error) {
    console.error('Status check error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;

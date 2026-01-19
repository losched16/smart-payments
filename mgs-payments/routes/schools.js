const express = require('express');
const router = express.Router();
const db = require('../utils/db');
const stripeService = require('../services/stripe.service');

/**
 * Create a new school and initiate Stripe Connect onboarding
 * POST /api/schools/onboard
 */
router.post('/onboard', async (req, res) => {
  try {
    const { ghlLocationId, schoolName, email } = req.body;

    if (!ghlLocationId || !schoolName || !email) {
      return res.status(400).json({
        error: 'Missing required fields: ghlLocationId, schoolName, email'
      });
    }

    // Check if school already exists
    const existingSchool = db.prepare('SELECT * FROM schools WHERE ghl_location_id = ?').get(ghlLocationId);

    let schoolId, stripeAccountId;

    if (existingSchool) {
      schoolId = existingSchool.id;
      stripeAccountId = existingSchool.stripe_account_id;

      // If school exists but hasn't completed onboarding, create new account
      if (!existingSchool.onboarding_complete || !stripeAccountId) {
        const account = await stripeService.createConnectedAccount(
          email,
          schoolName,
          { ghlLocationId, schoolName }
        );

        stripeAccountId = account.id;

        db.prepare(`
          UPDATE schools 
          SET stripe_account_id = ?, updated_at = CURRENT_TIMESTAMP 
          WHERE id = ?
        `).run(stripeAccountId, schoolId);
      }
    } else {
      // Create Stripe Connect account
      const account = await stripeService.createConnectedAccount(
        email,
        schoolName,
        { ghlLocationId, schoolName }
      );

      stripeAccountId = account.id;

      // Insert school record
      const result = db.prepare(`
        INSERT INTO schools (ghl_location_id, school_name, stripe_account_id)
        VALUES (?, ?, ?)
      `).run(ghlLocationId, schoolName, stripeAccountId);

      schoolId = result.lastInsertRowid;
    }

    // Create account link for onboarding
    const accountLink = await stripeService.createAccountLink(
      stripeAccountId,
      `${process.env.APP_URL}/api/schools/onboard/refresh?schoolId=${schoolId}`,
      `${process.env.APP_URL}/api/schools/onboard/complete?schoolId=${schoolId}`
    );

    res.json({
      schoolId,
      stripeAccountId,
      onboardingUrl: accountLink.url
    });
  } catch (err) {
    console.error('Error in school onboarding:', err);
    res.status(500).json({ error: 'Failed to initiate onboarding', details: err.message });
  }
});

/**
 * Refresh onboarding link if it expires
 * GET /api/schools/onboard/refresh
 */
router.get('/onboard/refresh', async (req, res) => {
  try {
    const { schoolId } = req.query;

    const school = db.prepare('SELECT * FROM schools WHERE id = ?').get(schoolId);

    if (!school || !school.stripe_account_id) {
      return res.status(404).json({ error: 'School not found' });
    }

    const accountLink = await stripeService.createAccountLink(
      school.stripe_account_id,
      `${process.env.APP_URL}/api/schools/onboard/refresh?schoolId=${schoolId}`,
      `${process.env.APP_URL}/api/schools/onboard/complete?schoolId=${schoolId}`
    );

    res.redirect(accountLink.url);
  } catch (err) {
    console.error('Error refreshing onboarding:', err);
    res.status(500).json({ error: 'Failed to refresh onboarding' });
  }
});

/**
 * Complete onboarding callback
 * GET /api/schools/onboard/complete
 */
router.get('/onboard/complete', async (req, res) => {
  try {
    const { schoolId } = req.query;

    const school = db.prepare('SELECT * FROM schools WHERE id = ?').get(schoolId);

    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }

    // Verify account is fully onboarded
    const account = await stripeService.getAccount(school.stripe_account_id);

    if (account.charges_enabled && account.payouts_enabled) {
      db.prepare(`
        UPDATE schools 
        SET onboarding_complete = 1, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `).run(schoolId);

      res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Onboarding Complete</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              min-height: 100vh;
              margin: 0;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            }
            .container {
              background: white;
              padding: 3rem;
              border-radius: 16px;
              box-shadow: 0 20px 60px rgba(0,0,0,0.3);
              text-align: center;
              max-width: 500px;
            }
            h1 {
              color: #667eea;
              margin-bottom: 1rem;
            }
            .checkmark {
              font-size: 4rem;
              color: #10b981;
              margin-bottom: 1rem;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="checkmark">✓</div>
            <h1>Onboarding Complete!</h1>
            <p>Your school account has been successfully connected to receive payments.</p>
            <p>You can now close this window and start generating payment links for parents.</p>
          </div>
        </body>
        </html>
      `);
    } else {
      res.send(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Onboarding Incomplete</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body {
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              min-height: 100vh;
              margin: 0;
              background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
            }
            .container {
              background: white;
              padding: 3rem;
              border-radius: 16px;
              box-shadow: 0 20px 60px rgba(0,0,0,0.3);
              text-align: center;
              max-width: 500px;
            }
            h1 {
              color: #f5576c;
              margin-bottom: 1rem;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Onboarding Incomplete</h1>
            <p>Please complete all required information in Stripe to enable payments.</p>
          </div>
        </body>
        </html>
      `);
    }
  } catch (err) {
    console.error('Error completing onboarding:', err);
    res.status(500).send('Error completing onboarding');
  }
});

/**
 * Get school details
 * GET /api/schools/:ghlLocationId
 */
router.get('/:ghlLocationId', async (req, res) => {
  try {
    const { ghlLocationId } = req.params;

    const school = db.prepare('SELECT * FROM schools WHERE ghl_location_id = ?').get(ghlLocationId);

    if (!school) {
      return res.status(404).json({ error: 'School not found' });
    }

    // Get account details from Stripe
    let accountStatus = null;
    if (school.stripe_account_id) {
      const account = await stripeService.getAccount(school.stripe_account_id);
      accountStatus = {
        chargesEnabled: account.charges_enabled,
        payoutsEnabled: account.payouts_enabled,
        detailsSubmitted: account.details_submitted
      };
    }

    res.json({
      id: school.id,
      ghlLocationId: school.ghl_location_id,
      schoolName: school.school_name,
      stripeAccountId: school.stripe_account_id,
      onboardingComplete: school.onboarding_complete === 1,
      accountStatus
    });
  } catch (err) {
    console.error('Error fetching school:', err);
    res.status(500).json({ error: 'Failed to fetch school details' });
  }
});

/**
 * List all schools
 * GET /api/schools
 */
router.get('/', async (req, res) => {
  try {
    const schools = db.prepare('SELECT * FROM schools ORDER BY created_at DESC').all();

    res.json({
      schools: schools.map(s => ({
        id: s.id,
        ghlLocationId: s.ghl_location_id,
        schoolName: s.school_name,
        onboardingComplete: s.onboarding_complete === 1,
        createdAt: s.created_at
      }))
    });
  } catch (err) {
    console.error('Error listing schools:', err);
    res.status(500).json({ error: 'Failed to list schools' });
  }
});

module.exports = router;

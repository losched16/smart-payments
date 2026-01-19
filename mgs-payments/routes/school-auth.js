import express from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../src/db.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// POST /api/school/auth/login - Login with token from GHL
router.post('/login', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ error: 'Token required' });
    }

    // Verify the GHL SSO token
    let decoded;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    const { locationId } = decoded;

    // Find the school
    const schoolResult = await pool.query(
      'SELECT * FROM schools WHERE ghl_location_id = $1',
      [locationId]
    );

    if (schoolResult.rows.length === 0) {
      return res.status(404).json({ error: 'School not found' });
    }

    const school = schoolResult.rows[0];

    // Create session token
    const sessionToken = jwt.sign(
      { schoolId: school.id, locationId: school.ghl_location_id },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token: sessionToken,
      school: {
        id: school.id,
        name: school.name,
        email: school.email,
        phone: school.phone,
        logoUrl: school.logo_url,
        primaryColor: school.primary_color,
        stripeOnboardingComplete: school.stripe_onboarding_complete,
      },
    });
  } catch (error) {
    console.error('School auth error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
});

// Middleware to verify school session
export const verifySchoolSession = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    // Get school from database
    const schoolResult = await pool.query(
      'SELECT * FROM schools WHERE id = $1',
      [decoded.schoolId]
    );

    if (schoolResult.rows.length === 0) {
      return res.status(401).json({ error: 'School not found' });
    }

    req.school = schoolResult.rows[0];
    next();
  } catch (error) {
    console.error('Session verification error:', error);
    res.status(401).json({ error: 'Invalid session' });
  }
};

export default router;

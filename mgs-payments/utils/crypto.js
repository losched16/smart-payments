const crypto = require('crypto');

/**
 * Generate a secure random token for checkout links
 */
function generateSecureToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Generate a JWT-style token for parent portal access
 */
function generatePortalToken(contactId, schoolId) {
  const payload = {
    contactId,
    schoolId,
    exp: Date.now() + (30 * 24 * 60 * 60 * 1000) // 30 days
  };
  
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', process.env.JWT_SECRET || 'default-secret-change-me')
    .update(encoded)
    .digest('base64url');
    
  return `${encoded}.${signature}`;
}

/**
 * Verify a portal token
 */
function verifyPortalToken(token) {
  try {
    const [encoded, signature] = token.split('.');
    
    const expectedSignature = crypto
      .createHmac('sha256', process.env.JWT_SECRET || 'default-secret-change-me')
      .update(encoded)
      .digest('base64url');
    
    if (signature !== expectedSignature) {
      return null;
    }
    
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString());
    
    if (payload.exp < Date.now()) {
      return null;
    }
    
    return payload;
  } catch (err) {
    return null;
  }
}

/**
 * Generate idempotency key for Stripe operations
 */
function generateIdempotencyKey(prefix = '') {
  return `${prefix}_${crypto.randomBytes(16).toString('hex')}`;
}

module.exports = {
  generateSecureToken,
  generatePortalToken,
  verifyPortalToken,
  generateIdempotencyKey
};

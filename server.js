import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Import routes
import onboardingRoutes from './src/routes/onboarding.js';
import checkoutLinkRoutes from './src/routes/checkout-link.js';
import paymentRoutes from './src/routes/payment.js';
import webhookRoutes from './src/routes/webhook.js';
import portalRoutes from './src/routes/portal.js';
import adminRoutes from './src/routes/admin.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// CORS configuration
app.use(cors({
  origin: true,
  credentials: true
}));

// Body parsing (webhook needs raw body)
app.use('/webhook', webhookRoutes);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/onboarding', onboardingRoutes);
app.use('/api/checkout-link', checkoutLinkRoutes);
app.use('/api/payment', paymentRoutes);
app.use('/api/portal', portalRoutes);
app.use('/api/admin', adminRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    service: 'Smart Payments System',
    timestamp: new Date().toISOString()
  });
});

// Serve checkout page
app.get('/checkout/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'checkout.html'));
});

// Serve parent portal
app.get('/portal', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'portal.html'));
});

// Serve admin dashboard
app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

// Serve link generator
app.get('/generate', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'generate.html'));
});

// Root redirect
app.get('/', (req, res) => {
  res.redirect('/admin');
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`
╔════════════════════════════════════════════════════════════════╗
║                  Smart Payments System                         ║
║                Stripe Connect + GoHighLevel                    ║
╚════════════════════════════════════════════════════════════════╝

🚀 Server running on http://localhost:${PORT}

📱 Mobile Access:
   Find your IP address and access via http://YOUR_IP:${PORT}
   
🔗 Key URLs:
   - Admin Dashboard: http://localhost:${PORT}/admin
   - Generate Links:  http://localhost:${PORT}/generate
   - Health Check:    http://localhost:${PORT}/health

💡 Make sure to:
   1. Copy .env.example to .env and fill in your keys
   2. Run 'npm run init-db' to initialize the database
   3. Configure your Stripe webhook endpoint

⚡ Ready to accept payments!
  `);
});

export default app;

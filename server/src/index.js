const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const fs = require('node:fs');

const { env } = require('./config/env');
const corsConfig = require('./config/cors');
const errorHandler = require('./middleware/errorHandler');
const apiRoutes = require('./routes/index');

// Initialize Express app
const app = express();

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      scriptSrc: ["'self'", "'wasm-unsafe-eval'"],
      imgSrc: ["'self'", "data:", "blob:"],
      upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
    },
  },
}));

// CORS
app.use(cors(corsConfig));

// Request logging
if (env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Static file serving for uploaded images
app.use('/uploads', express.static(path.resolve(__dirname, '..', env.UPLOAD_DIR)));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ success: true, data: { status: 'healthy', timestamp: new Date().toISOString() } });
});

// API routes
app.use('/api/v1', apiRoutes);

// Serve the built SPA from the API origin when present.
const frontend = path.resolve(__dirname, '..', '..', 'build');
const index = path.join(frontend, 'index.html');
if (fs.existsSync(index)) {
  app.use(express.static(frontend, { index: false }));
  app.get(/^\/(?!api(?:\/|$)|uploads(?:\/|$))[^.]*$/, (req, res) => {
    res.set('Cache-Control', 'no-cache').sendFile(index);
  });
}

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// Global error handler (must be last)
app.use(errorHandler);

// Start server
const PORT = env.PORT;
if (require.main === module) app.listen(PORT, () => {
  console.log(`[server] ChefOne API running on http://localhost:${PORT}`);
  console.log(`[server] Environment: ${env.NODE_ENV}`);
});

module.exports = app; // for testing
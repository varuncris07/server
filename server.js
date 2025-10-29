const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cors = require('cors');
require('./config');

const { attachRoutes } = require('./routesConfig');
const { logger } = require('./logger');

const app = express();

app.use(
  express.json({
    type: '*/*',
    limit: '5mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Serve static public pages (success.html, failed.html, closed.html)
const publicDir = path.join(__dirname, 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
}

// Serve React build from client/dist if present
const distPath = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));

  // SPA fallback for non-API routes
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/webhook')) {
      return next();
    }
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.get('/health', (_req, res) => res.status(200).json({ ok: true }));

const seen = new Set();

function verifyHmac(req) {
  if (String(global.CONFIG.VERIFY_SIGNATURE).toLowerCase() !== 'true' && global.CONFIG.VERIFY_SIGNATURE !== true) return true;
  const header = global.CONFIG.HMAC_HEADER || 'X-MH-Signature';
  const sig = (req.get(header) || '').toLowerCase();
  if (!sig) return false;
  const key =
    global.CONFIG.HMAC_SECRET_FALLBACK || global.CONFIG.MH_ORG_SECRET || global.CONFIG.MH_ACCOUNT_KEY;
  const calc = crypto
    .createHmac(global.CONFIG.HMAC_ALGO || 'sha256', key)
    .update(req.rawBody || Buffer.from(''))
    .digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(calc));
  } catch {
    return false;
  }
}

app.post('/webhook', (req, res) => {
  try {
    if (!verifyHmac(req)) return res.status(401).send('bad-signature');

    const evt = req.body || {};
    const id = evt.transaction_uuid || evt.trx_uuid || evt.intent_id || `evt_${Date.now()}`;
    if (!seen.has(id)) {
      seen.add(id);
      const dir = path.join(process.cwd(), 'webhooks');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(evt, null, 2));
      logger?.info?.(`Webhook saved: ${id} (${evt.type || evt.event_type || 'unknown'})`);
    }
  } catch (e) {
    console.error('webhook error', e);
  }
  return res.status(200).send('ok');
});

attachRoutes(app);

const port = global.CONFIG.PORT || 8080;
app.listen(port, () => console.log(`Server listening on :${port}`));




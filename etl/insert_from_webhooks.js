const fs = require('fs');
const path = require('path');

const WEBHOOK_DIR = path.join(process.cwd(), 'webhooks');
const OUT_DIR = path.join(process.cwd(), 'out');
const LEDGER_PATH = path.join(OUT_DIR, 'ledger.csv');

const headers = [
  'merchant_reference',
  'intent_id',
  'trx_uuid',
  'transaction_reference',
  'trx_rrn',
  'auth_code',
  'card_brand',
  'card_bin',
  'card_last4',
  'amount_value',
  'amount_currency',
  'provider_status',
  'event_type',
  'created_at',
];

function ensureOutDir() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

function listWebhookFiles() {
  if (!fs.existsSync(WEBHOOK_DIR)) {
    console.log('webhooks directory not found. Nothing to process.');
    return [];
  }
  return fs
    .readdirSync(WEBHOOK_DIR)
    .filter((file) => file.endsWith('.json'))
    .map((file) => path.join(WEBHOOK_DIR, file));
}

function parseWebhook(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    console.error(`Failed to parse webhook ${file}: ${error.message}`);
    return null;
  }
}

function pick(obj, pathArray, fallback = '') {
  return pathArray.reduce((acc, key) => {
    if (acc && Object.prototype.hasOwnProperty.call(acc, key)) {
      return acc[key];
    }
    return undefined;
  }, obj) ?? fallback;
}

function normalize(record) {
  const amount = pick(record, ['amount']) || pick(record, ['amount', 'value']);
  const currency = pick(record, ['amount', 'currency']) || pick(record, ['currency']);
  const paymentInfo = record.payment_method_details || record.payment || record.card || {};
  const metadata = record.metadata || {};

  return [
    record.merchant_reference || metadata.merchant_reference || '',
    record.intent_id || record.intent_uuid || '',
    record.transaction_uuid || record.trx_uuid || '',
    record.provider_transaction_reference_id || record.transaction_reference || '',
    record.trx_rrn || '',
    record.auth_code || pick(paymentInfo, ['authorization_code'], ''),
    (paymentInfo.brand || paymentInfo.card_brand || '').toUpperCase(),
    paymentInfo.bin || paymentInfo.card_bin || '',
    paymentInfo.last4 || paymentInfo.card_last4 || '',
    typeof amount === 'object' ? pick(record, ['amount', 'value'], '') : amount || '',
    currency || '',
    record.status || record.transaction_status || record.intent_status || '',
    record.type || record.event_type || '',
    record.created_at || record.timestamp || new Date().toISOString(),
  ];
}

function toCsvRow(values) {
  return values
    .map((value) => {
      const safe = value == null ? '' : String(value);
      return safe.includes(',') ? `"${safe.replace(/"/g, '""')}"` : safe;
    })
    .join(',');
}

function buildLedger() {
  const files = listWebhookFiles();
  if (!files.length) {
    console.log('No webhook files to process.');
    return;
  }

  ensureOutDir();

  const rows = [toCsvRow(headers)];
  const seen = new Set();

  files.forEach((file) => {
    const data = parseWebhook(file);
    if (!data) return;
    const row = normalize(data);
    const trxKey = row[2];
    if (trxKey) {
      if (seen.has(trxKey)) return;
      seen.add(trxKey);
    }
    rows.push(toCsvRow(row));
  });

  fs.writeFileSync(LEDGER_PATH, rows.join('\n'));
  console.log(`Ledger written to ${LEDGER_PATH}`);
}

buildLedger();




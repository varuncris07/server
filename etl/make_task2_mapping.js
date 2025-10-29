const fs = require('fs');
const path = require('path');

const WEBHOOK_DIR = path.join(process.cwd(), 'webhooks');
const OUT_DIR = path.join(process.cwd(), 'out');
const MAPPING_PATH = path.join(OUT_DIR, 'webhook_mapping.csv');

const headers = [
  'merchant_reference',
  'intent_id',
  'trx_uuid',
  'amount',
  'card_brand',
  'scenario_tag',
  'final_webhook_type',
  'provider_error_code',
  'timestamp',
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

function field(obj, keys, fallback = '') {
  return keys.reduce((acc, key) => {
    if (acc && Object.prototype.hasOwnProperty.call(acc, key)) {
      return acc[key];
    }
    return undefined;
  }, obj) ?? fallback;
}

function detectScenario(data) {
  const tag =
    field(data, ['metadata', 'scenario_tag']) ||
    field(data, ['metadata', 'tag']) ||
    field(data, ['metadata', 'scenario']) ||
    data.scenario_tag;
  if (tag) return tag;

  const amount = field(data, ['amount', 'value']) || data.amount;
  if (Number(amount) === 5001) return 'amount_cap';
  return '';
}

function normalize(record) {
  const amountValue =
    typeof record.amount === 'object' ? record.amount.value : record.amount ?? '';
  const cardDetails =
    record.payment_method_details || record.payment || record.card || record.card_details || {};

  return [
    record.merchant_reference || field(record, ['metadata', 'merchant_reference'], ''),
    record.intent_id || record.intent_uuid || '',
    record.transaction_uuid || record.trx_uuid || '',
    amountValue || '',
    (cardDetails.brand || cardDetails.card_brand || '').toUpperCase(),
    detectScenario(record),
    record.type || record.event_type || '',
    record.provider_error_code || '',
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

function buildMapping() {
  const files = listWebhookFiles();
  if (!files.length) {
    console.log('No webhook files to process.');
    return;
  }

  ensureOutDir();

  const rows = [toCsvRow(headers)];
  files.forEach((file) => {
    const data = parseWebhook(file);
    if (!data) return;
    rows.push(toCsvRow(normalize(data)));
  });

  fs.writeFileSync(MAPPING_PATH, rows.join('\n'));
  console.log(`Mapping written to ${MAPPING_PATH}`);
}

buildMapping();




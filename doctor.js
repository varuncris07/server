require('./config');
const fs = require('fs');
const path = require('path');

function ok(message) {
  console.log('✅', message);
}

function bad(message) {
  console.error('❌', message);
}

const requiredEnv = [
  'MH_API_BASE',
  'MH_CREATE_INTENT_PATH',
  'MH_REFUND_PATH',
  'MH_FLOW_ID',
  'MH_PARTNER_CODE',
  'MH_CURRENCY',
  'MH_LIVE',
  'MH_WEBHOOK_URL',
  'MH_SUCCESS_URL',
  'MH_FAILED_URL',
  'MH_CLOSED_URL',
];

let fail = false;

requiredEnv.forEach((key) => {
  if (global.CONFIG[key] === undefined || global.CONFIG[key] === null || global.CONFIG[key] === '') {
    bad(`config missing ${key}`);
    fail = true;
  }
});

if (global.CONFIG.MH_PARTNER_CODE !== 'LA08') {
  bad('MH_PARTNER_CODE must be LA08');
  fail = true;
} else {
  ok('Partner LA08 ✔');
}

if (global.CONFIG.MH_CURRENCY !== 'SAR') {
  bad('MH_CURRENCY must be SAR');
  fail = true;
} else {
  ok('Currency SAR ✔');
}

if (String(global.CONFIG.MH_LIVE).toLowerCase() !== 'true' && global.CONFIG.MH_LIVE !== true) {
  bad('MH_LIVE must be true');
  fail = true;
} else {
  ok('live=true ✔');
}

['MH_WEBHOOK_URL', 'MH_SUCCESS_URL', 'MH_FAILED_URL', 'MH_CLOSED_URL'].forEach((key) => {
  if (!/^https:\/\//.test(global.CONFIG[key] || '')) {
    bad(`${key} must be https public URL`);
    fail = true;
  }
});

if (!fail) ok('Config looks good ✔');

console.log('\nSummary:', fail ? '❌ FIX config issues.' : '✅ Ready.');
process.exit(fail ? 1 : 0);




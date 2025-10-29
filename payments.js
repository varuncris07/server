require('./config');
const fetch = require('node-fetch');

const port = global.CONFIG.PORT || 8080;
const API = `http://localhost:${port}/api/payments/intent`;

function scenarioTag(scenario) {
  if (['visa', 'mada', 'mc'].includes(scenario)) return `${scenario}_success`;
  if (scenario === 'risk') return 'risk_blocked';
  if (scenario === 'cap') return 'amount_cap';
  return scenario;
}

async function run() {
  const scenario = process.argv[2];
  if (!scenario) {
    console.log('Usage: node payments.js <visa|mada|mc|risk|cap|refund|closed>');
    process.exit(1);
  }

  if (['visa', 'mada', 'mc'].includes(scenario)) {
    const response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 1, tag: scenarioTag(scenario) }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(body));
    console.log(`[${scenario}] Open with HK IP:`, body.pay_url);
    return;
  }

  if (scenario === 'risk') {
    const response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 1, tag: scenarioTag(scenario) }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(body));
    console.log('Open with USA IP to trigger risk block:', body.pay_url);
    return;
  }

  if (scenario === 'cap') {
    const response = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 5001, tag: scenarioTag(scenario) }),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(body));
    console.log('Open with HK IP to trigger amount guard → intent.closed:', body.pay_url);
    return;
  }

  if (scenario === 'refund') {
    const url = `http://localhost:${port}/api/payments/refund`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    const body = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(body));
    console.log('Refund response:', body);
    console.log(
      'curl -X POST http://localhost:' +
        port +
        '/api/payments/refund -H "Content-Type: application/json" -d '\''{"transaction_uuid":"<from_webhook>"}'\''
    );
    return;
  }

  if (scenario === 'closed') {
    console.log('Re-use same intent; fail 3 sub-attempts → final CLOSED. Capture CLOSED page screenshot.');
    return;
  }

  console.log('Unknown scenario:', scenario);
  process.exit(1);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});




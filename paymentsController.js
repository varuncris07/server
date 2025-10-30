require('./config');
const { createIntent, refundTransaction } = require('./moneyhashService');

function normalizeAmount(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error('Invalid amount');
  return Math.round(n * 100) / 100;
}

function addressCycle(n = 0) {
  const apt = 101 + (n % 50);
  return {
    first_name: 'Test',
    last_name: `QA${apt}`,
    line1: `33 Olaya St., Apt ${apt}`,
    city: 'Riyadh',
    postal_code: '12211',
    country: 'SA',
    phone: '+966500000000',
    email: `qa${apt}@example.org`,
  };
}

function buildMref(tag) {
  const ts = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  return `LA08_${tag || 'run'}_${ts}`;
}

async function createIntentController(req, res, next) {
  try {
    const { amount, tag, currency } = req.body || {};
    const payload = {
      flow_id: global.CONFIG.MH_FLOW_ID,
      partner_code: global.CONFIG.MH_PARTNER_CODE,
      merchant_reference: buildMref(tag),
      amount: normalizeAmount(amount || 1),
      amount_currency: currency || global.CONFIG.MH_CURRENCY,
      webhook_url: global.CONFIG.MH_WEBHOOK_URL,
      redirect_urls: {
        success_url: global.CONFIG.MH_SUCCESS_URL,
        failed_url: global.CONFIG.MH_FAILED_URL,
        closed_url: global.CONFIG.MH_CLOSED_URL,
      },
      billing_data: addressCycle(Math.floor(Math.random() * 50)),
      live: String(global.CONFIG.MH_LIVE).toLowerCase() === 'true' || global.CONFIG.MH_LIVE === true,
      metadata: { scenario_tag: tag || 'run', source: 'LA08-assessment' },
    };
    
    const opts = {};
    // Allow overriding the client IP for testing to bypass geo/risk guards
    // Priority: body.forwarded_for > header x-test-forwarded-for > CONFIG.MH_TEST_FORWARDED_FOR > legacy tag rule
    const testForwardedFor = (
      (req.body && req.body.forwarded_for) ||
      req.get?.('x-test-forwarded-for') ||
      global.CONFIG.MH_TEST_FORWARDED_FOR ||
      ''
    )
      .toString()
      .trim();

    if (testForwardedFor) {
      opts.forwardedFor = testForwardedFor;
    } else if (tag === 'risk_blocked') {
      // legacy scenario to simulate risk
      opts.forwardedFor = '23.49.58.1';
    }
    
    const resp = await createIntent(payload, opts);

    const embedUrl = resp?.data?.embed_url;
    const intentId = resp?.data?.intent?.id;

    return res.status(201).json({
      merchant_reference: payload.merchant_reference,
      intent_id: intentId,
      embed_url: embedUrl || (intentId ? `https://embed.moneyhash.io/embed/payment/${intentId}` : undefined),
    });
  } catch (err) {
    return next(err);
  }
}

async function refundController(req, res, next) {
  try {
    const trx = req.body?.transaction_uuid || global.CONFIG.MH_TRX_ID_FOR_REFUND;
    if (!trx || typeof trx !== 'string' || !trx.trim()) {
      throw new Error(
        'Missing transaction_uuid (set MH_TRX_ID_FOR_REFUND in config or pass transaction_uuid in request body)'
      );
    }
    
    const resp = await refundTransaction(trx.trim());
    
    return res.status(200).json({
      success: true,
      transaction_uuid: trx,
      ...resp,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { createIntentController, refundController };




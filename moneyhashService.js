require('./config');
const fetch = require('node-fetch');

/**
 * Builds the MoneyHash API URL by combining base URL and path
 * @param {string} path - API endpoint path
 * @returns {string} Complete API URL
 */
function buildApiUrl(path) {
  try {
    return new URL(path, global.CONFIG.MH_API_BASE).toString();
  } catch (error) {
    throw new Error(`Invalid API URL configuration: ${error.message}`);
  }
}

const CREATE_INTENT_URL = buildApiUrl(global.CONFIG.MH_CREATE_INTENT_PATH);

/**
 * Generates authentication headers according to MoneyHash API documentation
 * Supports both account_key and org_combo authentication modes
 * @returns {Object} Authentication headers object
 * @throws {Error} If required authentication credentials are missing
 */
function getAuthHeaders() {
  const mode = (global.CONFIG.MH_AUTH_MODE || 'account_key').toLowerCase();

  if (mode === 'account_key') {
    if (!global.CONFIG.MH_ACCOUNT_KEY) {
      throw new Error('MH_ACCOUNT_KEY is required when MH_AUTH_MODE is "account_key"');
    }
    return {
      'X-Api-Key': global.CONFIG.MH_ACCOUNT_KEY.trim(),
    };
  }

  if (mode === 'org_combo') {
    const secret = global.CONFIG.MH_ORG_SECRET?.trim();
    const accountId = global.CONFIG.MH_ACCOUNT_ID?.trim();
    
    if (!secret || !accountId) {
      throw new Error(
        'MH_ORG_SECRET and MH_ACCOUNT_ID are required when MH_AUTH_MODE is "org_combo"'
      );
    }
    // Format: secret,account_id,true
    return {
      'X-Api-Key': `${secret},${accountId},true`,
    };
  }

  throw new Error(
    `Invalid MH_AUTH_MODE: "${mode}". Must be either "account_key" or "org_combo"`
  );
}

/**
 * Builds request headers for MoneyHash API calls
 * @param {Object} authHeaders - Authentication headers
 * @param {Object} opts - Additional options (forwardedFor, etc.)
 * @returns {Object} Complete headers object
 */
function buildRequestHeaders(authHeaders, opts = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...authHeaders,
  };

  // Add X-MH-Live header when in live mode
  const isLive = 
    String(global.CONFIG.MH_LIVE).toLowerCase() === 'true' || 
    global.CONFIG.MH_LIVE === true;
  if (isLive) {
    headers['X-MH-Live'] = 'true';
  }

  // Add forwarded IP for risk testing scenarios
  if (opts.forwardedFor) {
    headers['X-Forwarded-For'] = opts.forwardedFor;
  }

  return headers;
}

/**
 * Parses error response from MoneyHash API
 * @param {Response} response - Fetch response object
 * @returns {Promise<string>} Error message
 */
async function parseErrorResponse(response) {
  try {
    const errorData = await response.json();
    if (errorData.message || errorData.error) {
      return errorData.message || errorData.error;
    }
    return JSON.stringify(errorData);
  } catch {
    return await response.text() || `HTTP ${response.status}`;
  }
}

/**
 * Creates a payment intent via MoneyHash API
 * @param {Object} body - Request payload for creating intent
 * @param {Object} opts - Additional options (e.g., forwardedFor for IP testing)
 * @returns {Promise<Object>} API response containing intent details
 * @throws {Error} If the API request fails
 */
async function createIntent(body, opts = {}) {
  if (!body || typeof body !== 'object') {
    throw new Error('Request body is required and must be an object');
  }

  const authHeaders = getAuthHeaders();
  const headers = buildRequestHeaders(authHeaders, opts);

  try {
    const requestBody = JSON.stringify(body);
    // console.log('[MoneyHash API] Creating intent:', JSON.stringify(body, null, 2));

    let response = await fetch(CREATE_INTENT_URL, {
      method: 'POST',
      headers,
      body: requestBody,
    });

    // Try alternative authentication if first attempt fails with 401/403
    if ((response.status === 401 || response.status === 403) && global.CONFIG.MH_AUTH_MODE !== 'org_combo') {
      const altAuthHeaders = global.CONFIG.MH_ORG_SECRET && global.CONFIG.MH_ACCOUNT_ID
        ? { 'X-Api-Key': `${global.CONFIG.MH_ORG_SECRET.trim()},${global.CONFIG.MH_ACCOUNT_ID.trim()},true` }
        : null;
      
      if (altAuthHeaders) {
        console.log('[MoneyHash API] Retrying with alternative authentication');
        const altHeaders = buildRequestHeaders(altAuthHeaders, opts);
        response = await fetch(CREATE_INTENT_URL, {
          method: 'POST',
          headers: altHeaders,
          body: requestBody,
        });
      }
    }

    if (!response.ok) {
      const errorMessage = await parseErrorResponse(response);
      throw new Error(
        `MoneyHash API error (${response.status}): ${errorMessage}`
      );
    }

    const result = await response.json();
    console.log('[MoneyHash API] Intent created successfully:', JSON.stringify(result, null, 2));
    return result;
  } catch (error) {
    if (error.message.includes('MoneyHash API error')) {
      throw error;
    }
    throw new Error(`Failed to create payment intent: ${error.message}`);
  }
}

/**
 * Refunds a transaction via MoneyHash API
 * @param {string} trx_uuid - Transaction UUID to refund
 * @returns {Promise<Object>} API response containing refund details
 * @throws {Error} If the API request fails or transaction UUID is invalid
 */
async function refundTransaction(trx_uuid) {
  if (!trx_uuid || typeof trx_uuid !== 'string' || !trx_uuid.trim()) {
    throw new Error('Transaction UUID is required and must be a non-empty string');
  }

  const url = buildApiUrl(
    global.CONFIG.MH_REFUND_PATH.replace('{trx_uuid}', trx_uuid.trim())
  );

  const authHeaders = getAuthHeaders();
  const headers = buildRequestHeaders(authHeaders);

  try {
    console.log('[MoneyHash API] Processing refund for transaction:', trx_uuid);

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });

    if (!response.ok) {
      const errorMessage = await parseErrorResponse(response);
      throw new Error(
        `MoneyHash API refund error (${response.status}): ${errorMessage}`
      );
    }

    const result = await response.json();
    console.log('[MoneyHash API] Refund processed successfully');
    return result;
  } catch (error) {
    if (error.message.includes('MoneyHash API refund error')) {
      throw error;
    }
    throw new Error(`Failed to process refund: ${error.message}`);
  }
}

module.exports = { createIntent, refundTransaction };




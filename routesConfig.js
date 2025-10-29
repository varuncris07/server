const { Router } = require('express');
const { createIntentController, refundController } = require('./paymentsController');

function attachRoutes(app) {
  const api = Router();

  api.post('/payments/intent', createIntentController);
  api.post('/payments/refund', refundController);

  app.use('/api', api);
}

module.exports = { attachRoutes };




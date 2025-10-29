const { logger } = require('./logger');

function errorHandler(error, _req, res, _next) {
  logger.error(error.message);
  return res.status(400).json({ error: error.message });
}

module.exports = { errorHandler };




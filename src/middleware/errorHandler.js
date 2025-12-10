const { logger } = require('../utils/logger');

const errorHandler = (error, req, res, next) => {
  logger.error('Error occurred:', {
    error: error.message,
    stack: error.stack,
    url: req.url,
    method: req.method,
    body: req.body,
    params: req.params,
    query: req.query
  });

  // Stripe-specific errors
  if (error.type === 'StripeCardError') {
    return res.status(400).json({
      error: 'Payment failed',
      message: error.message
    });
  }

  if (error.type === 'StripeInvalidRequestError') {
    return res.status(400).json({
      error: 'Invalid payment request',
      message: error.message
    });
  }

  // Prisma errors
  if (error.code === 'P2002') {
    return res.status(409).json({
      error: 'Duplicate entry',
      message: 'A record with this information already exists'
    });
  }

  if (error.code === 'P2025') {
    return res.status(404).json({
      error: 'Record not found',
      message: 'The requested record does not exist'
    });
  }

  // JWT errors
  if (error.name === 'JsonWebTokenError') {
    return res.status(401).json({
      error: 'Invalid token',
      message: 'The provided token is invalid'
    });
  }

  if (error.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'Token expired',
      message: 'The provided token has expired'
    });
  }

  // Validation errors
  if (error.name === 'ValidationError') {
    return res.status(400).json({
      error: 'Validation failed',
      message: error.message,
      details: error.details
    });
  }

  // Default error
  const status = error.status || error.statusCode || 500;
  const message = process.env.NODE_ENV === 'production' ? 'Internal server error' : error.message;

  res.status(status).json({
    error: 'Server error',
    message
  });
};

module.exports = { errorHandler };
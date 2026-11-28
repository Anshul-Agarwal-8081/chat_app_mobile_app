const jwt = require('jsonwebtoken');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
  }
  return secret;
}

function createAuthenticate(secretProvider = getJwtSecret) {
  return (request, response, next) => {
    const authorization = request.get('authorization') || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!token) return response.status(401).json({ error: 'Authentication required.' });

    try {
      const payload = jwt.verify(token, secretProvider());
      if (typeof payload === 'string' || !payload.sub) {
        return response.status(401).json({ error: 'Invalid or expired access token.' });
      }
      request.auth = { userId: payload.sub };
      return next();
    } catch (error) {
      if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError' || error.name === 'NotBeforeError') {
        return response.status(401).json({ error: 'Invalid or expired access token.' });
      }
      return next(error);
    }
  };
}

const authenticate = createAuthenticate();

module.exports = { authenticate, createAuthenticate, getJwtSecret };

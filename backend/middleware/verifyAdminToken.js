const { timingSafeEqual } = require('node:crypto');

module.exports = function verifyAdminToken(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return res.status(503).json({ message: 'Admin sign-in is not configured.' });
  const supplied = Buffer.from(req.get('x-admin-password') || '');
  const secret = Buffer.from(expected);
  if (supplied.length !== secret.length || !timingSafeEqual(supplied, secret)) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  next();
};

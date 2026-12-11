const jwt = require('jsonwebtoken');

function requireAdmin(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ message: 'تسجيل دخول المدير مطلوب.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.role !== 'admin') return res.status(403).json({ message: 'غير مصرح.' });
    req.admin = payload;
    next();
  } catch {
    return res.status(401).json({ message: 'رمز الدخول غير صالح أو منتهي.' });
  }
}

module.exports = requireAdmin;

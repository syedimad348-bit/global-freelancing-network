const rateLimitMap = new Map();

function cleanupExpired() {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap.entries()) {
    if (now > entry.resetAt) rateLimitMap.delete(key);
  }
}

setInterval(cleanupExpired, 60000);

function createRateLimiter({ windowMs = 60000, max = 20, message = "Too many requests. Please wait a moment." }) {
  return (req, res, next) => {
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown";
    const now = Date.now();
    const entry = rateLimitMap.get(ip);
    if (!entry) {
      rateLimitMap.set(ip, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (now > entry.resetAt) {
      entry.count = 1;
      entry.resetAt = now + windowMs;
      return next();
    }
    if (entry.count >= max) {
      return res.status(429).json({
        ok: false,
        error: { message, code: "RATE_LIMITED" },
      });
    }
    entry.count++;
    next();
  };
}

module.exports = { createRateLimiter };
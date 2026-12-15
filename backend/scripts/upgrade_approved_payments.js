require('dotenv').config({ path: __dirname + '/../.env' });
const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const User = require('../models/User');

const MONGODB_URI = process.env.MONGO_URL || process.env.MONGO_URI;
if (!MONGODB_URI) { console.error('MONGO_URL/MONGO_URI missing'); process.exit(1); }

(async () => {
  await mongoose.connect(MONGODB_URI, { dbName: 'freelance_network' });
  const approved = await Payment.find({ status: 'approved' }).lean();
  console.log(`Found ${approved.length} approved payment(s)`);
  for (const p of approved) {
    const targets = [];
    const byId = await User.findById(p.userId);
    if (byId) targets.push({ who: `userId ${p.userId} (${byId.email})`, plan: p.plan });
    if (p.userEmail) {
      const byEmail = await User.findOne({ email: String(p.userEmail).toLowerCase().trim(), _id: { $ne: byId ? byId._id : null } });
      if (byEmail) targets.push({ who: `email ${p.userEmail}`, plan: p.plan });
    }
    for (const t of targets) {
      await User.findOneAndUpdate(
        { $or: [{ _id: p.userId }, p.userEmail ? { email: String(p.userEmail).toLowerCase().trim() } : {}] },
        { $set: { plan: p.plan } }
      );
      console.log(`✅ Upgraded ${t.who} → ${p.plan}`);
    }
    if (targets.length === 0) console.log(`⚠️  No user found for payment ${p._id} (email=${p.userEmail})`);
  }
  await mongoose.disconnect();
  console.log('Migration complete.');
})().catch(e => { console.error(e); process.exit(1); });

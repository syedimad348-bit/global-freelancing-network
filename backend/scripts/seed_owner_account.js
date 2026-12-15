require('dotenv').config({ path: __dirname + '/../.env' });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');

const MONGODB_URI = process.env.MONGO_URL || process.env.MONGO_URI;
if (!MONGODB_URI) {
  console.error('MONGO_URL or MONGO_URI not set — cannot seed database.');
  process.exit(1);
}

async function seed() {
  await mongoose.connect(MONGODB_URI);
  const email = 'syedimad348@gmail.com';
  const exists = await User.findOne({ email });
  if (exists) {
    console.log('User already exists in DB:', exists.email);
  } else {
    const hashed = await bcrypt.hash('1234567890@dd3', 12);
    await User.create({
      name: 'Owner',
      email,
      password: hashed,
      plan: 'pro',
    });
    console.log('✅ Owner account seeded: syedimad348@gmail.com / password: 1234567890@dd3');
  }
  await mongoose.disconnect();
}

seed().catch(err => { console.error(err); process.exit(1); });

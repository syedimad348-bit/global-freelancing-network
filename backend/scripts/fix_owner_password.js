require('dotenv').config({path:'backend/.env'});
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
(async()=>{
  await mongoose.connect(process.env.MONGO_URL, {dbName:'freelance_network'});
  const db = mongoose.connection.db;
  const hash = await bcrypt.hash('1234567890@dd3', 12);
  await db.collection('users').updateOne({email:'syedimad348@gmail.com'}, { $set: { password: hash, plan: 'pro', tokenVersion: 0, blocked: false } });
  console.log('Updated owner password and plan');
  const u = await db.collection('users').findOne({email:'syedimad348@gmail.com'});
  const match = await bcrypt.compare('1234567890@dd3', u.password);
  console.log('New password match:', match);
  await mongoose.disconnect();
})()
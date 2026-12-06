const mongoose = require('mongoose');
const env = require('./env');
const logger = require('./logger');

mongoose.set('strictQuery', true);

async function connectDB() {
  try {
    await mongoose.connect(env.mongoUri, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 10000,
    });
    // const collections = await mongoose.connection.db.listCollections().toArray();
    // console.log(collections);

    // await mongoose.connection.collection("categories").dropIndexes();
    // const ind = await mongoose.connection.collection("subscription_plans").indexes();
    // console.log(ind);


    // logger.info(`MongoDB connected: ${mongoose.connection.host}`);
    console.log(
      `\n🌎🛸 Connection Established With DB,\nHOST : ${mongoose.connection.host}\nNAME : ${mongoose.connection.name}\n`
    );
  } catch (err) {
    logger.error(`MongoDB connection failed: ${err.message}`);
    process.exit(1);
  }

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB disconnected');
  });
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };

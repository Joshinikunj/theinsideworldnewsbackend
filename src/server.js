const app = require('./app');
const env = require('./config/env');
const logger = require('./config/logger');
const { connectDB, disconnectDB } = require('./config/database');
const os = require('os');


let server;

function getLocalIp() {
  const interfaces = os.networkInterfaces();

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }

  return 'localhost';
}

async function start() {
  await connectDB();
  // server = app.listen(env.port, () => {
  //   // logger.info(`Server running in ${env.nodeEnv} mode on port ${env.port}`);
  //   console.log(`🚀 Server + Socket.IO listening on ${env.nodeEnv}:${env.port}`);
  // });
  server = app.listen(env.port, () => {
    const ip = getLocalIp();
    console.log(`🚀 Server listening on http://${ip}:${env.port}`);
  });
}

// ---- Graceful shutdown & crash handling ----
function shutdown(signal) {
  logger.info(`${signal} received. Shutting down gracefully...`);
  server?.close(async () => {
    await disconnectDB();
    logger.info('Server closed.');
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled Rejection: ${reason}`);
  server?.close(() => process.exit(1));
});

process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.stack || err.message}`);
  process.exit(1);
});

start();

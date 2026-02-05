#!/usr/bin/env node
/**
 * Print this machine's local network IP for use with physical device.
 * Use in .env: EXPO_PUBLIC_ORIONA_API_URL=http://<this-ip>:3001
 */
const os = require('os');
const nets = os.networkInterfaces();
for (const name of Object.keys(nets)) {
  for (const n of nets[name]) {
    if (n.family === 'IPv4' && !n.internal) {
      console.log(n.address);
      process.exit(0);
    }
  }
}
console.error('No local IPv4 found');
process.exit(1);

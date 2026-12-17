'use strict';
const fs = require('node:fs');
const attempts = [];
function blocked(...args) {
  attempts.push(String(args[0]));
  throw new Error('NETWORK_FORBIDDEN: the offline verification process attempted a network operation.');
}
for (const name of ['node:http', 'node:https']) {
  const module = require(name);
  module.request = blocked;
  module.get = blocked;
}
const net = require('node:net');
net.Socket.prototype.connect = blocked;
net.connect = blocked;
net.createConnection = blocked;
const dns = require('node:dns');
dns.lookup = blocked;
dns.resolve = blocked;
globalThis.fetch = blocked;
require('node:module').syncBuiltinESMExports();
process.on('exit', () => {
  if (process.env.CLOUD_DIAGRAM_NETWORK_LOG) fs.writeFileSync(process.env.CLOUD_DIAGRAM_NETWORK_LOG.replaceAll('{pid}', String(process.pid)), JSON.stringify({ attempts }, null, 2));
});

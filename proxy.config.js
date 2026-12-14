// Proxy helper shared with other workspaces in @tailormap-viewer/setup, used here by relative path.
const { proxy } = require('./projects/setup/proxy.config.factory');

module.exports = {
  '/api': proxy(process.env.PROXY_REMOTE || 'snapshot.tailormap.nl', 8080),
};

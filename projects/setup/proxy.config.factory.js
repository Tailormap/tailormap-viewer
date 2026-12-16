const useLocalhost = process.env.PROXY_USE_LOCALHOST === 'true';

/**
 * Dev server proxy config for one context: proxies to a backend on a remote host, or on localhost with
 * PROXY_USE_LOCALHOST=true.
 *
 * @param {string} remoteHost host name of the remote backend, proxied to over HTTPS
 * @param {number} localPort port of the backend on localhost
 */
function proxy(remoteHost, localPort) {
  const remoteUrl = `https://${remoteHost}`;
  return {
    target: useLocalhost ? `http://127.0.0.1:${localPort}` : remoteUrl,
    secure: false,
    // Send the HTTP Host request header for the name-based virtual host
    headers: useLocalhost ? {} : { Host: remoteHost },
    // Write the response in the proxyRes handler below, so JSON bodies can be rewritten
    selfHandleResponse: true,
    // The Angular dev server uses Vite, which only calls this hook
    configure(proxyServer) {
      proxyServer.on('proxyReq', proxyReq => {
        // Uncompressed responses, so JSON bodies can be rewritten without decompressing
        proxyReq.removeHeader('accept-encoding');
      });
      proxyServer.on('proxyRes', (proxyRes, req, res) => {
        const devServer = `http://${req.headers.host}`;
        const headers = { ...proxyRes.headers };
        if (headers['location']) {
          // Rewrite the Location response header for redirects on login/logout (like the Apache ProxyPassReverse directive)
          headers['location'] = headers['location'].replace(remoteUrl, devServer);
        }
        const origin = req.headers.origin || '';
        if (origin.indexOf(devServer) === -1 && origin.indexOf('localhost') !== -1) {
          headers['access-control-allow-origin'] = req.headers.origin;
          headers['access-control-allow-credentials'] = 'true';
        }
        // TODO: When API returns relative URLs, remove this rewrite and the selfHandleResponse option (see HTM-2486)
        if (useLocalhost || !(headers['content-type'] || '').includes('json')) {
          res.writeHead(proxyRes.statusCode, proxyRes.statusMessage, headers);
          proxyRes.pipe(res);
          return;
        }
        // The remote API builds absolute URLs (app logo, layer proxy and legend URLs) from the Host request header, which
        // must be the remote host for its virtual host. The remote reverse proxy overwrites X-Forwarded-Host, so rewrite
        // them to the dev server: requests to the remote host directly fail CORS and lack the session cookie.
        const chunks = [];
        proxyRes.on('data', chunk => chunks.push(chunk));
        proxyRes.on('end', () => {
          const body = Buffer.from(Buffer.concat(chunks).toString('utf8').replaceAll(remoteUrl, devServer), 'utf8');
          delete headers['transfer-encoding'];
          headers['content-length'] = body.length;
          res.writeHead(proxyRes.statusCode, proxyRes.statusMessage, headers);
          res.end(body);
        });
      });
    },
  };
}

module.exports = { proxy };

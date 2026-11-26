import { defineConfig } from 'vite';
import promptsHandler from './api/prompts.js';

function localApiPlugin() {
  return {
    name: 'drift-local-api',
    configureServer(server) {
      server.middlewares.use('/api/prompts', async (req, res, next) => {
        if (req.method !== 'POST') {
          return next();
        }
        let raw = '';
        req.on('data', (chunk) => {
          raw += chunk;
        });
        req.on('end', async () => {
          try {
            req.body = raw ? JSON.parse(raw) : {};
          } catch {
            req.body = {};
          }
          const wrappedRes = {
            statusCode: 200,
            status(code) {
              this.statusCode = code;
              return this;
            },
            json(payload) {
              res.statusCode = this.statusCode;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(payload));
            }
          };
          try {
            await promptsHandler(req, wrappedRes);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message || 'Internal error' }));
          }
        });
      });
    }
  };
}

export default defineConfig({
  plugins: [localApiPlugin()],
  server: {
    port: 5173
  }
});

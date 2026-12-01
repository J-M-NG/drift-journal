import { defineConfig, type Plugin } from 'vite';
import promptsHandler, { type PromptsRequestBody } from './api/prompts';
import type { ApiRequest, ApiResponse } from './src/types';

function localApiPlugin(): Plugin {
  return {
    name: 'drift-local-api',
    configureServer(server) {
      server.middlewares.use('/api/prompts', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }
        let raw = '';
        req.on('data', (chunk: Buffer | string) => {
          raw += String(chunk);
        });
        req.on('end', async () => {
          let parsedBody: PromptsRequestBody = {};
          try {
            parsedBody = raw ? (JSON.parse(raw) as PromptsRequestBody) : {};
          } catch {
            parsedBody = {};
          }
          const wrappedReq: ApiRequest<PromptsRequestBody> = {
            method: req.method,
            headers: req.headers,
            body: parsedBody
          };
          let statusCode = 200;
          const wrappedRes: ApiResponse = {
            status(code: number): ApiResponse {
              statusCode = code;
              return wrappedRes;
            },
            json(payload: unknown): void {
              res.statusCode = statusCode;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(payload));
            }
          };
          try {
            await promptsHandler(wrappedReq, wrappedRes);
          } catch (err: unknown) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            const message = err instanceof Error && err.message ? err.message : 'Internal error';
            res.end(JSON.stringify({ error: message }));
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

import preact from '@preact/preset-vite';
import { defineConfig, type Connect, type Plugin } from 'vite';
import askHandler, { type AskRequestBody } from './api/ask';
import embedHandler, { type EmbedRequestBody } from './api/embed';
import promptsHandler, { type PromptsRequestBody } from './api/prompts';
import reflectionsHandler, { type ReflectionsRequestBody } from './api/reflections';
import type { ApiRequest, ApiResponse } from './src/types';

function attachJsonPostRoute<TBody>(
  middlewares: Connect.Server,
  path: string,
  handler: (req: ApiRequest<TBody>, res: ApiResponse) => Promise<unknown>
): void {
  middlewares.use(path, (req, res, next) => {
    if (req.method !== 'POST') {
      next();
      return;
    }
    let raw = '';
    req.on('data', (chunk: Buffer | string) => {
      raw += String(chunk);
    });
    req.on('end', async () => {
      let parsedBody = {} as TBody;
      try {
        parsedBody = raw ? (JSON.parse(raw) as TBody) : ({} as TBody);
      } catch {
        parsedBody = {} as TBody;
      }
      const wrappedReq: ApiRequest<TBody> = {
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
        await handler(wrappedReq, wrappedRes);
      } catch (err: unknown) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        const message = err instanceof Error && err.message ? err.message : 'Internal error';
        res.end(JSON.stringify({ error: message }));
      }
    });
  });
}

function localApiPlugin(): Plugin {
  return {
    name: 'drift-local-api',
    configureServer(server) {
      attachJsonPostRoute<PromptsRequestBody>(server.middlewares, '/api/prompts', promptsHandler);
      attachJsonPostRoute<AskRequestBody>(server.middlewares, '/api/ask', askHandler);
      attachJsonPostRoute<ReflectionsRequestBody>(server.middlewares, '/api/reflections', reflectionsHandler);
      attachJsonPostRoute<EmbedRequestBody>(server.middlewares, '/api/embed', embedHandler);
    }
  };
}

export default defineConfig({
  plugins: [preact(), localApiPlugin()],
  server: {
    port: 5173
  }
});

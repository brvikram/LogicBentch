import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { getAllICDefinitions, IC_SEARCH_KEYWORDS } from './src/ic-library/index';

dotenv.config();

const PORT = 3000;

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

let cachedICEmbeddings: Array<{ partNumber: string; vector: number[] }> | null = null;

async function startServer() {
  const app = express();

  const isProduction =
    process.env.NODE_ENV === 'production' || process.argv.includes('--production');
  if (isProduction) {
    process.env.NODE_ENV = 'production';
  }

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy-Report-Only',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'self'"
    );
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'logicbench' });
  });

  app.post('/api/ic-smart-search', async (req, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 200) : '';
    if (!query) {
      res.status(400).json({ error: 'Query is required' });
      return;
    }
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({ error: 'Semantic search unavailable' });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      if (!cachedICEmbeddings) {
        const defs = getAllICDefinitions();
        const contents = defs.map((ic) => {
          const kw = (IC_SEARCH_KEYWORDS[ic.partNumber] || []).join(', ');
          return `${ic.partNumber} ${ic.name} (${ic.family}, ${ic.pinCount}-pin ${ic.category}): ${ic.description}. Keywords: ${kw}`;
        });
        const libResp = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents,
        });
        const embeddings = libResp.embeddings ?? [];
        cachedICEmbeddings = defs
          .map((ic, idx) => ({
            partNumber: ic.partNumber,
            vector: embeddings[idx]?.values ?? [],
          }))
          .filter((entry) => entry.vector.length > 0);
      }

      const queryResp = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [query],
      });
      const qVec = queryResp.embeddings?.[0]?.values ?? [];
      if (qVec.length === 0 || !cachedICEmbeddings) {
        res.json({ matches: [] });
        return;
      }

      const ranked = cachedICEmbeddings
        .map((entry) => ({
          partNumber: entry.partNumber,
          score: Number(cosineSimilarity(qVec, entry.vector).toFixed(4)),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);

      res.json({ matches: ranked });
    } catch {
      res.status(500).json({ error: 'Embedding search failed' });
    }
  });

  app.get('/google72a1fb227b1fbca1.html', (_req, res) => {
    res.type('text/html').send('google-site-verification: google72a1fb227b1fbca1.html');
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LogicBench server running at http://localhost:${PORT}`);
  });
}

startServer();

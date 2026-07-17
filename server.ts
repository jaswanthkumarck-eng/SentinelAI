import express from 'express';
import path from 'path';
import dotenv from 'dotenv';
import authRouter from './server/src/routes/auth';
import usersRouter from './server/src/routes/users';
import spatialRouter from './server/src/routes/spatial';

// Load environment variables
dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware
  app.use(express.json());

  // Log incoming requests for debugging
  app.use((req, res, next) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    }
    next();
  });

  // REST API Routes
  app.use('/v1/auth', authRouter);
  app.use('/v1/users', usersRouter);
  app.use('/v1/spatial', spatialRouter);

  // Health check
  app.get('/v1/health', (req, res) => {
    res.json({ status: 'ok', time: new Date() });
  });

  // Vite Integration
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('Vite middleware mounted in development mode');
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log('Serving static files in production mode');
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SentinelAI Backend running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

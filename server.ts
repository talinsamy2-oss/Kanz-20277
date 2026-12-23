import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, type WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { createPlatformApp, type RealtimeBroadcastEvent } from './server/app';
import { parseCookies, SESSION_COOKIE_NAME } from './server/security';
import { isSqlConfigured } from './src/db/index';

import type { UserRole } from './src/types/platform';

interface AuthenticatedSocket extends WebSocket {
  userId?: string;
  userRole?: UserRole;
  isAlive?: boolean;
}

async function startServer() {
  if (process.env.NODE_ENV === 'production' && !isSqlConfigured()) {
    throw new Error('PostgreSQL is required for production. Configure SQL_HOST, SQL_USER, and SQL_DB_NAME.');
  }

  const wsClients = new Set<AuthenticatedSocket>();

  const broadcastWsEvent = (event: RealtimeBroadcastEvent) => {
    if (wsClients.size === 0) return;
    const serialized = JSON.stringify({
      ...event,
      timestamp: new Date().toISOString(),
    });
    for (const client of wsClients) {
      if (client.readyState !== 1) continue;
      if (event.targetUserIds && event.targetUserIds.length > 0) {
        if (!client.userId || !event.targetUserIds.includes(client.userId)) {
          continue;
        }
      }
      if (event.targetRoles && event.targetRoles.length > 0) {
        if (!client.userRole || !event.targetRoles.includes(client.userRole)) {
          continue;
        }
      }
      try {
        client.send(serialized);
      } catch {
        // Ignore dead socket
      }
    }
  };

  const {
    app,
    db,
    sessionManager,
    handleLiveAiUpgrade,
    handleTelehealthUpgrade,
    serverBuildId,
  } = createPlatformApp({
    onRealtimeEvent: broadcastWsEvent,
  });
  const httpServer = http.createServer(app);

  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (socket: AuthenticatedSocket, req: http.IncomingMessage) => {
    socket.isAlive = true;
    try {
      const cookies = parseCookies(req.headers.cookie);
      const token = cookies[SESSION_COOKIE_NAME];
      if (token) {
        const session = sessionManager.verifyToken(token);
        if (session) {
          const user = db.users.find((u) => u.id === session.userId);
          if (user && user.accountStatus !== 'suspended' && (user.tokenVersion ?? 1) === session.tokenVersion) {
            socket.userId = user.id;
            socket.userRole = user.role;
          }
        }
      }
    } catch {
      // Public revision stream allowed when unauthenticated
    }

    socket.on('pong', () => {
      socket.isAlive = true;
    });

    socket.on('close', () => {
      wsClients.delete(socket);
    });

    socket.on('error', () => {
      wsClients.delete(socket);
    });

    wsClients.add(socket);
    try {
      socket.send(
        JSON.stringify({
          type: 'connected',
          authenticated: Boolean(socket.userId),
          buildId: serverBuildId,
          timestamp: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore send failure
    }
  });

  const wsHeartbeat = setInterval(() => {
    for (const client of wsClients) {
      if (client.isAlive === false) {
        wsClients.delete(client);
        client.terminate();
        continue;
      }
      client.isAlive = false;
      try {
        client.ping();
      } catch {
        wsClients.delete(client);
      }
    }
  }, 30_000);
  wsHeartbeat.unref?.();

  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } else if (pathname === '/ws/ai-live') {
        handleLiveAiUpgrade(req, socket, head);
      } else if (pathname === '/ws/telehealth') {
        void handleTelehealthUpgrade(req, socket, head);
      }
    } catch {
      // Ignore malformed upgrade URL; let other handlers manage or close
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    app.use((req, res, next) => {
      if (!req.path.startsWith('/api/') && !req.path.startsWith('/ws')) {
        const isVersionedViteDep =
          req.path.startsWith('/node_modules/.vite/') &&
          typeof req.query?.v === 'string' &&
          req.query.v.length > 0;
        const isStaticMediaAsset =
          req.path.startsWith('/src/assets/images/') ||
          /\.(?:png|jpe?g|webp|svg|ico|woff2?)$/i.test(req.path);
        if (isVersionedViteDep || isStaticMediaAsset) {
          res.setHeader('Cache-Control', 'public, max-age=86400');
        } else {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
      }
      next();
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        etag: true,
        lastModified: true,
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('manifest.webmanifest') ||
            filePath.endsWith('build-meta.json') ||
            path.basename(filePath).startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) &&
            /\.(js|css)$/i.test(filePath)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(jpg|jpeg|png|webp|svg|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Kanz Al-Yemen server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

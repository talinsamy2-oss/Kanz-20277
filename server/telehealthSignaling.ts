import type http from 'node:http';
import crypto from 'node:crypto';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  parseCookies,
  SESSION_COOKIE_NAME,
  sanitizePlainText,
  type SessionManager,
} from './security';
import type { PlatformUser } from '../src/types/platform';

export type TelehealthParticipantRole = 'patient' | 'doctor' | 'facility' | 'admin';

export interface TelehealthPeerInfo {
  peerId: string;
  userId: string;
  name: string;
  role: TelehealthParticipantRole;
}

interface TelehealthRoomSocket extends WebSocket {
  peerInfo?: TelehealthPeerInfo;
  appointmentId?: string;
  isAlive?: boolean;
}

export interface TelehealthSignalingDeps {
  db: { users: PlatformUser[] };
  sessionManager: SessionManager;
  canAccessAppointmentRoom: (
    actor: PlatformUser,
    appointmentId: string
  ) => Promise<{ allowed: true; role: TelehealthParticipantRole } | { allowed: false }>;
}

const ALLOWED_SIGNAL_TYPES = new Set([
  'offer',
  'answer',
  'ice-candidate',
  'media-state',
  'hangup',
  'chat-ping',
  'ping',
]);

export function createTelehealthUpgradeHandler(deps: TelehealthSignalingDeps) {
  const { db, sessionManager, canAccessAppointmentRoom } = deps;
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, Set<TelehealthRoomSocket>>();

  const sendSafe = (socket: TelehealthRoomSocket, payload: unknown) => {
    if (socket.readyState !== 1) return;
    try {
      socket.send(JSON.stringify(payload));
    } catch {
      // Ignore closed socket
    }
  };

  const broadcastToRoom = (
    appointmentId: string,
    payload: unknown,
    excludePeerId?: string,
    targetPeerId?: string
  ) => {
    const room = rooms.get(appointmentId);
    if (!room) return;
    for (const client of room) {
      const peerId = client.peerInfo?.peerId;
      if (!peerId) continue;
      if (excludePeerId && peerId === excludePeerId) continue;
      if (targetPeerId && peerId !== targetPeerId) continue;
      sendSafe(client, payload);
    }
  };

  const heartbeat = setInterval(() => {
    for (const [appointmentId, room] of rooms.entries()) {
      for (const client of room) {
        if (client.isAlive === false) {
          room.delete(client);
          if (client.peerInfo) {
            broadcastToRoom(appointmentId, {
              type: 'peer-left',
              peerId: client.peerInfo.peerId,
              userId: client.peerInfo.userId,
            });
          }
          client.terminate();
          continue;
        }
        client.isAlive = false;
        try {
          client.ping();
        } catch {
          room.delete(client);
        }
      }
      if (room.size === 0) {
        rooms.delete(appointmentId);
      }
    }
  }, 25_000);
  heartbeat.unref?.();

  wss.on(
    'connection',
    (
      ws: TelehealthRoomSocket,
      _req: http.IncomingMessage,
      user: PlatformUser,
      appointmentId: string,
      role: TelehealthParticipantRole
    ) => {
      const peerId = crypto.randomBytes(6).toString('hex');
      const peerInfo: TelehealthPeerInfo = {
        peerId,
        userId: user.id,
        name: sanitizePlainText(user.name, 80) || 'مشارك',
        role,
      };
      ws.peerInfo = peerInfo;
      ws.appointmentId = appointmentId;
      ws.isAlive = true;

      let room = rooms.get(appointmentId);
      if (!room) {
        room = new Set<TelehealthRoomSocket>();
        rooms.set(appointmentId, room);
      }

      if (room.size >= 8) {
        sendSafe(ws, { type: 'error', message: 'غرفة الاستشارة ممتلئة حالياً.' });
        ws.close(1008, 'Room full');
        return;
      }

      const existingPeers: TelehealthPeerInfo[] = [];
      for (const existingSocket of room) {
        if (existingSocket.peerInfo) {
          existingPeers.push(existingSocket.peerInfo);
        }
      }

      room.add(ws);

      sendSafe(ws, {
        type: 'room-state',
        appointmentId,
        self: peerInfo,
        peers: existingPeers,
      });

      broadcastToRoom(
        appointmentId,
        {
          type: 'peer-joined',
          peer: peerInfo,
        },
        peerId
      );

      ws.on('pong', () => {
        ws.isAlive = true;
      });

      ws.on('message', (rawData) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(rawData.toString()) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = typeof msg.type === 'string' ? msg.type.trim() : '';
        if (!ALLOWED_SIGNAL_TYPES.has(type)) return;

        if (type === 'ping') {
          sendSafe(ws, { type: 'pong', timestamp: Date.now() });
          return;
        }

        const toPeerId =
          typeof msg.toPeerId === 'string' ? msg.toPeerId.trim().slice(0, 40) : undefined;

        const relayPayload: Record<string, unknown> = {
          type,
          fromPeerId: peerInfo.peerId,
          fromUserId: peerInfo.userId,
          fromName: peerInfo.name,
          fromRole: peerInfo.role,
          timestamp: Date.now(),
        };

        if ((type === 'offer' || type === 'answer') && msg.sdp !== undefined) {
          relayPayload.sdp = msg.sdp;
        } else if (type === 'ice-candidate' && msg.candidate !== undefined) {
          relayPayload.candidate = msg.candidate;
        } else if (type === 'media-state') {
          relayPayload.audioEnabled = Boolean(msg.audioEnabled);
          relayPayload.videoEnabled = Boolean(msg.videoEnabled);
        }

        broadcastToRoom(appointmentId, relayPayload, peerInfo.peerId, toPeerId);
      });

      const cleanup = () => {
        const currentRoom = rooms.get(appointmentId);
        if (!currentRoom) return;
        if (currentRoom.has(ws)) {
          currentRoom.delete(ws);
          broadcastToRoom(appointmentId, {
            type: 'peer-left',
            peerId: peerInfo.peerId,
            userId: peerInfo.userId,
          });
        }
        if (currentRoom.size === 0) {
          rooms.delete(appointmentId);
        }
      };

      ws.on('close', cleanup);
      ws.on('error', cleanup);
    }
  );

  return async (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      const appointmentId = (reqUrl.searchParams.get('appointmentId') || '').trim();
      if (!appointmentId || !/^[a-zA-Z0-9_-]{4,80}$/.test(appointmentId)) {
        socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
        socket.destroy();
        return;
      }

      const queryToken = reqUrl.searchParams.get('token')?.trim();
      const cookies = parseCookies(req.headers.cookie);
      const token = queryToken || cookies[SESSION_COOKIE_NAME];
      if (!token) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const session = sessionManager.verifyToken(token);
      if (!session) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const user = db.users.find((u) => u.id === session.userId);
      if (
        !user ||
        user.accountStatus !== 'active' ||
        (user.tokenVersion ?? 1) !== session.tokenVersion
      ) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      const access = await canAccessAppointmentRoom(user, appointmentId);
      if (!access.allowed) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, user, appointmentId, access.role);
      });
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
    }
  };
}

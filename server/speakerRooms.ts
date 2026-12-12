import type { Express, Request, Response } from 'express';
import type http from 'http';
import { WebSocket, WebSocketServer } from 'ws';

export interface RoomDevice {
  clientId: string;
  name: string;
  role: 'host' | 'guest';
  joinedAt: number;
}

export interface RoomSharedTrackMeta {
  id: string;
  title: string;
  artist: string;
  duration: number;
  mimeType: string;
  uploadedBy: string;
  url: string;
  addedAt: number;
}

export interface RoomPlaybackState {
  trackId: string | null;
  title: string;
  artist: string;
  isPlaying: boolean;
  positionSec: number;
  volume: number;
  updatedAt: number;
}

interface StoredTrackBlob {
  buffer: Buffer;
  mimeType: string;
}

interface SpeakerRoom {
  roomId: string;
  speakerLabel: string;
  clients: Map<string, { ws: WebSocket; device: RoomDevice }>;
  sharedTracks: RoomSharedTrackMeta[];
  trackBlobs: Map<string, StoredTrackBlob>;
  playback: RoomPlaybackState;
  createdAt: number;
}

const rooms = new Map<string, SpeakerRoom>();
const MAX_TRACK_BYTES = 20 * 1024 * 1024; // 20 MB per shared track

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function serializeRoom(room: SpeakerRoom) {
  return {
    roomId: room.roomId,
    speakerLabel: room.speakerLabel,
    devices: Array.from(room.clients.values()).map((entry) => entry.device),
    sharedTracks: room.sharedTracks,
    playback: room.playback,
  };
}

function broadcast(room: SpeakerRoom, payload: unknown, excludeClientId?: string): void {
  const raw = JSON.stringify(payload);
  for (const [cid, entry] of room.clients.entries()) {
    if (excludeClientId && cid === excludeClientId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(raw);
    }
  }
}

export function attachSpeakerRoomServer(app: Express, httpServer: http.Server): void {
  // Upload a song file into a room so the host speaker can play it
  app.post('/api/room-tracks/:roomId', (req: Request, res: Response) => {
    const roomId = String(req.params.roomId || '').trim().toUpperCase();
    const room = rooms.get(roomId);
    if (!room) {
      res.status(404).json({ error: 'Speaker room not found or expired.' });
      return;
    }

    const title = decodeURIComponent(String(req.header('x-track-title') || 'Shared Song')).slice(0, 140);
    const artist = decodeURIComponent(String(req.header('x-track-artist') || 'Guest Device')).slice(0, 100);
    const uploadedBy = decodeURIComponent(String(req.header('x-uploaded-by') || 'Device')).slice(0, 60);
    const duration = Math.max(0, Number(req.header('x-track-duration') || '0') || 0);
    const mimeType = String(req.header('content-type') || 'audio/mpeg').split(';')[0].trim();

    if (!mimeType.startsWith('audio/') && mimeType !== 'application/octet-stream') {
      res.status(400).json({ error: 'Only audio files can be shared to the speaker.' });
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_TRACK_BYTES) {
        aborted = true;
        res.status(413).json({ error: 'Song file exceeds 20 MB sharing limit.' });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      const buffer = Buffer.concat(chunks);
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Empty audio payload.' });
        return;
      }

      const trackId = `shared-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const url = `/api/room-tracks/${encodeURIComponent(roomId)}/${encodeURIComponent(trackId)}`;

      // Cap stored blobs per room to 8 tracks to bound memory
      if (room.sharedTracks.length >= 8) {
        const oldest = room.sharedTracks.pop();
        if (oldest) room.trackBlobs.delete(oldest.id);
      }

      room.trackBlobs.set(trackId, { buffer, mimeType });
      const meta: RoomSharedTrackMeta = {
        id: trackId,
        title,
        artist,
        duration,
        mimeType,
        uploadedBy,
        url,
        addedAt: Date.now(),
      };
      room.sharedTracks.unshift(meta);

      broadcast(room, { type: 'room:track_added', track: meta });
      res.json({ ok: true, track: meta });
    });

    req.on('error', () => {
      if (!aborted && !res.headersSent) {
        res.status(500).json({ error: 'Failed to receive audio upload.' });
      }
    });
  });

  // Stream a shared song file from room memory (supports Range requests for seeking)
  app.get('/api/room-tracks/:roomId/:trackId', (req: Request, res: Response) => {
    const roomId = String(req.params.roomId || '').trim().toUpperCase();
    const trackId = String(req.params.trackId || '').trim();
    const room = rooms.get(roomId);
    const stored = room?.trackBlobs.get(trackId);
    if (!room || !stored) {
      res.status(404).json({ error: 'Shared song not found.' });
      return;
    }

    const total = stored.buffer.length;
    const range = req.header('range');
    res.setHeader('Content-Type', stored.mimeType || 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');

    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
        if (start < total && end >= start) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          res.send(stored.buffer.subarray(start, end + 1));
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    res.send(stored.buffer);
  });

  const wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (!reqUrl.startsWith('/ws/speaker-room')) {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    let joinedRoomId: string | null = null;
    let currentClientId: string | null = null;

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'room:create') {
        const requestedCode = String(msg.roomId || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 6);
        let roomId = requestedCode.length === 6 ? requestedCode : generateRoomCode();
        while (rooms.has(roomId)) {
          roomId = generateRoomCode();
        }

        const clientId = String(msg.clientId || `host-${Date.now()}`);
        const deviceName = String(msg.deviceName || 'Device 1 (Host)').slice(0, 60);
        const speakerLabel = String(msg.speakerLabel || 'Connected Bluetooth Speaker').slice(0, 90);

        const room: SpeakerRoom = {
          roomId,
          speakerLabel,
          clients: new Map(),
          sharedTracks: [],
          trackBlobs: new Map(),
          playback: {
            trackId: null,
            title: 'Waiting for song',
            artist: '',
            isPlaying: false,
            positionSec: 0,
            volume: 0.85,
            updatedAt: Date.now(),
          },
          createdAt: Date.now(),
        };

        const device: RoomDevice = {
          clientId,
          name: deviceName,
          role: 'host',
          joinedAt: Date.now(),
        };

        room.clients.set(clientId, { ws, device });
        rooms.set(roomId, room);
        joinedRoomId = roomId;
        currentClientId = clientId;

        ws.send(
          JSON.stringify({
            type: 'room:state',
            role: 'host',
            clientId,
            room: serializeRoom(room),
          })
        );
        return;
      }

      if (type === 'room:join') {
        const roomId = String(msg.roomId || '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(roomId);
        if (!room) {
          ws.send(
            JSON.stringify({
              type: 'room:error',
              error: `Room "${roomId}" was not found. Ask the host device to start a Speaker Room first.`,
            })
          );
          return;
        }

        const clientId = String(msg.clientId || `guest-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`);
        const deviceName = String(msg.deviceName || 'Device 2 (Guest)').slice(0, 60);

        const device: RoomDevice = {
          clientId,
          name: deviceName,
          role: 'guest',
          joinedAt: Date.now(),
        };

        room.clients.set(clientId, { ws, device });
        joinedRoomId = roomId;
        currentClientId = clientId;

        ws.send(
          JSON.stringify({
            type: 'room:state',
            role: 'guest',
            clientId,
            room: serializeRoom(room),
          })
        );
        broadcast(room, { type: 'room:devices', devices: serializeRoom(room).devices }, clientId);
        return;
      }

      if (!joinedRoomId || !currentClientId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;

      if (type === 'room:speaker_label') {
        const label = String(msg.speakerLabel || '').trim().slice(0, 90);
        if (label) {
          room.speakerLabel = label;
          broadcast(room, { type: 'room:speaker_label', speakerLabel: label });
        }
        return;
      }

      if (type === 'room:playback_update') {
        const playback = msg.playback as Partial<RoomPlaybackState> | undefined;
        if (playback) {
          room.playback = {
            trackId: playback.trackId ?? room.playback.trackId,
            title: String(playback.title ?? room.playback.title).slice(0, 140),
            artist: String(playback.artist ?? room.playback.artist).slice(0, 100),
            isPlaying: Boolean(playback.isPlaying),
            positionSec: Number(playback.positionSec) || 0,
            volume: Math.max(0, Math.min(1, Number(playback.volume ?? room.playback.volume))),
            updatedAt: Date.now(),
          };
          broadcast(
            room,
            {
              type: 'room:playback',
              playback: room.playback,
              fromClientId: currentClientId,
            },
            currentClientId
          );
        }
        return;
      }

      if (type === 'room:remote_command') {
        broadcast(room, {
          type: 'room:remote_command',
          command: String(msg.command || ''),
          trackId: msg.trackId ? String(msg.trackId) : undefined,
          positionSec: typeof msg.positionSec === 'number' ? msg.positionSec : undefined,
          volume: typeof msg.volume === 'number' ? msg.volume : undefined,
          fromClientId: currentClientId,
        });
      }
    });

    ws.on('close', () => {
      if (!joinedRoomId || !currentClientId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;

      const departing = room.clients.get(currentClientId);
      room.clients.delete(currentClientId);

      if (room.clients.size === 0) {
        room.trackBlobs.clear();
        rooms.delete(joinedRoomId);
      } else {
        // Promote remaining guest to host if host left
        if (departing?.device.role === 'host') {
          const firstRemaining = room.clients.values().next().value;
          if (firstRemaining) {
            firstRemaining.device.role = 'host';
          }
        }
        broadcast(room, { type: 'room:devices', devices: serializeRoom(room).devices });
      }
    });
  });
}

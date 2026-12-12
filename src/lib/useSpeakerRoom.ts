import { useCallback, useEffect, useRef, useState } from 'react';
import { parseTrackMetadataFromFileName, probeAudioDuration } from './trackStorage';
import type { RoomDevice, RoomPlaybackState, RoomSharedTrackMeta } from '../types/audio';

export interface RemoteCommandPayload {
  command: string;
  trackId?: string;
  positionSec?: number;
  volume?: number;
  fromClientId: string;
}

interface UseSpeakerRoomOptions {
  speakerLabel: string;
  onRemoteCommand: (cmd: RemoteCommandPayload) => void;
  onSharedTrackAdded: (track: RoomSharedTrackMeta) => void;
  onRemotePlaybackState: (playback: RoomPlaybackState) => void;
}

export function useSpeakerRoom({
  speakerLabel,
  onRemoteCommand,
  onSharedTrackAdded,
  onRemotePlaybackState,
}: UseSpeakerRoomOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const clientIdRef = useRef<string>(
    `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  );
  const reconnectTimerRef = useRef<number | null>(null);
  const intentRef = useRef<{ mode: 'create' | 'join'; roomCode?: string } | null>(null);

  const callbacksRef = useRef({
    onRemoteCommand,
    onSharedTrackAdded,
    onRemotePlaybackState,
  });
  callbacksRef.current = {
    onRemoteCommand,
    onSharedTrackAdded,
    onRemotePlaybackState,
  };

  const [roomId, setRoomId] = useState<string | null>(null);
  const [role, setRole] = useState<'host' | 'guest' | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<
    'disconnected' | 'connecting' | 'connected'
  >('disconnected');
  const [devices, setDevices] = useState<RoomDevice[]>([]);
  const [sharedTracks, setSharedTracks] = useState<RoomSharedTrackMeta[]>([]);
  const [roomPlayback, setRoomPlayback] = useState<RoomPlaybackState | null>(null);
  const [hostSpeakerLabel, setHostSpeakerLabel] = useState<string>(speakerLabel);
  const [deviceName, setDeviceName] = useState<string>(() => {
    if (typeof navigator !== 'undefined' && /android|iphone|ipad/i.test(navigator.userAgent)) {
      return 'Mobile Device';
    }
    return 'Desktop Browser';
  });
  const [roomError, setRoomError] = useState<string | null>(null);
  const [isUploadingTrack, setIsUploadingTrack] = useState(false);

  const speakerLabelRef = useRef(speakerLabel);
  speakerLabelRef.current = speakerLabel;
  const deviceNameRef = useRef(deviceName);
  deviceNameRef.current = deviceName;

  const closeSocket = useCallback(() => {
    if (reconnectTimerRef.current) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  const connectWithIntent = useCallback(
    (intent: { mode: 'create' | 'join'; roomCode?: string }) => {
      closeSocket();
      intentRef.current = intent;
      setRoomError(null);
      setConnectionStatus('connecting');

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/speaker-room`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionStatus('connected');
        if (intent.mode === 'create') {
          ws.send(
            JSON.stringify({
              type: 'room:create',
              roomId: intent.roomCode,
              clientId: clientIdRef.current,
              deviceName: deviceNameRef.current,
              speakerLabel: speakerLabelRef.current,
            })
          );
        } else {
          ws.send(
            JSON.stringify({
              type: 'room:join',
              roomId: intent.roomCode,
              clientId: clientIdRef.current,
              deviceName: deviceNameRef.current,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const type = String(msg.type || '');
        if (type === 'room:error') {
          setRoomError(String(msg.error || 'Room connection error.'));
          intentRef.current = null;
          setRoomId(null);
          setRole(null);
          setConnectionStatus('disconnected');
          return;
        }

        if (type === 'room:state') {
          const room = msg.room as {
            roomId: string;
            speakerLabel: string;
            devices: RoomDevice[];
            sharedTracks: RoomSharedTrackMeta[];
            playback: RoomPlaybackState;
          };
          setRoomId(room.roomId);
          setRole((msg.role as 'host' | 'guest') || 'guest');
          setHostSpeakerLabel(room.speakerLabel);
          setDevices(room.devices);
          setSharedTracks(room.sharedTracks);
          setRoomPlayback(room.playback);
          // Persist intent as join for reconnects if host already created
          intentRef.current = {
            mode: msg.role === 'host' ? 'create' : 'join',
            roomCode: room.roomId,
          };
          return;
        }

        if (type === 'room:devices') {
          setDevices((msg.devices as RoomDevice[]) || []);
          return;
        }

        if (type === 'room:speaker_label') {
          setHostSpeakerLabel(String(msg.speakerLabel || ''));
          return;
        }

        if (type === 'room:track_added') {
          const track = msg.track as RoomSharedTrackMeta;
          setSharedTracks((prev) =>
            prev.some((t) => t.id === track.id) ? prev : [track, ...prev]
          );
          callbacksRef.current.onSharedTrackAdded(track);
          return;
        }

        if (type === 'room:playback') {
          const playback = msg.playback as RoomPlaybackState;
          setRoomPlayback(playback);
          callbacksRef.current.onRemotePlaybackState(playback);
          return;
        }

        if (type === 'room:remote_command') {
          callbacksRef.current.onRemoteCommand({
            command: String(msg.command || ''),
            trackId: msg.trackId ? String(msg.trackId) : undefined,
            positionSec: typeof msg.positionSec === 'number' ? msg.positionSec : undefined,
            volume: typeof msg.volume === 'number' ? msg.volume : undefined,
            fromClientId: String(msg.fromClientId || ''),
          });
        }
      };

      ws.onclose = () => {
        setConnectionStatus('disconnected');
        if (intentRef.current) {
          const retryIntent = intentRef.current;
          reconnectTimerRef.current = window.setTimeout(() => {
            if (intentRef.current) {
              connectWithIntent(
                retryIntent.roomCode
                  ? { mode: 'join', roomCode: retryIntent.roomCode }
                  : retryIntent
              );
            }
          }, 2000);
        }
      };
    },
    [closeSocket]
  );

  const createRoom = useCallback(() => {
    connectWithIntent({ mode: 'create' });
  }, [connectWithIntent]);

  const joinRoom = useCallback(
    (code: string) => {
      const cleaned = code.trim().toUpperCase();
      if (!cleaned) return;
      connectWithIntent({ mode: 'join', roomCode: cleaned });
    },
    [connectWithIntent]
  );

  const leaveRoom = useCallback(() => {
    intentRef.current = null;
    closeSocket();
    setRoomId(null);
    setRole(null);
    setDevices([]);
    setSharedTracks([]);
    setRoomPlayback(null);
    setConnectionStatus('disconnected');
    setRoomError(null);
    if (window.location.search.includes('room=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    }
  }, [closeSocket]);

  // Auto-join if ?room=XXXXXX is in the URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room')?.trim().toUpperCase();
    if (urlRoom && urlRoom.length >= 4) {
      joinRoom(urlRoom);
    }
    return () => {
      intentRef.current = null;
      closeSocket();
    };
  }, [joinRoom, closeSocket]);

  // Keep host speaker label synced when user changes speaker
  useEffect(() => {
    if (role === 'host' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'room:speaker_label',
          speakerLabel,
        })
      );
      setHostSpeakerLabel(speakerLabel);
    }
  }, [role, speakerLabel]);

  const syncHostPlayback = useCallback(
    (playback: Omit<RoomPlaybackState, 'updatedAt'>) => {
      if (role !== 'host' || wsRef.current?.readyState !== WebSocket.OPEN) return;
      wsRef.current.send(
        JSON.stringify({
          type: 'room:playback_update',
          playback,
        })
      );
    },
    [role]
  );

  const sendRemoteCommand = useCallback(
    (command: string, extra?: { trackId?: string; positionSec?: number; volume?: number }) => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) return;
      wsRef.current.send(
        JSON.stringify({
          type: 'room:remote_command',
          command,
          ...extra,
        })
      );
    },
    []
  );

  const uploadSharedTrack = useCallback(
    async (file: File) => {
      if (!roomId) return;
      setIsUploadingTrack(true);
      setRoomError(null);
      try {
        const tempUrl = URL.createObjectURL(file);
        const duration = await probeAudioDuration(tempUrl);
        URL.revokeObjectURL(tempUrl);
        const { title, artist } = parseTrackMetadataFromFileName(file.name);

        const res = await fetch(`/api/room-tracks/${encodeURIComponent(roomId)}`, {
          method: 'POST',
          headers: {
            'Content-Type': file.type || 'audio/mpeg',
            'x-track-title': encodeURIComponent(title),
            'x-track-artist': encodeURIComponent(artist),
            'x-uploaded-by': encodeURIComponent(deviceNameRef.current),
            'x-track-duration': String(Math.round(duration)),
          },
          body: file,
        });

        const data = (await res.json()) as { ok?: boolean; error?: string; track?: RoomSharedTrackMeta };
        if (!res.ok || !data.ok || !data.track) {
          setRoomError(data.error || 'Could not upload song to speaker room.');
          return;
        }

        // Trigger playback of the newly shared song on the host speaker
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'room:remote_command',
              command: 'play_shared',
              trackId: data.track.id,
            })
          );
        }
      } catch (err) {
        setRoomError(err instanceof Error ? err.message : 'Song upload failed.');
      } finally {
        setIsUploadingTrack(false);
      }
    },
    [roomId]
  );

  return {
    roomId,
    role,
    connectionStatus,
    devices,
    sharedTracks,
    roomPlayback,
    hostSpeakerLabel,
    deviceName,
    roomError,
    isUploadingTrack,
    setDeviceName,
    createRoom,
    joinRoom,
    leaveRoom,
    uploadSharedTrack,
    sendRemoteCommand,
    syncHostPlayback,
  };
}

import {useEffect, useRef, useState} from 'react';
import type {PresenceInfo, RealtimeMessage, RoomConnection} from '../types.ts';

export type WsConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

interface UseRealtimeSyncOptions {
  token: string | null;
  roomConnection: RoomConnection | null;
  onSyncRequired: () => Promise<void>;
  onCodeRotatedForMember: (message: string) => void;
  onAdminCodeUpdated: (newCode: string) => void;
}

export function useRealtimeSync({
  token,
  roomConnection,
  onSyncRequired,
  onCodeRotatedForMember,
  onAdminCodeUpdated,
}: UseRealtimeSyncOptions) {
  const [wsStatus, setWsStatus] = useState<WsConnectionStatus>('disconnected');
  const [presence, setPresence] = useState<PresenceInfo>({
    onlineCount: 1,
    adminOnline: roomConnection?.activeRole === 'admin',
    membersOnline: roomConnection?.activeRole === 'anggota' ? 1 : 0,
  });
  const [lastSyncRevision, setLastSyncRevision] = useState<number>(roomConnection?.revision || 0);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  const onSyncRef = useRef(onSyncRequired);
  const onRotatedMemberRef = useRef(onCodeRotatedForMember);
  const onAdminCodeUpdatedRef = useRef(onAdminCodeUpdated);
  const activeRoleRef = useRef(roomConnection?.activeRole);
  const revisionRef = useRef(roomConnection?.revision || 0);

  onSyncRef.current = onSyncRequired;
  onRotatedMemberRef.current = onCodeRotatedForMember;
  onAdminCodeUpdatedRef.current = onAdminCodeUpdated;
  activeRoleRef.current = roomConnection?.activeRole;

  useEffect(() => {
    if (!token || !roomConnection) {
      setWsStatus('disconnected');
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let noticeTimer: ReturnType<typeof setTimeout> | null = null;
    let retryAttempt = 0;

    function connect(isReconnect: boolean) {
      if (cancelled || !token || !roomConnection) return;
      setWsStatus(isReconnect ? 'reconnecting' : 'connecting');

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(
        token,
      )}&code=${encodeURIComponent(roomConnection.adminCode)}`;

      socket = new WebSocket(url);

      socket.onopen = () => {
        if (cancelled) return;
        retryAttempt = 0;
        setWsStatus('connected');
      };

      socket.onmessage = (event) => {
        if (cancelled) return;
        try {
          const data = JSON.parse(event.data as string) as RealtimeMessage;

          if (data.presence) {
            setPresence(data.presence);
          }

          if (data.type === 'sync:init') {
            if (data.revision > revisionRef.current) {
              revisionRef.current = data.revision;
              setLastSyncRevision(data.revision);
              void onSyncRef.current();
            } else {
              revisionRef.current = data.revision;
              setLastSyncRevision(data.revision);
            }
            return;
          }

          if (data.type === 'state:changed') {
            revisionRef.current = data.revision;
            setLastSyncRevision(data.revision);
            void onSyncRef.current();
            if (data.message) {
              setLiveNotice(data.message);
              if (noticeTimer) clearTimeout(noticeTimer);
              noticeTimer = setTimeout(() => setLiveNotice(null), 4000);
            }
            return;
          }

          if (data.type === 'room:code_rotated') {
            if (activeRoleRef.current === 'admin' && data.adminCode) {
              onAdminCodeUpdatedRef.current(data.adminCode);
            } else if (activeRoleRef.current === 'anggota') {
              onRotatedMemberRef.current(
                data.message ||
                  'KodeAdmin telah diperbarui oleh Admin. Masukkan KodeAdmin terbaru.',
              );
            }
          }
        } catch {
          // ignore malformed messages
        }
      };

      socket.onclose = (ev) => {
        if (cancelled) return;
        // 4001 = code rotated, 4003 = unauthorized
        if (ev.code === 4001 || ev.code === 4003) {
          setWsStatus('disconnected');
          return;
        }
        setWsStatus('reconnecting');
        const delay = Math.min(5000, 1000 * Math.pow(1.6, retryAttempt));
        retryAttempt += 1;
        reconnectTimer = setTimeout(() => connect(true), delay);
      };

      socket.onerror = () => {
        // onclose handles reconnect
      };
    }

    connect(false);

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (noticeTimer) clearTimeout(noticeTimer);
      if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
        socket.close();
      }
    };
  }, [token, roomConnection?.adminCode, roomConnection?.activeRole]);

  return {
    wsStatus,
    presence,
    lastSyncRevision,
    liveNotice,
  };
}

import {useEffect, useRef, useState} from 'react';
import {collection, doc, onSnapshot, query, where} from 'firebase/firestore';
import {auth, db, handleFirestoreError, OperationType} from '../services/firebase.ts';
import {demoSyncBus} from '../services/treasuryStore.ts';
import type {PresenceInfo, RoomConnection} from '../types.ts';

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
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  const onSyncRef = useRef(onSyncRequired);
  const onRotatedMemberRef = useRef(onCodeRotatedForMember);
  const onAdminCodeUpdatedRef = useRef(onAdminCodeUpdated);

  onSyncRef.current = onSyncRequired;
  onRotatedMemberRef.current = onCodeRotatedForMember;
  onAdminCodeUpdatedRef.current = onAdminCodeUpdated;

  useEffect(() => {
    if (!token || !roomConnection) {
      setWsStatus('disconnected');
      return;
    }

    let noticeTimer: ReturnType<typeof setTimeout> | null = null;
    const showNotice = (msg: string) => {
      setLiveNotice(msg);
      if (noticeTimer) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => setLiveNotice(null), 4000);
    };

    // Demo Mode real-time event bus
    if (token.startsWith('demo:')) {
      setWsStatus('connected');
      setPresence({
        onlineCount: 1,
        adminOnline: roomConnection.activeRole === 'admin',
        membersOnline: roomConnection.activeRole === 'anggota' ? 1 : 0,
      });

      const handleDemoChange = (ev: Event) => {
        const custom = ev as CustomEvent<{message?: string}>;
        void onSyncRef.current();
        if (custom.detail?.message) showNotice(custom.detail.message);
      };

      demoSyncBus.addEventListener('change', handleDemoChange);
      return () => {
        demoSyncBus.removeEventListener('change', handleDemoChange);
        if (noticeTimer) clearTimeout(noticeTimer);
      };
    }

    // Firebase Firestore real-time listeners
    if (!token.startsWith('firebase:') || !auth.currentUser) {
      setWsStatus('disconnected');
      return;
    }

    setWsStatus('connecting');
    const uid = auth.currentUser.uid;
    const unsubs: Array<() => void> = [];
    let hydrated = false;
    const hydrateTimer = setTimeout(() => {
      hydrated = true;
      setWsStatus('connected');
    }, 600);

    const triggerSync = (label?: string) => {
      setWsStatus('connected');
      if (hydrated) {
        void onSyncRef.current();
        if (label) showNotice(label);
      }
    };

    // 1. Treasury config
    unsubs.push(
      onSnapshot(
        doc(db, 'treasury', 'config'),
        () => triggerSync('Pengaturan kas diperbarui'),
        (err) => handleFirestoreError(err, OperationType.GET, 'treasury/config'),
      ),
    );

    // 2. Transactions
    unsubs.push(
      onSnapshot(
        query(collection(db, 'transactions'), where('communityId', '==', 'casper')),
        () => triggerSync('Data transaksi kas diperbarui'),
        (err) => handleFirestoreError(err, OperationType.LIST, 'transactions'),
      ),
    );

    // 3. Payment methods
    unsubs.push(
      onSnapshot(
        query(collection(db, 'paymentMethods'), where('communityId', '==', 'casper')),
        () => triggerSync('Metode pembayaran diperbarui'),
        (err) => handleFirestoreError(err, OperationType.LIST, 'paymentMethods'),
      ),
    );

    // 4. Room code validity (detects KodeAdmin rotation in real time)
    unsubs.push(
      onSnapshot(
        doc(db, 'roomCodes', roomConnection.adminCode),
        (snap) => {
          if (roomConnection.activeRole === 'anggota') {
            if (!snap.exists() || snap.data()?.isActive !== true) {
              onRotatedMemberRef.current(
                'KodeAdmin telah diperbarui oleh Admin. Masukkan KodeAdmin terbaru untuk terhubung kembali.',
              );
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `roomCodes/${roomConnection.adminCode}`),
      ),
    );

    // 5. Payments (admin watches all; anggota watches own)
    const paymentsQuery =
      roomConnection.activeRole === 'admin'
        ? collection(db, 'payments')
        : query(collection(db, 'payments'), where('uid', '==', uid));
    unsubs.push(
      onSnapshot(
        paymentsQuery,
        () => triggerSync('Status pembayaran diperbarui'),
        (err) => handleFirestoreError(err, OperationType.LIST, 'payments'),
      ),
    );

    // 6. Admin-only listeners (members & secrets)
    if (roomConnection.activeRole === 'admin') {
      unsubs.push(
        onSnapshot(
          collection(db, 'members'),
          () => triggerSync('Data anggota diperbarui'),
          (err) => handleFirestoreError(err, OperationType.LIST, 'members'),
        ),
      );
      unsubs.push(
        onSnapshot(
          doc(db, 'treasurySecrets', 'admin'),
          (snap) => {
            if (snap.exists()) {
              const latest = String(snap.data().adminCode || '');
              if (latest && latest !== roomConnection.adminCode) {
                onAdminCodeUpdatedRef.current(latest);
              }
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, 'treasurySecrets/admin'),
        ),
      );
    }

    setPresence({
      onlineCount: 1,
      adminOnline: roomConnection.activeRole === 'admin',
      membersOnline: roomConnection.activeRole === 'anggota' ? 1 : 0,
    });

    return () => {
      clearTimeout(hydrateTimer);
      if (noticeTimer) clearTimeout(noticeTimer);
      unsubs.forEach((u) => u());
    };
  }, [token, roomConnection?.adminCode, roomConnection?.activeRole]);

  return {
    wsStatus,
    presence,
    liveNotice,
  };
}

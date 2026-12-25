'use client';

import * as React from 'react';
import { stackiesDb } from '../db/dexie';
import { useOrgRealtimeSync } from '../realtime/org-sync';

export interface UseTenantSyncOptions<T> {
  resource: string;
  organizationId: string;
  branchId?: string | null;
  /** Read initial cached rows from stackiesDb (<50ms). */
  readLocal: () => Promise<T[]>;
  /** Fetch delta (or full when sinceIso is null) from the server and persist into stackiesDb. */
  syncRemote: (sinceIso: string | null) => Promise<{ syncedAt: string } | null>;
  /** Debounce delay in ms for realtime-triggered syncs (default 500ms). */
  debounceMs?: number;
}

export function useTenantSync<T>({
  resource,
  organizationId,
  branchId = null,
  readLocal,
  syncRemote,
  debounceMs = 500,
}: UseTenantSyncOptions<T>) {
  const [data, setData] = React.useState<T[]>([]);
  const [syncing, setSyncing] = React.useState(false);
  const [lastSyncedAt, setLastSyncedAt] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const seqRef = React.useRef(0);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const cursorId = `${resource}:${organizationId}:${branchId || 'all'}`;

  const runSync = React.useCallback(
    async (forceFull = false) => {
      if (!organizationId || !stackiesDb) return;
      const seq = ++seqRef.current;

      // 1. Instant local read
      try {
        const localRows = await readLocal();
        if (seq !== seqRef.current) return;
        setData(localRows);
      } catch (err) {
        if (seq === seqRef.current) {
          setError(err instanceof Error ? err.message : 'Local cache read failed.');
        }
      }

      // 2. Delta (or full) remote sync
      setSyncing(true);
      setError(null);
      try {
        const cursor = forceFull ? null : await stackiesDb.sync_cursors.get(cursorId);
        const sinceIso = cursor?.last_synced_at ?? null;
        const result = await syncRemote(sinceIso);
        if (seq !== seqRef.current) return;

        if (result?.syncedAt) {
          await stackiesDb.sync_cursors.put({
            id: cursorId,
            resource,
            organization_id: organizationId,
            branch_id: branchId,
            last_synced_at: result.syncedAt,
          });
          setLastSyncedAt(result.syncedAt);
          const refreshed = await readLocal();
          if (seq === seqRef.current) setData(refreshed);
        }
      } catch (err) {
        if (seq === seqRef.current) {
          setError(err instanceof Error ? err.message : 'Sync failed.');
        }
      } finally {
        if (seq === seqRef.current) setSyncing(false);
      }
    },
    [organizationId, branchId, cursorId, resource, readLocal, syncRemote]
  );

  React.useEffect(() => {
    void runSync(false);
  }, [runSync]);

  useOrgRealtimeSync(organizationId || '', branchId, () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void runSync(false);
    }, debounceMs);
  });

  React.useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  return {
    data,
    setData,
    syncing,
    lastSyncedAt,
    error,
    refresh: runSync,
  };
}

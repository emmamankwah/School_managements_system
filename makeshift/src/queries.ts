import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getStoredSession } from './apiClient';
import {
  deleteRecordFromBackend,
  deleteSnapshotFromBackend,
  loadDbFromBackend,
  saveRecordToBackend,
  saveSettingsToBackend,
  saveSnapshotToBackend,
} from './backendRepo';
import { MAX_REPORT_SNAPSHOTS, MAX_SETTINGS_AUDIT, createSeedDb } from './data';
import { storageRepo } from './storageRepo';
import { computeGrade, safeNumber } from './utils';
import type {
  AnyRecord,
  CollectionKey,
  EduPulseDb,
  ReportSnapshot,
  SchoolSettings,
  SettingsAuditEntry,
  StorageWriteResult,
} from './types';

export const DB_QUERY_KEY = ['edupulse', 'db'] as const;

export type StorageErrorHandler = (result: Extract<StorageWriteResult, { ok: false }>) => void;

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: Infinity,
        gcTime: Infinity,
        retry: false,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function useSchoolDbQuery() {
  return useQuery<EduPulseDb>({
    queryKey: DB_QUERY_KEY,
    queryFn: async () => {
      if (getStoredSession()) {
        return loadDbFromBackend();
      }
      return storageRepo.loadDb();
    },
    initialData: () => storageRepo.loadDb(),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

export function useUpdateDbMutation(onStorageError?: StorageErrorHandler) {
  const queryClient = useQueryClient();

  return useMutation<StorageWriteResult, Error, (prev: EduPulseDb) => EduPulseDb>({
    mutationFn: async (updater) => {
      const current = queryClient.getQueryData<EduPulseDb>(DB_QUERY_KEY) ?? storageRepo.loadDb();
      const next = updater(current);
      queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, next);
      return storageRepo.persistDb(next);
    },
    onSuccess: (result) => {
      if (!result.ok && onStorageError) {
        onStorageError(result);
      }
    },
  });
}

function reportBackendError(err: unknown, onStorageError?: StorageErrorHandler): StorageWriteResult {
  const message = err instanceof Error ? err.message : 'Backend API request failed.';
  const result: Extract<StorageWriteResult, { ok: false }> = {
    ok: false,
    reason: 'ApiError',
    message,
  };
  if (onStorageError) onStorageError(result);
  return result;
}

export interface SaveRecordPayload {
  store: CollectionKey;
  record: AnyRecord;
  sourceIndex: number | null;
}

export function useSaveRecordMutation(onStorageError?: StorageErrorHandler) {
  const queryClient = useQueryClient();
  const updateDb = useUpdateDbMutation(onStorageError);

  const backendMutation = useMutation<StorageWriteResult, Error, SaveRecordPayload>({
    mutationFn: async ({ store, record, sourceIndex }) => {
      const current = queryClient.getQueryData<EduPulseDb>(DB_QUERY_KEY) ?? storageRepo.loadDb();
      const list = Array.isArray(current[store]) ? (current[store] as unknown as AnyRecord[]) : [];
      const isCreate = sourceIndex === null || sourceIndex === undefined;
      const existingRecord = isCreate ? undefined : list[sourceIndex];

      // Optimistic cache update
      const nextList = isCreate
        ? [record, ...list]
        : list.map((item, idx) => (idx === sourceIndex ? record : item));
      queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, {
        ...current,
        [store]: nextList,
      } as EduPulseDb);

      try {
        await saveRecordToBackend(store, record, existingRecord);
        const refreshed = await loadDbFromBackend();
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, refreshed);
        return { ok: true, bytes: 0 };
      } catch (err) {
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, current);
        return reportBackendError(err, onStorageError);
      }
    },
  });

  return {
    ...updateDb,
    saveRecord: (payload: SaveRecordPayload) => {
      if (getStoredSession()) {
        backendMutation.mutate(payload);
        return;
      }
      updateDb.mutate((prev) => {
        const list = Array.isArray(prev[payload.store])
          ? (prev[payload.store] as unknown as AnyRecord[])
          : [];
        const isCreate = payload.sourceIndex === null || payload.sourceIndex === undefined;
        const nextList = isCreate
          ? [payload.record, ...list]
          : list.map((item, idx) => (idx === payload.sourceIndex ? payload.record : item));
        return {
          ...prev,
          [payload.store]: nextList,
        } as EduPulseDb;
      });
    },
  };
}

export interface DeleteRecordPayload {
  store: CollectionKey;
  sourceIndex: number;
}

export function useDeleteRecordMutation(onStorageError?: StorageErrorHandler) {
  const queryClient = useQueryClient();
  const updateDb = useUpdateDbMutation(onStorageError);

  const backendMutation = useMutation<StorageWriteResult, Error, DeleteRecordPayload>({
    mutationFn: async ({ store, sourceIndex }) => {
      const current = queryClient.getQueryData<EduPulseDb>(DB_QUERY_KEY) ?? storageRepo.loadDb();
      const list = Array.isArray(current[store]) ? (current[store] as unknown as AnyRecord[]) : [];
      const target = list[sourceIndex];
      if (!target) return { ok: true, bytes: 0 };

      queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, {
        ...current,
        [store]: list.filter((_, idx) => idx !== sourceIndex),
      } as EduPulseDb);

      try {
        await deleteRecordFromBackend(store, target);
        const refreshed = await loadDbFromBackend();
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, refreshed);
        return { ok: true, bytes: 0 };
      } catch (err) {
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, current);
        return reportBackendError(err, onStorageError);
      }
    },
  });

  return {
    ...updateDb,
    deleteRecord: (payload: DeleteRecordPayload) => {
      if (getStoredSession()) {
        backendMutation.mutate(payload);
        return;
      }
      updateDb.mutate((prev) => {
        const list = Array.isArray(prev[payload.store])
          ? (prev[payload.store] as unknown as AnyRecord[])
          : [];
        return {
          ...prev,
          [payload.store]: list.filter((_, idx) => idx !== payload.sourceIndex),
        } as EduPulseDb;
      });
    },
  };
}

export interface SaveSettingsPayload {
  settings: SchoolSettings;
  auditEntry: SettingsAuditEntry;
}

export function useSaveSettingsMutation(onStorageError?: StorageErrorHandler) {
  const queryClient = useQueryClient();
  const updateDb = useUpdateDbMutation(onStorageError);

  const backendMutation = useMutation<StorageWriteResult, Error, SaveSettingsPayload>({
    mutationFn: async ({ settings, auditEntry }) => {
      const current = queryClient.getQueryData<EduPulseDb>(DB_QUERY_KEY) ?? storageRepo.loadDb();
      const existingResults = Array.isArray(current.results) ? current.results : [];
      const updatedResults = existingResults.map((row) => {
        const total = safeNumber(row?.total, safeNumber(row?.ca, 0) + safeNumber(row?.exam, 0));
        const nextGrade = computeGrade(total, settings.academic.thresholds);
        return { ...row, total, grade: nextGrade };
      });
      const existingAudit = Array.isArray(current.settingsAudit) ? current.settingsAudit : [];

      queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, {
        ...current,
        results: updatedResults,
        settings,
        settingsAudit: [auditEntry, ...existingAudit].slice(0, MAX_SETTINGS_AUDIT),
      });

      try {
        await saveSettingsToBackend(settings, auditEntry.section);
        const refreshed = await loadDbFromBackend();
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, refreshed);
        return { ok: true, bytes: 0 };
      } catch (err) {
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, current);
        return reportBackendError(err, onStorageError);
      }
    },
  });

  return {
    ...updateDb,
    saveSettings: (payload: SaveSettingsPayload) => {
      if (getStoredSession()) {
        backendMutation.mutate(payload);
        return;
      }
      updateDb.mutate((prev) => {
        const existingResults = Array.isArray(prev.results) ? prev.results : [];
        const updatedResults = existingResults.map((row) => {
          const total = safeNumber(row?.total, safeNumber(row?.ca, 0) + safeNumber(row?.exam, 0));
          const nextGrade = computeGrade(total, payload.settings.academic.thresholds);
          return { ...row, total, grade: nextGrade };
        });

        const existingAudit = Array.isArray(prev.settingsAudit) ? prev.settingsAudit : [];
        return {
          ...prev,
          results: updatedResults,
          settings: payload.settings,
          settingsAudit: [payload.auditEntry, ...existingAudit].slice(0, MAX_SETTINGS_AUDIT),
        };
      });
    },
  };
}

export function useSaveSnapshotMutation(onStorageError?: StorageErrorHandler) {
  const queryClient = useQueryClient();
  const updateDb = useUpdateDbMutation(onStorageError);

  const backendMutation = useMutation<StorageWriteResult, Error, ReportSnapshot>({
    mutationFn: async (snapshot) => {
      const current = queryClient.getQueryData<EduPulseDb>(DB_QUERY_KEY) ?? storageRepo.loadDb();
      const existing = Array.isArray(current.reportSnapshots) ? current.reportSnapshots : [];
      queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, {
        ...current,
        reportSnapshots: [snapshot, ...existing].slice(0, MAX_REPORT_SNAPSHOTS),
      });

      try {
        await saveSnapshotToBackend(snapshot);
        const refreshed = await loadDbFromBackend();
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, refreshed);
        return { ok: true, bytes: 0 };
      } catch (err) {
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, current);
        return reportBackendError(err, onStorageError);
      }
    },
  });

  return {
    ...updateDb,
    saveSnapshot: (snapshot: ReportSnapshot) => {
      if (getStoredSession()) {
        backendMutation.mutate(snapshot);
        return;
      }
      updateDb.mutate((prev) => {
        const existing = Array.isArray(prev.reportSnapshots) ? prev.reportSnapshots : [];
        return {
          ...prev,
          reportSnapshots: [snapshot, ...existing].slice(0, MAX_REPORT_SNAPSHOTS),
        };
      });
    },
  };
}

export function useDeleteSnapshotMutation(onStorageError?: StorageErrorHandler) {
  const queryClient = useQueryClient();
  const updateDb = useUpdateDbMutation(onStorageError);

  const backendMutation = useMutation<StorageWriteResult, Error, string>({
    mutationFn: async (snapshotId) => {
      const current = queryClient.getQueryData<EduPulseDb>(DB_QUERY_KEY) ?? storageRepo.loadDb();
      queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, {
        ...current,
        reportSnapshots: (Array.isArray(current.reportSnapshots) ? current.reportSnapshots : []).filter(
          (s) => s.id !== snapshotId,
        ),
      });

      try {
        await deleteSnapshotFromBackend(snapshotId);
        const refreshed = await loadDbFromBackend();
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, refreshed);
        return { ok: true, bytes: 0 };
      } catch (err) {
        queryClient.setQueryData<EduPulseDb>(DB_QUERY_KEY, current);
        return reportBackendError(err, onStorageError);
      }
    },
  });

  return {
    ...updateDb,
    deleteSnapshot: (snapshotId: string) => {
      if (getStoredSession()) {
        backendMutation.mutate(snapshotId);
        return;
      }
      updateDb.mutate((prev) => ({
        ...prev,
        reportSnapshots: (Array.isArray(prev.reportSnapshots) ? prev.reportSnapshots : []).filter(
          (s) => s.id !== snapshotId,
        ),
      }));
    },
  };
}

export function useResetDemoMutation(onStorageError?: StorageErrorHandler) {
  const queryClient = useQueryClient();
  const updateDb = useUpdateDbMutation(onStorageError);
  return {
    ...updateDb,
    resetDemo: () => {
      if (getStoredSession()) {
        void queryClient.invalidateQueries({ queryKey: DB_QUERY_KEY });
        return;
      }
      updateDb.mutate(() => createSeedDb());
    },
  };
}

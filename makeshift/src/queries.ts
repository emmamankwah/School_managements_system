import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
    queryFn: () => storageRepo.loadDb(),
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

export interface SaveRecordPayload {
  store: CollectionKey;
  record: AnyRecord;
  sourceIndex: number | null;
}

export function useSaveRecordMutation(onStorageError?: StorageErrorHandler) {
  const updateDb = useUpdateDbMutation(onStorageError);
  return {
    ...updateDb,
    saveRecord: ({ store, record, sourceIndex }: SaveRecordPayload) =>
      updateDb.mutate((prev) => {
        const list = Array.isArray(prev[store]) ? (prev[store] as unknown as AnyRecord[]) : [];
        const isCreate = sourceIndex === null || sourceIndex === undefined;
        const nextList = isCreate
          ? [record, ...list]
          : list.map((item, idx) => (idx === sourceIndex ? record : item));
        return {
          ...prev,
          [store]: nextList,
        } as EduPulseDb;
      }),
  };
}

export interface DeleteRecordPayload {
  store: CollectionKey;
  sourceIndex: number;
}

export function useDeleteRecordMutation(onStorageError?: StorageErrorHandler) {
  const updateDb = useUpdateDbMutation(onStorageError);
  return {
    ...updateDb,
    deleteRecord: ({ store, sourceIndex }: DeleteRecordPayload) =>
      updateDb.mutate((prev) => {
        const list = Array.isArray(prev[store]) ? (prev[store] as unknown as AnyRecord[]) : [];
        return {
          ...prev,
          [store]: list.filter((_, idx) => idx !== sourceIndex),
        } as EduPulseDb;
      }),
  };
}

export interface SaveSettingsPayload {
  settings: SchoolSettings;
  auditEntry: SettingsAuditEntry;
}

export function useSaveSettingsMutation(onStorageError?: StorageErrorHandler) {
  const updateDb = useUpdateDbMutation(onStorageError);
  return {
    ...updateDb,
    saveSettings: ({ settings, auditEntry }: SaveSettingsPayload) =>
      updateDb.mutate((prev) => {
        const existingResults = Array.isArray(prev.results) ? prev.results : [];
        const updatedResults = existingResults.map((row) => {
          const total = safeNumber(row?.total, safeNumber(row?.ca, 0) + safeNumber(row?.exam, 0));
          const nextGrade = computeGrade(total, settings.academic.thresholds);
          return { ...row, total, grade: nextGrade };
        });

        const existingAudit = Array.isArray(prev.settingsAudit) ? prev.settingsAudit : [];
        return {
          ...prev,
          results: updatedResults,
          settings,
          settingsAudit: [auditEntry, ...existingAudit].slice(0, MAX_SETTINGS_AUDIT),
        };
      }),
  };
}

export function useSaveSnapshotMutation(onStorageError?: StorageErrorHandler) {
  const updateDb = useUpdateDbMutation(onStorageError);
  return {
    ...updateDb,
    saveSnapshot: (snapshot: ReportSnapshot) =>
      updateDb.mutate((prev) => {
        const existing = Array.isArray(prev.reportSnapshots) ? prev.reportSnapshots : [];
        return {
          ...prev,
          reportSnapshots: [snapshot, ...existing].slice(0, MAX_REPORT_SNAPSHOTS),
        };
      }),
  };
}

export function useDeleteSnapshotMutation(onStorageError?: StorageErrorHandler) {
  const updateDb = useUpdateDbMutation(onStorageError);
  return {
    ...updateDb,
    deleteSnapshot: (snapshotId: string) =>
      updateDb.mutate((prev) => ({
        ...prev,
        reportSnapshots: (Array.isArray(prev.reportSnapshots) ? prev.reportSnapshots : []).filter(
          (s) => s.id !== snapshotId,
        ),
      })),
  };
}

export function useResetDemoMutation(onStorageError?: StorageErrorHandler) {
  const updateDb = useUpdateDbMutation(onStorageError);
  return {
    ...updateDb,
    resetDemo: () => updateDb.mutate(() => createSeedDb()),
  };
}

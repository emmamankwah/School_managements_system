import React from 'react';
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { DEFAULT_SETTINGS, STORAGE_KEY, createSeedDb } from '../../src/data';
import {
  DB_QUERY_KEY,
  createAppQueryClient,
  useDeleteRecordMutation,
  useDeleteSnapshotMutation,
  useResetDemoMutation,
  useSaveRecordMutation,
  useSaveSettingsMutation,
  useSaveSnapshotMutation,
  useSchoolDbQuery,
} from '../../src/queries';
import type { EduPulseDb, ReportSnapshot, SchoolSettings } from '../../src/types';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function createWrapper() {
  const queryClient = createAppQueryClient();
  const Wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, Wrapper };
}

describe('TanStack Query school DB hooks', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    Object.defineProperty(window, 'localStorage', {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    memoryStorage.clear();
  });

  it('hydrates initial DB from localStorage via useSchoolDbQuery', () => {
    const custom = createSeedDb();
    custom.settings.profile.schoolName = 'Kumasi Heights School';
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useSchoolDbQuery(), { wrapper: Wrapper });

    expect(result.current.data.settings.profile.schoolName).toBe('Kumasi Heights School');
    expect(result.current.data.students.length).toBe(custom.students.length);
  });

  it('optimistically creates, updates, and deletes records while persisting to localStorage', async () => {
    const { queryClient, Wrapper } = createWrapper();
    const { result } = renderHook(
      () => ({
        query: useSchoolDbQuery(),
        save: useSaveRecordMutation(),
        del: useDeleteRecordMutation(),
      }),
      { wrapper: Wrapper },
    );

    const initialCount = result.current.query.data.students.length;

    // Create new student
    act(() => {
      result.current.save.saveRecord({
        store: 'students',
        sourceIndex: null,
        record: {
          id: 'EP-NEW-1',
          name: 'Kwaku Mensah',
          class: 'JHS 1',
          guardian: 'Kojo Mensah',
          phone: '024 111 2222',
          attendance: '97%',
          status: 'Active',
        },
      });
    });

    await waitFor(() => {
      expect(result.current.query.data.students.length).toBe(initialCount + 1);
    });
    expect(result.current.query.data.students[0].id).toBe('EP-NEW-1');

    // Update student at index 0
    act(() => {
      result.current.save.saveRecord({
        store: 'students',
        sourceIndex: 0,
        record: {
          ...result.current.query.data.students[0],
          name: 'Kwaku Mensah Updated',
        },
      });
    });

    await waitFor(() => {
      expect(result.current.query.data.students[0].name).toBe('Kwaku Mensah Updated');
    });

    const persistedAfterUpdate = JSON.parse(
      window.localStorage.getItem(STORAGE_KEY) || '{}',
    ) as EduPulseDb;
    expect(persistedAfterUpdate.students[0].name).toBe('Kwaku Mensah Updated');

    // Delete student at index 0
    act(() => {
      result.current.del.deleteRecord({ store: 'students', sourceIndex: 0 });
    });

    await waitFor(() => {
      expect(result.current.query.data.students.length).toBe(initialCount);
    });
    const cached = queryClient.getQueryData<EduPulseDb>(DB_QUERY_KEY);
    expect(cached?.students.some((s) => s.id === 'EP-NEW-1')).toBe(false);
  });

  it('persists settings, re-grades existing results, and prepends audit entry via useSaveSettingsMutation', async () => {
    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () => ({
        query: useSchoolDbQuery(),
        saveSettings: useSaveSettingsMutation(),
      }),
      { wrapper: Wrapper },
    );

    // Seed has Abena Owusu with total=78, grade='B' (default A>=80)
    const abenaBefore = result.current.query.data.results.find((r) => r.name === 'Abena Owusu');
    expect(abenaBefore?.grade).toBe('B');

    const nextSettings: SchoolSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    nextSettings.profile.schoolName = 'Accra Ridge Academy';
    nextSettings.academic.thresholds.A = 75;

    act(() => {
      result.current.saveSettings.saveSettings({
        settings: nextSettings,
        auditEntry: {
          id: 'AUD-TEST-1',
          timestamp: '2026-12-01T10:00:00.000Z',
          actor: 'Dr. Ama Ofori',
          role: 'Headmaster',
          summary: 'Updated 2 settings · Re-graded 1 results',
          changes: [{ field: 'Grade A Threshold', from: '80', to: '75' }],
        },
      });
    });

    await waitFor(() => {
      expect(result.current.query.data.settings.profile.schoolName).toBe('Accra Ridge Academy');
    });

    const abenaAfter = result.current.query.data.results.find((r) => r.name === 'Abena Owusu');
    expect(abenaAfter?.grade).toBe('A');
    expect(result.current.query.data.settingsAudit[0].id).toBe('AUD-TEST-1');

    const persisted = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') as EduPulseDb;
    expect(persisted.settings.profile.schoolName).toBe('Accra Ridge Academy');
    expect(persisted.results.find((r) => r.name === 'Abena Owusu')?.grade).toBe('A');
  });

  it('saves/deletes report snapshots and resets demo data cleanly', async () => {
    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () => ({
        query: useSchoolDbQuery(),
        saveSnap: useSaveSnapshotMutation(),
        delSnap: useDeleteSnapshotMutation(),
        resetDemo: useResetDemoMutation(),
      }),
      { wrapper: Wrapper },
    );

    const snapshot: ReportSnapshot = {
      id: 'SNAP-TEST-1',
      title: 'Finance · Term 1',
      tab: 'finance',
      tabLabel: 'Finance & Fees',
      createdAt: '2026-12-01T12:00:00.000Z',
      createdByRole: 'Headmaster',
      filterSummary: 'Term: Term 1',
      rowCount: 6,
      filters: { search: '', term: 'Term 1', cls: 'All', status: 'All' },
      kpis: [{ label: 'Collection rate', value: '73.1%' }],
    };

    act(() => {
      result.current.saveSnap.saveSnapshot(snapshot);
    });
    await waitFor(() => {
      expect(result.current.query.data.reportSnapshots).toHaveLength(1);
    });

    act(() => {
      result.current.delSnap.deleteSnapshot('SNAP-TEST-1');
    });
    await waitFor(() => {
      expect(result.current.query.data.reportSnapshots).toHaveLength(0);
    });

    // Save snapshot again then reset demo
    act(() => {
      result.current.saveSnap.saveSnapshot(snapshot);
    });
    await waitFor(() => {
      expect(result.current.query.data.reportSnapshots).toHaveLength(1);
    });

    act(() => {
      result.current.resetDemo.resetDemo();
    });
    await waitFor(() => {
      expect(result.current.query.data.reportSnapshots).toHaveLength(0);
    });
    expect(result.current.query.data.settings.profile.schoolName).toBe(
      DEFAULT_SETTINGS.profile.schoolName,
    );
  });

  it('keeps query cache intact and invokes onStorageError on EVERY repeated QuotaExceededError', async () => {
    const onStorageError = vi.fn();
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(
      () => ({
        query: useSchoolDbQuery(),
        saveSnap: useSaveSnapshotMutation(onStorageError),
        saveSettings: useSaveSettingsMutation(onStorageError),
      }),
      { wrapper: Wrapper },
    );

    const snap: ReportSnapshot = {
      id: 'SNAP-QUOTA-1',
      title: 'Quota Snapshot',
      tab: 'executive',
      tabLabel: 'Executive Summary',
      createdAt: '2026-12-01T12:00:00.000Z',
      createdByRole: 'Headmaster',
      filterSummary: 'Default filters',
      rowCount: 4,
      filters: { search: '', term: 'All', cls: 'All', status: 'All' },
      kpis: [],
    };

    // 1st failed write
    act(() => {
      result.current.saveSnap.saveSnapshot(snap);
    });
    await waitFor(() => {
      expect(onStorageError).toHaveBeenCalledTimes(1);
    });
    expect(onStorageError.mock.calls[0][0].reason).toBe('QuotaExceededError');
    expect(result.current.query.data.reportSnapshots).toHaveLength(1);

    // 2nd failed write must ALSO invoke onStorageError!
    const nextSettings: SchoolSettings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    nextSettings.profile.motto = 'Updated Under Quota Pressure';
    act(() => {
      result.current.saveSettings.saveSettings({
        settings: nextSettings,
        auditEntry: {
          id: 'AUD-Q-1',
          timestamp: '2026-12-01T12:05:00.000Z',
          actor: 'Dr. Ama Ofori',
          role: 'Headmaster',
          summary: 'Updated motto',
          changes: [],
        },
      });
    });

    await waitFor(() => {
      expect(onStorageError).toHaveBeenCalledTimes(2);
    });
    expect(onStorageError.mock.calls[1][0].reason).toBe('QuotaExceededError');
    expect(result.current.query.data.settings.profile.motto).toBe('Updated Under Quota Pressure');
  });
});

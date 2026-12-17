import { STORAGE_KEY, hydrateDb } from './data';
import { safeStorageRead, safeStorageWrite } from './utils';
import type { EduPulseDb, StorageWriteResult } from './types';

export interface SchoolStorageRepository {
  loadDb(): EduPulseDb;
  persistDb(db: EduPulseDb): StorageWriteResult;
}

export const storageRepo: SchoolStorageRepository = {
  loadDb(): EduPulseDb {
    const read = safeStorageRead(STORAGE_KEY);
    return hydrateDb(read.ok ? read.value : null);
  },

  persistDb(db: EduPulseDb): StorageWriteResult {
    return safeStorageWrite(STORAGE_KEY, db);
  },
};

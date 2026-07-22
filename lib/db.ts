// ---------------------------------------------------------------------------
// Persistence: Dexie / IndexedDB (implementation plan §6, §10)
//
// IndexedDB only -- drills carry PNG thumbnails that blow past localStorage
// limits fast. Records are full DrillRecord = Drill + thumbnail.
// ---------------------------------------------------------------------------

import Dexie, { type Table } from "dexie";
import type { Drill, DrillRecord } from "./types";

class DrillLabDB extends Dexie {
  drills!: Table<DrillRecord, string>;

  constructor() {
    super("drill-lab");
    this.version(1).stores({ drills: "id, name, updatedAt" });
  }
}

let _db: DrillLabDB | null = null;
function db(): DrillLabDB {
  if (!_db) _db = new DrillLabDB();
  return _db;
}

/** Save a drill, preserving createdAt and bumping updatedAt. Returns the stored record. */
export async function saveDrill(drill: Drill, thumbnail?: string): Promise<DrillRecord> {
  const existing = await db().drills.get(drill.id);
  const record: DrillRecord = {
    ...drill,
    createdAt: existing?.createdAt ?? drill.createdAt,
    updatedAt: Date.now(),
    thumbnail: thumbnail ?? existing?.thumbnail,
  };
  await db().drills.put(record);
  return record;
}

export async function getDrill(id: string): Promise<DrillRecord | undefined> {
  return db().drills.get(id);
}

export async function listDrills(): Promise<DrillRecord[]> {
  const all = await db().drills.toArray();
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteDrill(id: string): Promise<void> {
  await db().drills.delete(id);
}

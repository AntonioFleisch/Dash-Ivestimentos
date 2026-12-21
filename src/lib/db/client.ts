import "server-only";
import { createDb, type Db } from "./create";

export type { Db } from "./create";

let db: Db | undefined;

export function getDb(): Db {
  if (db) return db;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não configurada");
  db = createDb(url);
  return db;
}

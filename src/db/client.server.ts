import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

let instance: ReturnType<typeof create> | undefined;

function create() {
	const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
	return drizzle(pool, { schema });
}

// Created on first use so that importing this module never reads DATABASE_URL.
export const db = new Proxy({} as ReturnType<typeof create>, {
	get(_target, prop) {
		instance ??= create();
		return Reflect.get(instance, prop);
	},
});

export type Database = typeof db;

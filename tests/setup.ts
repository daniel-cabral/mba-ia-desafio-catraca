import { sql } from "drizzle-orm";
import { beforeAll, beforeEach } from "vitest";
import { migrate } from "../scripts/migrate";
import { db } from "../src/db/client.server";

// Idempotent, and files run sequentially (see vitest.config.ts).
beforeAll(async () => {
	await migrate(db);
});

beforeEach(async () => {
	const { rows } = await db.execute<{ tablename: string }>(
		sql`select tablename from pg_tables where schemaname = 'public'`,
	);
	if (rows.length === 0) return;
	const names = rows.map((row) => `"${row.tablename}"`).join(", ");
	await db.execute(sql.raw(`truncate table ${names} restart identity cascade`));
});

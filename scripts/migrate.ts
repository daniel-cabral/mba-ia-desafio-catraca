import { fileURLToPath } from "node:url";
import { migrate as drizzleMigrate } from "drizzle-orm/node-postgres/migrator";
import type { Database } from "../src/db/client.server";

export async function migrate(database: Database): Promise<void> {
	await drizzleMigrate(database, { migrationsFolder: "./drizzle" });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	try {
		const { db } = await import("../src/db/client.server");
		await migrate(db);
		process.exit(0);
	} catch (error) {
		console.error(error);
		process.exit(1);
	}
}

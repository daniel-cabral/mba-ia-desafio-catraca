import { fileURLToPath } from "node:url";
import type { Database } from "../src/db/client.server";
import { partnerKeys, users } from "../src/db/schema";
import { newId } from "../src/domain/ids";
import { hashPassword } from "../src/domain/passwords.server";

const SEED_USERS = [
	{
		name: "Organizador A",
		email: "organizador.a@catraca.test",
		password: "organizador-a",
		role: "organizer",
	},
	{
		name: "Organizador B",
		email: "organizador.b@catraca.test",
		password: "organizador-b",
		role: "organizer",
	},
	{
		name: "Participante",
		email: "participante@catraca.test",
		password: "participante-1",
		role: "participant",
	},
] as const;

const PARTNER_KEY = "pk_test_catraca_parceiro";

export async function seed(database: Database): Promise<void> {
	for (const { password, ...account } of SEED_USERS) {
		const passwordHash = await hashPassword(password);
		await database
			.insert(users)
			.values({ id: newId("usr"), ...account, passwordHash })
			.onConflictDoUpdate({
				target: users.email,
				set: { ...account, passwordHash },
			});
	}
	await database
		.insert(partnerKeys)
		.values({ id: newId("pk"), name: "Parceiro de teste", key: PARTNER_KEY })
		.onConflictDoUpdate({
			target: partnerKeys.key,
			set: { name: "Parceiro de teste" },
		});
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	try {
		const { db } = await import("../src/db/client.server");
		await seed(db);
		process.exit(0);
	} catch (error) {
		console.error(error);
		process.exit(1);
	}
}

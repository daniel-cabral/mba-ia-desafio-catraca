import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
import { seed } from "../scripts/seed";
import { db } from "../src/db/client.server";
import { partnerKeys, users } from "../src/db/schema";
import { login } from "../src/domain/auth.server";

it("running the seed twice leaves 2 organizers, 1 participant and 1 partner key", async () => {
	await seed(db);
	await seed(db);

	expect(await db.select().from(users).where(eq(users.role, "organizer"))).toHaveLength(2);
	expect(await db.select().from(users).where(eq(users.role, "participant"))).toHaveLength(1);
	expect(await db.select().from(partnerKeys)).toHaveLength(1);
	expect(await login("organizador.a@catraca.test", "organizador-a")).toMatchObject({
		ok: true,
		user: { email: "organizador.a@catraca.test", role: "organizer" },
	});
});

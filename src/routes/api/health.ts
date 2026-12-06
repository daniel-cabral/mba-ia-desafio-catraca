import { createFileRoute } from "@tanstack/react-router";
import { sql } from "drizzle-orm";

export const Route = createFileRoute("/api/health")({
	server: {
		handlers: {
			GET: async () => {
				const { db } = await import("#/db/client.server");
				await db.execute(sql`select 1`);
				return Response.json({ status: "ok" });
			},
		},
	},
});

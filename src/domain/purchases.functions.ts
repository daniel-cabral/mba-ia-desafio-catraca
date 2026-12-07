import { createServerFn } from "@tanstack/react-start";
import { listEventsOnSale } from "./purchases.server";

export const listEventsOnSaleFn = createServerFn({ method: "GET" }).handler(
	async () => listEventsOnSale(),
);

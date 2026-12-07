import { resolveDueTickets } from "../src/domain/tickets.server";

const TICK_MS = 250;
let running = true;

process.once("SIGTERM", () => {
	running = false;
});

// The next tick is scheduled only after the previous one finished, so a slow
// database never stacks overlapping resolutions.
function schedule(): void {
	setTimeout(async () => {
		try {
			await resolveDueTickets();
		} catch (error) {
			console.error("worker: resolveDueTickets failed", error);
		}
		if (running) schedule();
		else process.exit(0);
	}, TICK_MS);
}

schedule();

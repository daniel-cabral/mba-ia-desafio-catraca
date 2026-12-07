import type { GatewayOutcome } from "./purchases.server";

export function isValidCardNumber(cardNumber: string): boolean {
	return /^\d{16}$/.test(cardNumber);
}

export function simulateGateway(
	cardNumber: string,
	random: () => number = Math.random,
): { outcome: GatewayOutcome; delayMs: number } {
	const final = cardNumber.slice(-4);
	const outcome: GatewayOutcome =
		final === "0001" || final === "0003" ? "approved" : "declined";
	const slow = final === "0003" || final === "0004";
	const delayMs = slow
		? 30000 + Math.floor(random() * 9501)
		: 2000 + Math.floor(random() * 2501);
	return { outcome, delayMs };
}

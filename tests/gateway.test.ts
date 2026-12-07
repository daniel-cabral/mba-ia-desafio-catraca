import { describe, expect, it } from "vitest";
import { isValidCardNumber, simulateGateway } from "../src/domain/gateway";

describe("simulateGateway", () => {
	it.each([
		["4000000000000001", 0, { outcome: "approved", delayMs: 2000 }],
		["4000000000000001", 0.999999, { outcome: "approved", delayMs: 4500 }],
		["4000000000000002", 0, { outcome: "declined", delayMs: 2000 }],
		["4000000000000002", 0.999999, { outcome: "declined", delayMs: 4500 }],
		["4000000000000003", 0, { outcome: "approved", delayMs: 30000 }],
		["4000000000000003", 0.999999, { outcome: "approved", delayMs: 39500 }],
		["4000000000000004", 0, { outcome: "declined", delayMs: 30000 }],
		["4000000000000004", 0.999999, { outcome: "declined", delayMs: 39500 }],
		["4000000000009999", 0, { outcome: "declined", delayMs: 2000 }],
		["4000000000009999", 0.999999, { outcome: "declined", delayMs: 4500 }],
	])("card %s with random %s", (cardNumber, random, expected) => {
		expect(simulateGateway(cardNumber, () => random)).toEqual(expected);
	});
});

describe("isValidCardNumber", () => {
	it.each([
		["4000000000000001", true],
		["123", false],
		["4000 0000 0000 0001", false],
		["400000000000000", false],
		["40000000000000001", false],
		["400000000000000a", false],
		["", false],
	])("%s is valid: %s", (cardNumber, valid) => {
		expect(isValidCardNumber(cardNumber)).toBe(valid);
	});
});

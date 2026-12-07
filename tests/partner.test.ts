import { describe, expect, it } from "vitest";
import { toIsoWithOffset } from "../src/lib/format";

describe("toIsoWithOffset", () => {
	it("formats in America/Sao_Paulo with the fixed -03:00 offset and no milliseconds", () => {
		expect(toIsoWithOffset(new Date("2026-12-06T00:00:00.000Z"))).toBe(
			"2026-12-05T21:00:00-03:00",
		);
		expect(toIsoWithOffset(new Date("2026-01-01T02:30:05.000Z"))).toBe(
			"2025-12-31T23:30:05-03:00",
		);
	});
});

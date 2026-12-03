import { describe, expect, it } from "vitest";
import { arrivalHint, greetingFor, welcomeLine } from "@/features/attendance/utils/clock-card";
import { istInstant } from "@/features/attendance/utils/ist";

const at = (time: string) => istInstant("2026-12-10", time);

describe("greetingFor", () => {
    it.each([
        ["00:05", "Good morning"],
        ["11:59", "Good morning"],
        ["12:00", "Good afternoon"],
        ["16:59", "Good afternoon"],
        ["17:00", "Good evening"],
        ["23:30", "Good evening"],
    ])("%s is %s (by the IST clock)", (time, greeting) => {
        expect(greetingFor(at(time))).toBe(greeting);
    });
});

describe("arrivalHint", () => {
    it("is on time up to the end of the grace period", () => {
        expect(arrivalHint(at("08:00"))).toEqual({ tone: "ok", text: "On time" });
        expect(arrivalHint(at("09:45"))).toEqual({ tone: "ok", text: "On time" });
    });

    it("counts lateness from the shift start once the grace period is over", () => {
        expect(arrivalHint(at("09:46"))).toEqual({ tone: "late", text: "Late by 16 min" });
        expect(arrivalHint(at("11:00"))).toEqual({ tone: "late", text: "Late by 1 h 30 min" });
    });
});

describe("welcomeLine", () => {
    it("changes with the state of the day", () => {
        expect(welcomeLine({ clockedIn: false, hasPunches: false })).toMatch(/clocking in/);
        expect(welcomeLine({ clockedIn: true, hasPunches: true })).toMatch(/great day/);
        expect(welcomeLine({ clockedIn: false, hasPunches: true })).toMatch(/Welcome back/);
    });
});

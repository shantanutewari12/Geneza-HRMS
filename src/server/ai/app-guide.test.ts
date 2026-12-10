import { describe, expect, it } from "vitest";
import { buildUnknownTopicGuide, matchAppGuide } from "@/server/ai/app-guide";

describe("matchAppGuide", () => {
    it("guides payslip questions to My payslips", () => {
        const reply = matchAppGuide("could you pls give me the salary slip of mine");
        expect(reply).toMatch(/My payslips/i);
        expect(reply).toMatch(/\/payroll/);
    });

    it("does not hijack leave policy questions", () => {
        expect(matchAppGuide("How many casual leave days do I get?")).toBeNull();
        expect(matchAppGuide("Does unused sick leave carry forward?")).toBeNull();
    });

    it("guides attendance punch questions", () => {
        expect(matchAppGuide("Where do I punch in?")).toMatch(/My attendance/i);
    });
});

describe("buildUnknownTopicGuide", () => {
    it("lists common dashboard paths", () => {
        const reply = buildUnknownTopicGuide("something random about mars");
        expect(reply).toMatch(/My payslips/i);
        expect(reply).toMatch(/My leave/i);
        expect(reply).toMatch(/Helpdesk/i);
    });
});

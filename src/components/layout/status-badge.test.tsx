// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getStatusTone, StatusBadge } from "@/components/layout/status-badge";

describe("getStatusTone", () => {
    it("maps positive, pending, negative and neutral statuses", () => {
        expect(getStatusTone("APPROVED")).toBe("success");
        expect(getStatusTone("PUBLISHED")).toBe("success");
        expect(getStatusTone("PENDING")).toBe("warning");
        expect(getStatusTone("SUBMITTED")).toBe("warning");
        expect(getStatusTone("REJECTED")).toBe("danger");
        expect(getStatusTone("DRAFT")).toBe("neutral");
    });

    it("is case-insensitive and defaults to neutral for unknown values", () => {
        expect(getStatusTone("approved")).toBe("success");
        expect(getStatusTone("something_new")).toBe("neutral");
    });
});

describe("StatusBadge", () => {
    it("renders a humanised label", () => {
        render(<StatusBadge status="IN_PROGRESS" />);
        expect(screen.getByText("In progress")).toBeInTheDocument();
    });
});

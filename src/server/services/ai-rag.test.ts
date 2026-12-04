import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { usersTable } from "@/drizzle/schemas";
import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { CHUNK_OVERLAP_CHARS } from "@/features/ai-assistant/constants";
import { ForbiddenError } from "@/lib/errors";
import { chunkPolicyText } from "@/server/ai/chunk";
import { AI_SYSTEM_RULES, assembleAiPrompt } from "@/server/ai/prompt";
import { mockEmbedText } from "@/server/ai/providers/mock";
import { setAiProvidersForTests } from "@/server/ai/providers";
import { createMockEmbeddingProvider, createMockLlmProvider } from "@/server/ai/providers/mock";
import { retrievePolicyChunks } from "@/server/ai/retrieve";
import { db } from "@/server/database/client";
import {
    insertAiPolicyChunks,
    insertAiPolicyDocument,
} from "@/server/database/data-store/ai-rag";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import { askAiAssistant } from "@/server/services/ai-assistant";
import {
    listAiPolicyDocumentsForManage,
    uploadAiPolicyDocument,
} from "@/server/services/ai-documents";
import { createLocalStorage, setLocalStorageForTests } from "@/server/storage/local-storage";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

let fx: OrgFixture;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
    setAiProvidersForTests({
        embedding: createMockEmbeddingProvider(),
        llm: createMockLlmProvider(),
        isMock: true,
    });
    const dir = mkdtempSync(path.join(tmpdir(), "hrms-ai-"));
    setLocalStorageForTests(createLocalStorage(dir));
});

type Roles = Parameters<typeof actorFor>[1];

async function person(overrides: Parameters<typeof addEmployee>[1] = {}, roles: Roles = ["EMPLOYEE"]) {
    const { employee } = await addEmployee(fx, overrides);
    const [user] = await db
        .insert(usersTable)
        .values({ email: employee.workEmail, name: employee.firstName, passwordHash: "not-a-real-hash" })
        .returning();
    const linked = (await updateEmployeeRow(employee.id, {
        userId: user!.id,
        status: "ACTIVE",
    }))!;
    return { employee: linked, actor: actorFor(linked, roles), user: user! };
}

async function seedIndexedCorpus(uploadedByUserId: string) {
    const leaveBody = [
        "LEAVE POLICY",
        "Casual leave: Employees are entitled to 12 days of casual leave per calendar year.",
        "Sick leave: Employees are entitled to 10 days of sick leave per calendar year.",
    ].join("\n\n");

    const doc = await insertAiPolicyDocument({
        title: "Leave policy (snippet)",
        description: "Test corpus",
        fileKey: `ai-policies/test/${crypto.randomUUID()}.txt`,
        fileName: "leave.txt",
        fileSize: leaveBody.length,
        contentType: "text/plain",
        status: "INDEXED",
        chunkCount: 1,
        uploadedByUserId,
        indexedAt: new Date(),
    });

    const chunks = chunkPolicyText(leaveBody);
    await insertAiPolicyChunks(
        chunks.map((chunk) => ({
            documentId: doc.id,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            heading: chunk.heading,
            tokenEstimate: chunk.tokenEstimate,
            embedding: mockEmbedText(chunk.content),
        })),
    );
    return doc;
}

describe("chunkPolicyText", () => {
    it("splits long text with overlap", () => {
        const text = Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1} about leave entitlements and holidays.`).join(
            "\n\n",
        );
        const chunks = chunkPolicyText(text, { targetChars: 200, overlapChars: CHUNK_OVERLAP_CHARS });
        expect(chunks.length).toBeGreaterThan(1);
        const first = chunks[0]!.content;
        const second = chunks[1]!.content;
        // Overlap: end of first should share content with start of second.
        const tail = first.slice(-Math.min(40, first.length));
        expect(second.includes(tail.slice(0, 20)) || first.includes(second.slice(0, 20))).toBe(true);
    });
});

describe("assembleAiPrompt", () => {
    it("includes instruction to not invent policies", () => {
        const messages = assembleAiPrompt({
            question: "How many leave days?",
            chunks: [],
            history: [],
        });
        expect(messages[0]?.role).toBe("system");
        expect(messages[0]?.content).toContain("Do not invent");
        expect(AI_SYSTEM_RULES).toMatch(/do not invent/i);
        expect(messages[0]?.content).toMatch(/no policy context/i);
    });
});

describe("retrievePolicyChunks", () => {
    it("returns a relevant chunk for a known seeded corpus", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        await seedIndexedCorpus(hr.user.id);

        const hits = await retrievePolicyChunks({ question: "How many casual leave days do employees get?" });
        expect(hits.length).toBeGreaterThan(0);
        expect(hits[0]?.content.toLowerCase()).toMatch(/casual leave/);
        expect(hits[0]?.title).toContain("Leave");
    });
});

describe("askAiAssistant", () => {
    it("refuses to invent policy when the corpus is empty", async () => {
        const worker = await person({ firstName: "Wes" });
        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "What is our secret sabbatical policy?" },
        });
        expect(result.assistantMessage.content.toLowerCase()).toMatch(/do not have enough|will not invent/);
        expect(result.citations).toEqual([]);
    });

    it("returns citation metadata when context exists", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        await seedIndexedCorpus(hr.user.id);

        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "How many casual leave days am I entitled to?" },
        });
        expect(result.citations.length).toBeGreaterThan(0);
        expect(result.citations[0]?.title).toContain("Leave");
        expect(result.assistantMessage.citations?.length).toBeGreaterThan(0);
        expect(result.assistantMessage.content).toMatch(/casual leave|stub ai|indexed/i);
    });
});

describe("ai document permissions", () => {
    it("denies employees from managing documents and allows HR", async () => {
        const worker = await person({ firstName: "Wes" });
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);

        await expect(listAiPolicyDocumentsForManage({ actor: worker.actor, filter: {} })).rejects.toBeInstanceOf(
            ForbiddenError,
        );

        const listed = await listAiPolicyDocumentsForManage({ actor: hr.actor, filter: {} });
        expect(listed.items).toEqual([]);

        const body = Buffer.from("HOLIDAY POLICY\n\nGeneza observes public holidays on the company calendar.", "utf8");
        const uploaded = await uploadAiPolicyDocument({
            actor: hr.actor,
            input: {
                title: "Holiday policy",
                description: null,
                fileName: "holiday.txt",
                contentType: "text/plain",
                fileBase64: body.toString("base64"),
            },
        });
        expect(uploaded.status).toBe("INDEXED");
        expect(uploaded.chunkCount).toBeGreaterThan(0);
    });
});

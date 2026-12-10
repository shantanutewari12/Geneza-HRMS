import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDatabase } from "@tests/helpers/test-db";

vi.mock("@/server/database/client", async () => {
    const { createTestDatabase } = await import("@tests/helpers/test-db");
    return { db: await createTestDatabase() };
});

import { usersTable } from "@/drizzle/schemas";
import { actorFor, addEmployee, createOrgFixture, type OrgFixture } from "@tests/helpers/org-fixtures";
import { CHUNK_OVERLAP_CHARS } from "@/features/ai-assistant/constants";
import { AppError, ForbiddenError } from "@/lib/errors";
import { chunkPolicyText } from "@/server/ai/chunk";
import { AI_SYSTEM_RULES, assembleAiPrompt } from "@/server/ai/prompt";
import { createExtractiveLlmProvider } from "@/server/ai/providers/extractive";
import { mockEmbedText } from "@/server/ai/providers/mock";
import { setAiProvidersForTests } from "@/server/ai/providers";
import { createMockEmbeddingProvider, createMockLlmProvider } from "@/server/ai/providers/mock";
import {
    createUnavailableLlmProvider,
    HF_BILLING_NOTICE,
    HF_PROVIDER_FAILED_MESSAGE,
    HF_TOKEN_MISSING_MESSAGE,
} from "@/server/ai/providers/unavailable";
import { retrievePolicyChunks } from "@/server/ai/retrieve";
import { db } from "@/server/database/client";
import { insertAiPolicyChunks, insertAiPolicyDocument } from "@/server/database/data-store/ai-rag";
import { updateEmployeeRow } from "@/server/database/data-store/employees";
import { askAiAssistant } from "@/server/services/ai-assistant";
import { listAiPolicyDocumentsForManage, uploadAiPolicyDocument } from "@/server/services/ai-documents";
import { createLocalStorage, setLocalStorageForTests } from "@/server/storage/local-storage";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ChatMessage, LlmProvider } from "@/server/ai/providers/types";

let fx: OrgFixture;

beforeEach(async () => {
    await resetTestDatabase(db);
    fx = await createOrgFixture();
    setAiProvidersForTests({
        embedding: createMockEmbeddingProvider(),
        llm: createMockLlmProvider(),
        isMock: true,
        llmAvailable: true,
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

function failingLlmProvider(): LlmProvider {
    return {
        name: "failing",
        async complete(_messages: ChatMessage[]) {
            throw new Error("upstream boom");
        },
    };
}

describe("chunkPolicyText", () => {
    it("splits long text with overlap", () => {
        const text = Array.from(
            { length: 40 },
            (_, i) => `Paragraph ${i + 1} about leave entitlements and holidays.`,
        ).join("\n\n");
        const chunks = chunkPolicyText(text, { targetChars: 200, overlapChars: CHUNK_OVERLAP_CHARS });
        expect(chunks.length).toBeGreaterThan(1);
        const first = chunks[0]!.content;
        const second = chunks[1]!.content;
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

    it("drops unrelated queries below the similarity floor", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        await seedIndexedCorpus(hr.user.id);

        const hits = await retrievePolicyChunks({
            question: "zzzzzyyyyx unrelated quantum flute calibration xyzzy",
        });
        expect(hits).toEqual([]);
    });
});

describe("askAiAssistant", () => {
    it("answers greetings without retrieving policy citations", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        await seedIndexedCorpus(hr.user.id);

        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "hey" },
        });
        expect(result.assistantMessage.content).toMatch(/Geneza AI/i);
        expect(result.citations).toEqual([]);
        expect(result.assistantMessage.content).not.toMatch(/casual leave/i);
        expect(result.assistantMessage.content).not.toMatch(/Stub AI/i);
    });

    it("refuses to invent policy when the corpus is empty", async () => {
        const worker = await person({ firstName: "Wes" });
        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "What is our secret sabbatical policy?" },
        });
        expect(result.assistantMessage.content.toLowerCase()).toMatch(
            /couldn’t pull a direct answer|could not pull a direct answer|indexed hr policies/,
        );
        expect(result.assistantMessage.content).toMatch(/My payslips|My leave/i);
        expect(result.citations).toEqual([]);
    });

    it("returns citation metadata for a relevant policy question", async () => {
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
        expect(result.assistantMessage.content).toMatch(/casual leave/i);
        expect(result.assistantMessage.content).not.toMatch(/Stub AI|HF_API_TOKEN/i);
    });

    it("refuses irrelevant questions when nothing scores above the retrieval floor", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        await seedIndexedCorpus(hr.user.id);

        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "zzzzzyyyyx unrelated quantum flute calibration xyzzy" },
        });
        expect(result.citations).toEqual([]);
        expect(result.assistantMessage.content.toLowerCase()).toMatch(
            /couldn’t pull a direct answer|could not pull a direct answer|indexed hr policies/,
        );
        expect(result.assistantMessage.content).toMatch(/My payslips|My leave/i);
    });

    it("points payslip questions to the dashboard instead of inventing numbers", async () => {
        const worker = await person({ firstName: "Wes" });
        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "can you give me my salary slip?" },
        });
        expect(result.citations).toEqual([]);
        expect(result.assistantMessage.content).toMatch(/My payslips/i);
        expect(result.assistantMessage.content).toMatch(/\/payroll/);
    });

    it("shows a clear configuration message when HF_API_TOKEN is missing", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        await seedIndexedCorpus(hr.user.id);

        setAiProvidersForTests({
            embedding: createMockEmbeddingProvider(),
            llm: createUnavailableLlmProvider(),
            isMock: true,
            llmAvailable: false,
        });

        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "How many casual leave days am I entitled to?" },
        });
        expect(result.assistantMessage.content).toBe(HF_TOKEN_MISSING_MESSAGE);
        expect(result.citations).toEqual([]);
        expect(result.llmAvailable).toBe(false);
    });

    it("surfaces a clear error when the model API fails", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        await seedIndexedCorpus(hr.user.id);

        setAiProvidersForTests({
            embedding: createMockEmbeddingProvider(),
            llm: failingLlmProvider(),
            isMock: false,
            llmAvailable: true,
        });

        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "How many casual leave days am I entitled to?" },
        });
        expect(result.assistantMessage.content).toBe(HF_PROVIDER_FAILED_MESSAGE);
        expect(result.citations.length).toBeGreaterThan(0);
    });

    it("falls back to extractive grounded text when the provider returns a billing/credits error", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        await seedIndexedCorpus(hr.user.id);

        setAiProvidersForTests({
            embedding: createMockEmbeddingProvider(),
            llm: {
                name: "billing-fail",
                async complete() {
                    throw new AppError(
                        "INTERNAL",
                        `${HF_PROVIDER_FAILED_MESSAGE} (402: Purchase pre-paid credits to continue using Inference Providers.)`,
                    );
                },
            },
            isMock: false,
            llmAvailable: true,
        });

        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "How many casual leave days am I entitled to?" },
        });
        expect(result.assistantMessage.content).toContain(HF_BILLING_NOTICE);
        expect(result.assistantMessage.content.toLowerCase()).toMatch(/casual leave/);
        expect(result.citations.length).toBeGreaterThan(0);
    });

    it("can answer with the extractive provider from indexed chunks", async () => {
        const hr = await person({ firstName: "Hera", departmentId: fx.humanResources.id }, ["EMPLOYEE", "HR"]);
        const worker = await person({ firstName: "Wes" });
        await seedIndexedCorpus(hr.user.id);

        setAiProvidersForTests({
            embedding: createMockEmbeddingProvider(),
            llm: createExtractiveLlmProvider(),
            isMock: true,
            llmAvailable: true,
        });

        const result = await askAiAssistant({
            actor: worker.actor,
            input: { question: "How many casual leave days am I entitled to?" },
        });
        expect(result.assistantMessage.content.toLowerCase()).toMatch(/casual leave/);
        expect(result.citations.length).toBeGreaterThan(0);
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

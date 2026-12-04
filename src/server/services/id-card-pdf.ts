import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { COMPANY_ID_CARD, COMPANY_ID_CARD_LOGO_PATH } from "@/features/id-card/constants";

// Resolve from the project root so Turbopack cannot rewrite pdfkit's font `__dirname` into a URL.
const require = createRequire(path.join(process.cwd(), "package.json"));
const PDFDocument = require("pdfkit");

/** Portrait card roughly matching a vertical badge aspect ratio on A4. */
const PAGE = { width: 400, height: 620, margin: 28 };
const CARD = {
    x: 24,
    y: 24,
    width: PAGE.width - 48,
    height: PAGE.height - 48,
    radius: 14,
};

export type IdCardPdfData = {
    employeeCode: string;
    fullName: string;
    genderLabel: string | null;
    bloodGroup: string | null;
    departmentName: string | null;
    designationName: string | null;
    phone: string | null;
    photoBuffer?: Buffer | null;
    photoContentType?: string | null;
};

export function buildIdCardFileName(employeeCode: string): string {
    const safeCode = employeeCode.trim().replace(/[^\w.-]+/g, "_") || "EMP";
    return `GENEZA_ID_${safeCode}.pdf`;
}

function drawRoundedRect(doc: PDFKit.PDFDocument, x: number, y: number, w: number, h: number, r: number) {
    doc.roundedRect(x, y, w, h, r).strokeColor("#333333").lineWidth(1.2).stroke();
}

function hLine(doc: PDFKit.PDFDocument, y: number, inset = 28) {
    const x1 = CARD.x + inset;
    const x2 = CARD.x + CARD.width - inset;
    doc.moveTo(x1, y).lineTo(x2, y).strokeColor("#c8c8c8").lineWidth(0.8).stroke();
}

function initials(fullName: string) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

/**
 * Builds a Geneza digital ID card PDF matching the physical sample layout.
 */
export async function generateIdCardPdf(data: IdCardPdfData): Promise<Buffer> {
    const logoPath = path.resolve(/*turbopackIgnore: true*/ process.cwd(), COMPANY_ID_CARD_LOGO_PATH);
    const hasLogo = existsSync(logoPath);

    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: [PAGE.width, PAGE.height],
            margin: PAGE.margin,
            info: {
                Title: `ID Card — ${data.fullName}`,
                Author: COMPANY_ID_CARD.legalName,
            },
        });
        const chunks: Buffer[] = [];
        doc.on("data", (chunk: Buffer) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        drawRoundedRect(doc, CARD.x, CARD.y, CARD.width, CARD.height, CARD.radius);

        let y = CARD.y + 28;
        const centerX = CARD.x + CARD.width / 2;

        if (hasLogo) {
            try {
                const logo = readFileSync(logoPath);
                const logoW = 150;
                const logoH = 48;
                doc.image(logo, centerX - logoW / 2, y, { width: logoW, height: logoH, fit: [logoW, logoH] });
                y += logoH + 10;
            } catch {
                doc.font("Helvetica-Bold").fontSize(18).fillColor("#1a8cff").text("GENEZA", CARD.x, y, {
                    width: CARD.width,
                    align: "center",
                });
                y += 28;
            }
        } else {
            doc.font("Helvetica-Bold").fontSize(18).fillColor("#1a8cff").text("GENEZA", CARD.x, y, {
                width: CARD.width,
                align: "center",
            });
            y += 28;
        }

        doc.font("Helvetica-Bold")
            .fontSize(11)
            .fillColor("#333333")
            .text(COMPANY_ID_CARD.legalName, CARD.x + 16, y, { width: CARD.width - 32, align: "center" });
        y += 28;
        hLine(doc, y);
        y += 22;

        const photoSize = 110;
        const photoX = centerX - photoSize / 2;
        if (data.photoBuffer && data.photoBuffer.byteLength > 0) {
            try {
                doc.save();
                doc.circle(centerX, y + photoSize / 2, photoSize / 2).clip();
                doc.image(data.photoBuffer, photoX, y, {
                    width: photoSize,
                    height: photoSize,
                    cover: [photoSize, photoSize],
                    align: "center",
                    valign: "center",
                });
                doc.restore();
                doc.circle(centerX, y + photoSize / 2, photoSize / 2)
                    .strokeColor("#d0d0d0")
                    .lineWidth(0.8)
                    .stroke();
            } catch {
                drawInitialsCircle(doc, centerX, y, photoSize, initials(data.fullName));
            }
        } else {
            drawInitialsCircle(doc, centerX, y, photoSize, initials(data.fullName));
        }
        y += photoSize + 16;

        doc.font("Helvetica-Bold")
            .fontSize(16)
            .fillColor("#2a2a2a")
            .text(data.fullName, CARD.x + 16, y, { width: CARD.width - 32, align: "center" });
        y += 24;
        doc.font("Helvetica-Bold")
            .fontSize(13)
            .fillColor("#333333")
            .text(data.employeeCode, CARD.x + 16, y, { width: CARD.width - 32, align: "center" });
        y += 28;

        const midX = centerX;
        const colGap = 14;
        const leftColRight = midX - colGap;
        const rightColLeft = midX + colGap;
        const leftColWidth = leftColRight - (CARD.x + 24);
        const rightColWidth = CARD.x + CARD.width - 24 - rightColLeft;

        const detailRows: Array<{ leftLabel: string; leftValue: string; rightLabel: string; rightValue: string }> = [
            {
                leftLabel: "Gender",
                leftValue: data.genderLabel || "—",
                rightLabel: "Blood Group",
                rightValue: data.bloodGroup || "—",
            },
            {
                leftLabel: "Department",
                leftValue: data.departmentName || "—",
                rightLabel: "Designation",
                rightValue: data.designationName || "—",
            },
        ];

        const gridTop = y;
        for (const row of detailRows) {
            doc.font("Helvetica").fontSize(8).fillColor("#9a9a9a");
            doc.text(row.leftLabel, CARD.x + 24, y, { width: leftColWidth, align: "right" });
            doc.text(row.rightLabel, rightColLeft, y, { width: rightColWidth, align: "left" });
            y += 12;
            doc.font("Helvetica-Bold").fontSize(10).fillColor("#2a2a2a");
            const leftH = doc.heightOfString(row.leftValue, { width: leftColWidth, align: "right" });
            const rightH = doc.heightOfString(row.rightValue, { width: rightColWidth, align: "left" });
            doc.text(row.leftValue, CARD.x + 24, y, { width: leftColWidth, align: "right" });
            doc.text(row.rightValue, rightColLeft, y, { width: rightColWidth, align: "left" });
            y += Math.max(leftH, rightH) + 14;
        }

        const gridBottom = y - 6;
        doc.moveTo(midX, gridTop).lineTo(midX, gridBottom).strokeColor("#c8c8c8").lineWidth(0.8).stroke();

        doc.font("Helvetica").fontSize(8).fillColor("#9a9a9a");
        doc.text("Contact No", CARD.x + 24, y, { width: CARD.width - 48, align: "left" });
        y += 12;
        doc.font("Helvetica-Bold").fontSize(10).fillColor("#2a2a2a");
        doc.text(data.phone || "—", CARD.x + 24, y, { width: CARD.width - 48, align: "left" });
        y += 28;

        hLine(doc, y);
        y += 14;

        doc.font("Helvetica").fontSize(7.5).fillColor("#6a6a6a");
        for (const line of COMPANY_ID_CARD.addressLines) {
            doc.text(line, CARD.x + 20, y, { width: CARD.width - 40, align: "center" });
            y += 11;
        }

        doc.end();
    });
}

function drawInitialsCircle(doc: PDFKit.PDFDocument, centerX: number, y: number, size: number, text: string) {
    const cy = y + size / 2;
    doc.circle(centerX, cy, size / 2).fillAndStroke("#e8f4ff", "#c5d9ea");
    doc.font("Helvetica-Bold")
        .fontSize(28)
        .fillColor("#1a6fb5")
        .text(text, centerX - size / 2, cy - 12, { width: size, align: "center" });
}

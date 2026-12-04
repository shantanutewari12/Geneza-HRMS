import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { COMPANY_PAYSLIP_HEADER, COMPANY_PAYSLIP_LOGO_PATH } from "@/features/payroll/constants";
import { amountInWordsInr } from "@/features/payroll/utils/amount-in-words";

// Resolve from the project root so Turbopack cannot rewrite pdfkit's font `__dirname` into a URL.
const require = createRequire(path.join(process.cwd(), "package.json"));
const PDFDocument = require("pdfkit") as typeof import("pdfkit");

const MONTH_ABBREV = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const PAGE = { width: 595.28, height: 841.89, margin: 36 };
const COL = { left: PAGE.margin, right: PAGE.width - PAGE.margin };
const CONTENT_WIDTH = COL.right - COL.left;

export type PayslipPdfAmounts = {
    currency: string;
    gross: number;
    net: number;
    basic: number;
    hra: number;
    allowances: number;
    deductions: number;
    bonus: number;
    exGratia: number;
    notes?: string | null;
};

export type PayslipPdfEmployee = {
    employeeCode: string;
    fullName: string;
    departmentName: string | null;
    designationName: string | null;
    city: string | null;
    workLocation?: string | null;
};

export type PayslipPdfPeriod = {
    year: number;
    month: number;
    label?: string;
};

export type PayslipPdfAttendance = {
    daysPaid?: number;
    daysPresent?: number;
    weekOffPaidOff?: number;
    lwpAbsent?: number;
    leaveTaken?: number;
    leaveBalance?: number;
};

export type GeneratePayslipPdfInput = {
    employee: PayslipPdfEmployee;
    period: PayslipPdfPeriod;
    amounts: PayslipPdfAmounts;
    attendance?: PayslipPdfAttendance;
    taxRegime?: string;
    pan?: string | null;
    uan?: string | null;
    pfAccount?: string | null;
    esiNumber?: string | null;
    bankDetails?: string | null;
};

function money(value: number): string {
    return new Intl.NumberFormat("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(value);
}

function round2(value: number): number {
    return Math.round(value * 100) / 100;
}

function payslipTitle(year: number, month: number): string {
    return `PaySlip for ${MONTH_ABBREV[month - 1]} - ${year}`;
}

export function buildPayslipFileName(employeeCode: string, year: number, month: number): string {
    const yyyymm = `${year}${String(month).padStart(2, "0")}`;
    const safeCode = employeeCode.trim().replace(/[^\w.-]+/g, "_") || "EMP";
    return `GENEZA_${safeCode}_${yyyymm}.pdf`;
}

function employerContributions(basic: number, deductions: number): { epf: number; eps: number } | null {
    if (!(deductions > 0)) return null;
    const wage = Math.min(Math.max(basic, 0), 15_000);
    if (wage > 0) {
        return {
            epf: round2(wage * 0.0367),
            eps: round2(wage * 0.0833),
        };
    }
    const epf = round2((deductions * 3.67) / 12);
    return { epf, eps: round2(deductions - epf) };
}

function drawHLine(doc: PDFKit.PDFDocument, y: number, x1 = COL.left, x2 = COL.right) {
    doc.moveTo(x1, y).lineTo(x2, y).strokeColor("#222222").lineWidth(0.6).stroke();
}

function drawBox(doc: PDFKit.PDFDocument, x: number, y: number, w: number, h: number) {
    doc.rect(x, y, w, h).strokeColor("#222222").lineWidth(0.6).stroke();
}

function cellText(
    doc: PDFKit.PDFDocument,
    text: string,
    x: number,
    y: number,
    w: number,
    opts: { align?: "left" | "right" | "center"; bold?: boolean; size?: number } = {},
) {
    doc.font(opts.bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(opts.size ?? 8)
        .fillColor("#111111")
        .text(text, x, y, { width: w, align: opts.align ?? "left", lineBreak: false });
}

/**
 * Builds a Geneza-format payslip PDF matching the sample layout as closely as practical.
 */
export async function generatePayslipPdf(data: GeneratePayslipPdfInput): Promise<Buffer> {
    const logoPath = path.resolve(process.cwd(), COMPANY_PAYSLIP_LOGO_PATH);
    const hasLogo = existsSync(logoPath);
    const attendance = {
        daysPaid: data.attendance?.daysPaid ?? 30,
        daysPresent: data.attendance?.daysPresent ?? 0,
        weekOffPaidOff: data.attendance?.weekOffPaidOff ?? 0,
        lwpAbsent: data.attendance?.lwpAbsent ?? 0,
        leaveTaken: data.attendance?.leaveTaken ?? 0,
        leaveBalance: data.attendance?.leaveBalance ?? 0,
    };
    const location =
        data.employee.city?.trim() || data.employee.workLocation?.trim() || COMPANY_PAYSLIP_HEADER.defaultLocation;
    const taxRegime = data.taxRegime?.trim() || COMPANY_PAYSLIP_HEADER.defaultTaxRegime;
    const pan = data.pan?.trim() || data.amounts.notes?.trim() || "";
    const contributions = employerContributions(data.amounts.basic, data.amounts.deductions);

    const earnings: Array<{ label: string; amount: number }> = [
        { label: "Basic Pay", amount: data.amounts.basic },
        { label: "H.R.A", amount: data.amounts.hra },
        { label: "Others Allowance", amount: data.amounts.allowances },
        { label: "Bonus", amount: data.amounts.bonus },
        { label: "Ex-gratia", amount: data.amounts.exGratia },
    ].filter((row) => row.amount > 0);

    const deductions: Array<{ label: string; amount: number }> = [];
    if (data.amounts.deductions > 0) {
        deductions.push({ label: "PROV.FUND", amount: data.amounts.deductions });
    }

    return new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ size: "A4", margin: PAGE.margin, autoFirstPage: true });
        const chunks: Buffer[] = [];
        doc.on("data", (chunk: Buffer) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        let y = PAGE.margin;

        // ---- Header: logo + company block
        const logoSize = 42;
        const textLeft = hasLogo ? COL.left + logoSize + 10 : COL.left;
        if (hasLogo) {
            try {
                const logo = readFileSync(logoPath);
                doc.image(logo, COL.left, y, {
                    width: logoSize,
                    height: logoSize,
                    fit: [logoSize, logoSize],
                });
            } catch {
                // Logo is optional; continue without it if embed fails.
            }
        }

        doc.font("Helvetica-Bold")
            .fontSize(11)
            .fillColor("#111111")
            .text(COMPANY_PAYSLIP_HEADER.legalName, textLeft, y, {
                width: COL.right - textLeft,
            });
        y += 14;
        doc.font("Helvetica").fontSize(8);
        for (const line of COMPANY_PAYSLIP_HEADER.addressLines) {
            doc.text(line, textLeft, y, { width: COL.right - textLeft });
            y += 11;
        }
        doc.text(COMPANY_PAYSLIP_HEADER.cityStatePincode, textLeft, y, { width: COL.right - textLeft });
        y += 11;
        doc.text(`CIN:${COMPANY_PAYSLIP_HEADER.cin}`, textLeft, y, { width: COL.right - textLeft });
        y += 11;
        doc.text(`Contact:${COMPANY_PAYSLIP_HEADER.contact}`, textLeft, y, { width: COL.right - textLeft });
        y += 11;
        doc.text(COMPANY_PAYSLIP_HEADER.website, textLeft, y, { width: COL.right - textLeft });
        y = Math.max(y + 16, PAGE.margin + logoSize + 16);

        // ---- Title + employee name
        doc.font("Helvetica-Bold").fontSize(12).text(payslipTitle(data.period.year, data.period.month), COL.left, y, {
            width: CONTENT_WIDTH,
            align: "center",
        });
        y += 18;
        doc.font("Helvetica-Bold")
            .fontSize(11)
            .text(data.employee.fullName, COL.left, y, { width: CONTENT_WIDTH, align: "center" });
        y += 20;

        // ---- Employee info table (2 columns × 5 rows)
        const infoRows: Array<[string, string, string, string]> = [
            ["Employee Number", data.employee.employeeCode, "Tax Regime", taxRegime],
            ["Function", data.employee.departmentName ?? "", "PAN", pan],
            ["Designation", data.employee.designationName ?? "", "UAN", data.uan?.trim() ?? ""],
            ["Location", location, "PF Account", data.pfAccount?.trim() ?? ""],
            ["Bank Details", data.bankDetails?.trim() ?? "", "ESI Number", data.esiNumber?.trim() ?? ""],
        ];
        const infoRowH = 16;
        const labelW = 78;
        const valueW = (CONTENT_WIDTH - labelW * 2) / 2;
        const midX = COL.left + labelW + valueW;
        const infoH = infoRows.length * infoRowH;
        drawBox(doc, COL.left, y, CONTENT_WIDTH, infoH);
        doc.moveTo(midX, y)
            .lineTo(midX, y + infoH)
            .stroke();
        doc.moveTo(COL.left + labelW, y)
            .lineTo(COL.left + labelW, y + infoH)
            .stroke();
        doc.moveTo(midX + labelW, y)
            .lineTo(midX + labelW, y + infoH)
            .stroke();

        for (let i = 0; i < infoRows.length; i += 1) {
            const rowY = y + i * infoRowH;
            if (i > 0) drawHLine(doc, rowY);
            const [l1, v1, l2, v2] = infoRows[i]!;
            cellText(doc, l1, COL.left + 3, rowY + 4, labelW - 6, { bold: true, size: 7.5 });
            cellText(doc, v1, COL.left + labelW + 3, rowY + 4, valueW - 6, { size: 8 });
            cellText(doc, l2, midX + 3, rowY + 4, labelW - 6, { bold: true, size: 7.5 });
            cellText(doc, v2, midX + labelW + 3, rowY + 4, valueW - 6, { size: 8 });
        }
        y += infoH + 14;

        // ---- Attendance
        doc.font("Helvetica-Bold").fontSize(9).text("Attendance", COL.left, y);
        y += 12;
        const attCols: Array<[string, string]> = [
            ["Days Paid", String(attendance.daysPaid)],
            ["Days Present", String(attendance.daysPresent)],
            ["W.Off/Pd.Off", String(attendance.weekOffPaidOff)],
            ["LWP/Absent", String(attendance.lwpAbsent)],
            ["SL/CL/PL", String(attendance.leaveTaken)],
            ["Leave Bal.", String(attendance.leaveBalance)],
        ];
        const attColW = CONTENT_WIDTH / attCols.length;
        const attH = 28;
        drawBox(doc, COL.left, y, CONTENT_WIDTH, attH);
        for (let i = 0; i < attCols.length; i += 1) {
            const x = COL.left + i * attColW;
            if (i > 0)
                doc.moveTo(x, y)
                    .lineTo(x, y + attH)
                    .stroke();
            cellText(doc, attCols[i]![0], x + 2, y + 3, attColW - 4, { bold: true, size: 7, align: "center" });
            cellText(doc, attCols[i]![1], x + 2, y + 15, attColW - 4, { size: 8, align: "center" });
        }
        y += attH + 14;

        // ---- Earnings | Deductions
        const tableHeaderH = 16;
        const rowH = 14;
        const earColW = CONTENT_WIDTH * 0.28;
        const amtColW = CONTENT_WIDTH * 0.11;
        const half = CONTENT_WIDTH / 2;
        const bodyRows = Math.max(earnings.length, deductions.length, 1);
        const tableH = tableHeaderH + (bodyRows + 1) * rowH;

        drawBox(doc, COL.left, y, CONTENT_WIDTH, tableH);
        doc.moveTo(COL.left + half, y)
            .lineTo(COL.left + half, y + tableH)
            .stroke();

        // column guides
        const leftCols = [COL.left, COL.left + earColW, COL.left + earColW + amtColW, COL.left + half];
        const rightBase = COL.left + half;
        const rightCols = [rightBase, rightBase + earColW, rightBase + earColW + amtColW, COL.right];
        for (const x of [...leftCols.slice(1, -1), ...rightCols.slice(1, -1)]) {
            doc.moveTo(x, y)
                .lineTo(x, y + tableH)
                .stroke();
        }

        cellText(doc, "Earnings", leftCols[0]! + 3, y + 4, earColW - 6, { bold: true, size: 8 });
        cellText(doc, "Gross", leftCols[1]! + 2, y + 4, amtColW - 4, { bold: true, size: 8, align: "right" });
        cellText(doc, "Amount", leftCols[2]! + 2, y + 4, amtColW - 4, { bold: true, size: 8, align: "right" });
        cellText(doc, "Deductions", rightCols[0]! + 3, y + 4, earColW - 6, { bold: true, size: 8 });
        cellText(doc, "Gross", rightCols[1]! + 2, y + 4, amtColW - 4, { bold: true, size: 8, align: "right" });
        cellText(doc, "Amount", rightCols[2]! + 2, y + 4, amtColW - 4, { bold: true, size: 8, align: "right" });
        drawHLine(doc, y + tableHeaderH);

        for (let i = 0; i < bodyRows; i += 1) {
            const rowY = y + tableHeaderH + i * rowH;
            const earn = earnings[i];
            const ded = deductions[i];
            if (earn) {
                cellText(doc, earn.label, leftCols[0]! + 3, rowY + 3, earColW - 6, { size: 8 });
                cellText(doc, money(earn.amount), leftCols[1]! + 2, rowY + 3, amtColW - 4, {
                    size: 8,
                    align: "right",
                });
                cellText(doc, money(earn.amount), leftCols[2]! + 2, rowY + 3, amtColW - 4, {
                    size: 8,
                    align: "right",
                });
            }
            if (ded) {
                cellText(doc, ded.label, rightCols[0]! + 3, rowY + 3, earColW - 6, { size: 8 });
                cellText(doc, money(ded.amount), rightCols[1]! + 2, rowY + 3, amtColW - 4, {
                    size: 8,
                    align: "right",
                });
                cellText(doc, money(ded.amount), rightCols[2]! + 2, rowY + 3, amtColW - 4, {
                    size: 8,
                    align: "right",
                });
            }
        }

        const totalY = y + tableHeaderH + bodyRows * rowH;
        drawHLine(doc, totalY);
        cellText(doc, "Total", leftCols[0]! + 3, totalY + 3, earColW - 6, { bold: true, size: 8 });
        cellText(doc, money(data.amounts.gross), leftCols[1]! + 2, totalY + 3, amtColW - 4, {
            bold: true,
            size: 8,
            align: "right",
        });
        cellText(doc, money(data.amounts.gross), leftCols[2]! + 2, totalY + 3, amtColW - 4, {
            bold: true,
            size: 8,
            align: "right",
        });
        cellText(doc, "Total", rightCols[0]! + 3, totalY + 3, earColW - 6, { bold: true, size: 8 });
        cellText(doc, money(data.amounts.deductions), rightCols[1]! + 2, totalY + 3, amtColW - 4, {
            bold: true,
            size: 8,
            align: "right",
        });
        cellText(doc, money(data.amounts.deductions), rightCols[2]! + 2, totalY + 3, amtColW - 4, {
            bold: true,
            size: 8,
            align: "right",
        });
        y += tableH + 12;

        // ---- Net pay
        drawBox(doc, COL.left, y, CONTENT_WIDTH, 36);
        cellText(doc, "Net Pay", COL.left + 6, y + 6, 80, { bold: true, size: 9 });
        cellText(doc, money(data.amounts.net), COL.left + 90, y + 6, 120, { bold: true, size: 10 });
        cellText(doc, amountInWordsInr(data.amounts.net), COL.left + 6, y + 20, CONTENT_WIDTH - 12, {
            size: 8,
        });
        y += 48;

        // ---- Employer contribution (optional)
        if (contributions) {
            doc.font("Helvetica-Bold").fontSize(9).text("Employer Contribution", COL.left, y);
            y += 12;
            const empH = 30;
            drawBox(doc, COL.left, y, CONTENT_WIDTH, empH);
            cellText(doc, "EPF @ 3.67%", COL.left + 6, y + 8, 120, { size: 8 });
            cellText(doc, money(contributions.epf), COL.left + 130, y + 8, 80, { size: 8, align: "right" });
            cellText(doc, "EPS @ 8.33%", COL.left + 240, y + 8, 120, { size: 8 });
            cellText(doc, money(contributions.eps), COL.left + 360, y + 8, 80, { size: 8, align: "right" });
            y += empH + 16;
        }

        // ---- Footer
        doc.font("Helvetica-Oblique")
            .fontSize(8)
            .fillColor("#333333")
            .text(COMPANY_PAYSLIP_HEADER.footer, COL.left, Math.max(y, PAGE.height - PAGE.margin - 20), {
                width: CONTENT_WIDTH,
                align: "center",
            });

        doc.end();
    });
}

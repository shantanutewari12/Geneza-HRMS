"use client";

import Image from "next/image";
import { COMPANY_ID_CARD } from "@/features/id-card/constants";
import { cn } from "@/lib/utils";

export type IdCardPreviewData = {
    employeeCode: string;
    fullName: string;
    genderLabel: string | null;
    bloodGroup: string | null;
    departmentName: string | null;
    designationName: string | null;
    phone: string | null;
    photoUrl: string | null;
};

function initials(fullName: string) {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
    return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

/** Visual preview matching the Geneza physical ID card sample. */
export function IdCardPreview({ data, className }: { data: IdCardPreviewData; className?: string }) {
    return (
        <article
            className={cn(
                "mx-auto w-full max-w-[22rem] overflow-hidden rounded-2xl border border-[#333333] bg-white text-[#2a2a2a] shadow-sm",
                className,
            )}
        >
            <div className="flex flex-col items-center px-5 pt-6 pb-5">
                <Image
                    src="/brand/geneza-logo-light.png"
                    alt="Geneza"
                    width={180}
                    height={58}
                    className="h-12 w-auto object-contain"
                    priority
                />
                <p className="mt-3 text-center text-[11px] font-bold tracking-wide text-[#333333] uppercase">
                    {COMPANY_ID_CARD.legalName}
                </p>

                <div className="my-4 h-px w-full bg-[#c8c8c8]" />

                {data.photoUrl ? (
                    // Authenticated photo route — not a public static asset.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={data.photoUrl}
                        alt={data.fullName}
                        className="size-[7.25rem] rounded-full border border-[#d0d0d0] object-cover"
                    />
                ) : (
                    <div className="flex size-[7.25rem] items-center justify-center rounded-full border border-[#c5d9ea] bg-[#e8f4ff] text-3xl font-bold text-[#1a6fb5]">
                        {initials(data.fullName)}
                    </div>
                )}

                <h2 className="mt-4 text-center text-xl font-bold tracking-tight text-[#2a2a2a]">{data.fullName}</h2>
                <p className="mt-1 text-center text-base font-bold text-[#333333]">{data.employeeCode}</p>

                <div className="mt-5 grid w-full grid-cols-[1fr_auto_1fr] gap-x-3">
                    <div className="space-y-3 text-right">
                        <Field label="Gender" value={data.genderLabel} align="right" />
                        <Field label="Department" value={data.departmentName} align="right" />
                    </div>
                    <div className="w-px self-stretch bg-[#c8c8c8]" aria-hidden />
                    <div className="space-y-3 text-left">
                        <Field label="Blood Group" value={data.bloodGroup} align="left" />
                        <Field label="Designation" value={data.designationName} align="left" />
                    </div>
                </div>

                <div className="mt-4 w-full text-left">
                    <p className="text-[10px] text-[#9a9a9a]">Contact No</p>
                    <p className="text-sm leading-snug font-bold text-[#2a2a2a]">{data.phone?.trim() || "—"}</p>
                </div>

                <div className="my-4 h-px w-full bg-[#c8c8c8]" />

                <address className="space-y-0.5 text-center text-[10px] leading-snug text-[#6a6a6a] uppercase not-italic">
                    {COMPANY_ID_CARD.addressLines.map((line) => (
                        <p key={line}>{line}</p>
                    ))}
                </address>
            </div>
        </article>
    );
}

function Field({ label, value, align }: { label: string; value: string | null; align: "left" | "right" }) {
    return (
        <div className={cn(align === "right" ? "text-right" : "text-left")}>
            <p className="text-[10px] text-[#9a9a9a]">{label}</p>
            <p className="text-sm leading-snug font-bold text-[#2a2a2a]">{value?.trim() || "—"}</p>
        </div>
    );
}

"use client";

import { ChevronRightIcon } from "lucide-react";
import { useState } from "react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Card, CardContent } from "@/components/ui/card";
import { useGetOrgChart } from "@/features/employees/hooks/use-employees";
import { cn } from "@/lib/utils";

type Node = NonNullable<ReturnType<typeof useGetOrgChart>["data"]>[number];

function countAll(node: Node): number {
    return node.reports.reduce((total, report) => total + 1 + countAll(report), 0);
}

function OrgNode({ node, depth }: { node: Node; depth: number }) {
    // The first two levels start open so the company shape is visible at a glance.
    const [open, setOpen] = useState(depth < 2);
    const hasReports = node.reports.length > 0;

    return (
        <li>
            <div className="flex items-center gap-2 rounded-lg border bg-card p-2.5">
                <button
                    type="button"
                    onClick={() => setOpen((previous) => !previous)}
                    disabled={!hasReports}
                    aria-expanded={hasReports ? open : undefined}
                    aria-label={hasReports ? `${open ? "Collapse" : "Expand"} ${node.name}'s reports` : undefined}
                    className="flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted disabled:invisible"
                >
                    <ChevronRightIcon className={cn("size-4 transition-transform", open && "rotate-90")} aria-hidden />
                </button>
                <UserAvatar name={node.name} />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{node.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                        {[node.designationName, node.departmentName].filter(Boolean).join(" · ")}
                    </p>
                </div>
                {node.status !== "ACTIVE" ? <StatusBadge status={node.status} /> : null}
                {hasReports ? (
                    <span className="shrink-0 text-xs text-muted-foreground">{countAll(node)} in team</span>
                ) : null}
            </div>
            {hasReports && open ? (
                <ul className="mt-2 ml-5 space-y-2 border-l pl-4">
                    {node.reports.map((report) => (
                        <OrgNode key={report.id} node={report} depth={depth + 1} />
                    ))}
                </ul>
            ) : null}
        </li>
    );
}

export function OrgChart() {
    const query = useGetOrgChart();

    return (
        <Card>
            <CardContent>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.length === 0}
                    emptyTitle="No employees yet"
                    onRetry={() => void query.refetch()}
                >
                    <ul className="space-y-2">
                        {query.data?.map((root) => (
                            <OrgNode key={root.id} node={root} depth={0} />
                        ))}
                    </ul>
                </DataWrapper>
            </CardContent>
        </Card>
    );
}

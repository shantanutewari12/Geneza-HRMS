"use client";

import { ChevronFirstIcon, ChevronLastIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination";
import { buildPageList } from "@/lib/pagination";

type CustomPaginationProps = {
    page: number;
    totalPages: number;
    totalItems?: number;
    pageSize?: number;
    onPageChange: (page: number) => void;
    /** Adds first/last page controls (used by timesheet submit). */
    showEnds?: boolean;
};

export function CustomPagination({
    page,
    totalPages,
    totalItems,
    pageSize,
    onPageChange,
    showEnds = false,
}: CustomPaginationProps) {
    const from = totalItems && pageSize ? Math.min((page - 1) * pageSize + 1, totalItems) : null;
    const to = totalItems && pageSize ? Math.min(page * pageSize, totalItems) : null;

    return (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-sm text-muted-foreground">
                {from !== null && to !== null && totalItems
                    ? `Showing ${from}–${to} of ${totalItems}`
                    : `Page ${page} of ${totalPages}`}
            </p>
            <Pagination className="mx-0 w-auto">
                <PaginationContent>
                    {showEnds ? (
                        <PaginationItem>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="First page"
                                disabled={page <= 1}
                                onClick={() => onPageChange(1)}
                            >
                                <ChevronFirstIcon className="size-4" />
                            </Button>
                        </PaginationItem>
                    ) : null}
                    <PaginationItem>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Previous page"
                            disabled={page <= 1}
                            onClick={() => onPageChange(page - 1)}
                        >
                            <ChevronLeftIcon className="size-4" />
                        </Button>
                    </PaginationItem>
                    {buildPageList(page, totalPages).map((item, index) =>
                        item === "ellipsis" ? (
                            <PaginationItem key={`ellipsis-${index}`}>
                                <PaginationEllipsis />
                            </PaginationItem>
                        ) : (
                            <PaginationItem key={item}>
                                <Button
                                    variant={item === page ? "outline" : "ghost"}
                                    size="icon"
                                    aria-label={`Page ${item}`}
                                    aria-current={item === page ? "page" : undefined}
                                    onClick={() => onPageChange(item)}
                                >
                                    {item}
                                </Button>
                            </PaginationItem>
                        ),
                    )}
                    <PaginationItem>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Next page"
                            disabled={page >= totalPages}
                            onClick={() => onPageChange(page + 1)}
                        >
                            <ChevronRightIcon className="size-4" />
                        </Button>
                    </PaginationItem>
                    {showEnds ? (
                        <PaginationItem>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Last page"
                                disabled={page >= totalPages}
                                onClick={() => onPageChange(totalPages)}
                            >
                                <ChevronLastIcon className="size-4" />
                            </Button>
                        </PaginationItem>
                    ) : null}
                </PaginationContent>
            </Pagination>
        </div>
    );
}

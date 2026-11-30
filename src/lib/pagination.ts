export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 100;

export type PaginationInput = { page?: number; pageSize?: number };

function toPositiveInt(value: number | undefined, fallback: number): number {
    return Number.isInteger(value) && (value as number) > 0 ? (value as number) : fallback;
}

/** Server-side pagination: never trust page/pageSize from the client. */
export function normalizePagination({ page, pageSize }: PaginationInput) {
    const safePage = toPositiveInt(page, 1);
    const safePageSize = Math.min(toPositiveInt(pageSize, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);
    return { page: safePage, pageSize: safePageSize, offset: (safePage - 1) * safePageSize };
}

export function getTotalPages(totalItems: number, pageSize: number): number {
    return Math.max(1, Math.ceil(totalItems / pageSize));
}

export type PageListItem = number | "ellipsis";

/** Page numbers for the pagination control: first, last and a window around the current page. */
export function buildPageList(currentPage: number, totalPages: number): PageListItem[] {
    if (totalPages <= 5) {
        return Array.from({ length: totalPages }, (_, index) => index + 1);
    }
    const pages = new Set([1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
    if (currentPage <= 2) pages.add(3);
    if (currentPage >= totalPages - 1) pages.add(totalPages - 2);
    const sorted = [...pages].filter((page) => page >= 1 && page <= totalPages).sort((a, b) => a - b);

    const result: PageListItem[] = [];
    sorted.forEach((page, index) => {
        const previous = sorted[index - 1];
        if (previous !== undefined && page - previous > 1) result.push("ellipsis");
        result.push(page);
    });
    return result;
}

export type Paginated<T> = { items: T[]; total: number; page: number; pageSize: number; totalPages: number };

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export type Crumb = { label: string; href: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function titleCase(segment: string): string {
    // Record ids are meaningless in a breadcrumb.
    if (UUID.test(segment)) return "Details";
    return decodeURIComponent(segment)
        .replaceAll("-", " ")
        .replace(/^\w/, (char) => char.toUpperCase());
}

export function buildBreadcrumbs(pathname: string): Crumb[] {
    const segments = pathname.split("/").filter(Boolean);
    const crumbs: Crumb[] = [{ label: "Dashboard", href: "/" }];
    segments.forEach((segment, index) => {
        crumbs.push({ label: titleCase(segment), href: `/${segments.slice(0, index + 1).join("/")}` });
    });
    return crumbs;
}

export function AppBreadcrumbs() {
    const crumbs = buildBreadcrumbs(usePathname());

    return (
        <Breadcrumb>
            <BreadcrumbList>
                {crumbs.map((crumb, index) => {
                    const isLast = index === crumbs.length - 1;
                    return (
                        <Fragment key={crumb.href}>
                            <BreadcrumbItem className={isLast ? undefined : "hidden md:block"}>
                                {isLast ? (
                                    <BreadcrumbPage>{crumb.label}</BreadcrumbPage>
                                ) : (
                                    <BreadcrumbLink render={<Link href={crumb.href} />}>{crumb.label}</BreadcrumbLink>
                                )}
                            </BreadcrumbItem>
                            {isLast ? null : <BreadcrumbSeparator className="hidden md:block" />}
                        </Fragment>
                    );
                })}
            </BreadcrumbList>
        </Breadcrumb>
    );
}

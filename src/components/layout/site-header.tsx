import { AppBreadcrumbs } from "@/components/layout/app-breadcrumbs";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function SiteHeader() {
    return (
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:h-16 sm:px-4">
            <SidebarTrigger className="-ml-1 shrink-0" />
            <Separator orientation="vertical" className="mr-2 hidden data-[orientation=vertical]:h-4 sm:block" />
            <div className="min-w-0 flex-1 overflow-hidden">
                <AppBreadcrumbs />
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1">
                <ThemeSwitcher />
            </div>
        </header>
    );
}

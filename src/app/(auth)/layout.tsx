import { ThemeSwitcher } from "@/components/layout/theme-switcher";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <main className="relative flex min-h-svh items-center justify-center overflow-x-hidden bg-muted/40 p-3 sm:p-4">
            <div className="absolute top-3 right-3 sm:top-4 sm:right-4">
                <ThemeSwitcher />
            </div>
            <div className="w-full max-w-sm">{children}</div>
        </main>
    );
}

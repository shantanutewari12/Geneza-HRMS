import { ThemeSwitcher } from "@/components/layout/theme-switcher";

export default function AuthLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    return (
        <main className="relative flex min-h-svh items-center justify-center bg-muted/40 p-4">
            <div className="absolute top-4 right-4">
                <ThemeSwitcher />
            </div>
            {children}
        </main>
    );
}

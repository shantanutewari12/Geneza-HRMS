"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

/** One click flips between light and dark. The icon is picked by CSS, so it is right before the theme is known. */
export function ThemeSwitcher() {
    const { resolvedTheme, setTheme } = useTheme();

    return (
        <Button
            variant="ghost"
            size="icon"
            aria-label="Switch between light and dark theme"
            title="Switch theme"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
            <SunIcon className="size-4 scale-100 dark:scale-0" />
            <MoonIcon className="absolute size-4 scale-0 dark:scale-100" />
        </Button>
    );
}

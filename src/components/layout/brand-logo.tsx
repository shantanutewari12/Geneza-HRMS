import Image from "next/image";
import { cn } from "@/lib/utils";

type BrandLogoProps = {
    /** "full" is the wordmark for the login page, "icon" is the compact mark for the app shell. */
    variant: "full" | "icon";
    className?: string;
    priority?: boolean;
};

const SOURCES = {
    // Intrinsic sizes of the files in public/brand; the displayed size comes from `className`.
    full: { light: "/brand/geneza-logo-light.png", dark: "/brand/geneza-logo-dark.png", width: 606, height: 275 },
    icon: { light: "/brand/geneza-icon-light.png", dark: "/brand/geneza-icon-dark.png", width: 162, height: 168 },
} as const;

/**
 * The Geneza logo. Both theme versions are rendered and CSS shows the one that matches the theme, so the right logo is
 * there from the first paint and nothing waits for the theme to be read on the client.
 */
export function BrandLogo({ variant, className, priority = false }: BrandLogoProps) {
    const { light, dark, width, height } = SOURCES[variant];
    return (
        <>
            <Image
                src={light}
                width={width}
                height={height}
                alt="Geneza"
                priority={priority}
                className={cn("h-auto dark:hidden", className)}
            />
            <Image
                src={dark}
                width={width}
                height={height}
                alt="Geneza"
                priority={priority}
                className={cn("hidden h-auto dark:block", className)}
            />
        </>
    );
}

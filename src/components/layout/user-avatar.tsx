import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    const first = parts[0]?.charAt(0) ?? "";
    const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? "") : "";
    return (first + last).toUpperCase();
}

type UserAvatarProps = {
    name: string;
    imageUrl?: string | null;
    size?: "sm" | "default" | "lg";
    className?: string;
};

export function UserAvatar({ name, imageUrl, size = "default", className }: UserAvatarProps) {
    return (
        <Avatar size={size} className={className}>
            {imageUrl ? <AvatarImage src={imageUrl} alt={name} /> : null}
            <AvatarFallback>{getInitials(name)}</AvatarFallback>
        </Avatar>
    );
}

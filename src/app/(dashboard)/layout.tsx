import { AppSidebar } from "@/components/layout/app-sidebar";
import { SiteHeader } from "@/components/layout/site-header";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AiChatWidget } from "@/features/ai-assistant/components/ai-chat-widget";
import { RequirePasswordChange } from "@/features/auth/components/require-password-change";
import { requireActor } from "@/server/access-control/guards";

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    // Every page in this group requires a valid, active session (verified against the database).
    const actor = await requireActor();

    // Temporary password: nothing but the change-password form is reachable until it is replaced.
    if (actor.mustChangePassword) return <RequirePasswordChange />;

    const canAskAi = actor.permissions.has("ai:ask");

    return (
        <SidebarProvider>
            <AppSidebar
                permissions={[...actor.permissions]}
                user={{ name: actor.name, email: actor.email, roles: [...actor.roles] }}
            />
            <SidebarInset>
                <SiteHeader />
                <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-x-hidden p-3 sm:p-4 md:p-6">
                    {children}
                </div>
            </SidebarInset>
            {canAskAi ? <AiChatWidget /> : null}
        </SidebarProvider>
    );
}

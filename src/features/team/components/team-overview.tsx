import Link from "next/link";
import { CalendarCheckIcon, ClipboardListIcon, TreePalmIcon, UsersRoundIcon } from "lucide-react";
import { DataCard } from "@/components/layout/data-card";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type TeamMember = {
    id: string;
    employeeCode: string;
    name: string;
    departmentName: string | null;
    designationName: string | null;
    status: string;
};

type TeamOverviewProps = {
    memberCount: number;
    members: TeamMember[];
    todayAttendance: { present: number; absent: number; onLeave: number; late: number; total: number } | null;
    pendingLeaveApprovals: number;
    pendingTimesheetApprovals: number;
};

export function TeamOverview({
    memberCount,
    members,
    todayAttendance,
    pendingLeaveApprovals,
    pendingTimesheetApprovals,
}: TeamOverviewProps) {
    return (
        <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <DataCard title="Members" value={memberCount} icon={UsersRoundIcon} />
                <DataCard title="Pending leave" value={pendingLeaveApprovals} icon={TreePalmIcon} />
                <DataCard title="Pending timesheets" value={pendingTimesheetApprovals} icon={ClipboardListIcon} />
                <DataCard
                    title="Present today"
                    value={todayAttendance?.present ?? "—"}
                    icon={CalendarCheckIcon}
                    description={todayAttendance ? `${todayAttendance.total} in roster` : undefined}
                />
            </div>

            <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/attendance/team" />}>
                    Team attendance
                </Button>
                <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/leave/team" />}>
                    Team leave
                </Button>
                <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/approvals" />}>
                    Approvals inbox
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Team members</CardTitle>
                </CardHeader>
                <CardContent>
                    {members.length === 0 ? (
                        <p className="text-sm text-muted-foreground">No team members in your current scope.</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Employee</TableHead>
                                    <TableHead>Department</TableHead>
                                    <TableHead>Designation</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="w-28" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {members.map((member) => (
                                    <TableRow key={member.id}>
                                        <TableCell>
                                            <p className="font-medium">{member.name}</p>
                                            <p className="text-xs text-muted-foreground">{member.employeeCode}</p>
                                        </TableCell>
                                        <TableCell>{member.departmentName ?? "—"}</TableCell>
                                        <TableCell>{member.designationName ?? "—"}</TableCell>
                                        <TableCell>
                                            <StatusBadge status={member.status} />
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                nativeButton={false}
                                                render={<Link href={`/attendance/employee/${member.id}`} />}
                                            >
                                                Attendance
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

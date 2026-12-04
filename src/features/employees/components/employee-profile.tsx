"use client";

import { IdCardIcon, MailIcon, MapPinIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { StatusBadge } from "@/components/layout/status-badge";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmployeeFormSheet, type EditableEmployee } from "@/features/employees/components/employee-form-sheet";
import {
    EMPLOYMENT_TYPE_LABELS,
    GENDER_LABELS,
    getEmployeeFullName,
    type EmploymentType,
    type Gender,
} from "@/features/employees/constants";
import { useGetEmployeeProfile, useSetOnboardingTask } from "@/features/employees/hooks/use-employees";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="space-y-0.5">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm font-medium">{children || <span className="text-muted-foreground">-</span>}</dd>
        </div>
    );
}

export function EmployeeProfile({ employeeId }: { employeeId: string }) {
    const query = useGetEmployeeProfile(employeeId);
    const [editing, setEditing] = useState(false);

    return (
        <DataWrapper
            isLoading={query.isLoading}
            isError={query.isError}
            error={query.error}
            isEmpty={false}
            onRetry={() => void query.refetch()}
        >
            {query.data ? <ProfileBody profile={query.data} editing={editing} setEditing={setEditing} /> : null}
        </DataWrapper>
    );
}

type Profile = NonNullable<ReturnType<typeof useGetEmployeeProfile>["data"]>;

function ProfileBody({
    profile,
    editing,
    setEditing,
}: {
    profile: Profile;
    editing: boolean;
    setEditing: (value: boolean) => void;
}) {
    const { employee, personal, onboarding } = profile;
    const name = getEmployeeFullName(employee);
    const completed = onboarding?.filter((task) => task.status === "COMPLETED").length ?? 0;

    const editable: EditableEmployee | undefined =
        profile.canManage && personal
            ? {
                  id: employee.id,
                  firstName: employee.firstName,
                  lastName: employee.lastName,
                  dateOfJoining: employee.dateOfJoining,
                  employmentType: employee.employmentType,
                  status: employee.status,
                  exitDate: "exitDate" in employee ? employee.exitDate : null,
                  departmentId: employee.departmentId,
                  designationId: employee.designationId,
                  managerId: employee.managerId,
                  teamLeadId: employee.teamLeadId,
                  buddyId: employee.buddyId,
                  workLocation: employee.workLocation,
                  personal,
              }
            : undefined;

    return (
        <div className="space-y-4">
            <Card>
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <UserAvatar name={name} size="lg" />
                    <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-semibold tracking-tight">{name}</h1>
                            <StatusBadge status={employee.status} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                            {[employee.designationName, employee.departmentName].filter(Boolean).join(" · ") || "-"}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            <span>{employee.employeeCode}</span>
                            <span className="inline-flex items-center gap-1">
                                <MailIcon className="size-3.5" aria-hidden /> {employee.workEmail}
                            </span>
                            {employee.workLocation ? (
                                <span className="inline-flex items-center gap-1">
                                    <MapPinIcon className="size-3.5" aria-hidden /> {employee.workLocation}
                                </span>
                            ) : null}
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button variant="outline" nativeButton={false} render={<Link href="/employees" />}>
                            Back to directory
                        </Button>
                        {profile.canManage ? (
                            <Link
                                href={`/id-card/${employee.id}`}
                                className={cn(buttonVariants({ variant: "outline" }))}
                            >
                                <IdCardIcon /> ID card
                            </Link>
                        ) : null}
                        {editable ? (
                            <Button onClick={() => setEditing(true)}>
                                <PencilIcon /> Edit
                            </Button>
                        ) : null}
                    </div>
                </CardContent>
            </Card>

            <Tabs defaultValue="employment">
                <TabsList>
                    <TabsTrigger value="employment">Employment</TabsTrigger>
                    {personal ? <TabsTrigger value="personal">Personal</TabsTrigger> : null}
                    {onboarding ? <TabsTrigger value="onboarding">Onboarding</TabsTrigger> : null}
                </TabsList>

                <TabsContent value="employment">
                    <Card>
                        <CardContent>
                            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                <Detail label="Employee code">{employee.employeeCode}</Detail>
                                <Detail label="Department">{employee.departmentName}</Detail>
                                <Detail label="Designation">{employee.designationName}</Detail>
                                <Detail label="Employment type">
                                    {EMPLOYMENT_TYPE_LABELS[employee.employmentType as EmploymentType]}
                                </Detail>
                                <Detail label="Date of joining">{formatDate(employee.dateOfJoining)}</Detail>
                                <Detail label="Work location">{employee.workLocation}</Detail>
                                <Detail label="Reports to">{employee.managerName}</Detail>
                                <Detail label="Team lead">{employee.teamLeadName}</Detail>
                                <Detail label="Onboarding buddy">{employee.buddyName}</Detail>
                                {"exitDate" in employee && employee.exitDate ? (
                                    <Detail label="Last working day">{formatDate(employee.exitDate)}</Detail>
                                ) : null}
                                {"hasLogin" in employee ? (
                                    <Detail label="Sign-in account">
                                        {employee.hasLogin ? (employee.loginActive ? "Active" : "Deactivated") : "None"}
                                    </Detail>
                                ) : null}
                            </dl>
                        </CardContent>
                    </Card>
                </TabsContent>

                {personal ? (
                    <TabsContent value="personal">
                        <Card>
                            <CardContent>
                                <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                    <Detail label="Phone">{personal.phone}</Detail>
                                    <Detail label="Personal email">{personal.personalEmail}</Detail>
                                    <Detail label="Date of birth">
                                        {personal.dateOfBirth ? formatDate(personal.dateOfBirth) : null}
                                    </Detail>
                                    <Detail label="Gender">
                                        {personal.gender ? GENDER_LABELS[personal.gender as Gender] : null}
                                    </Detail>
                                    <Detail label="Address">
                                        {[personal.addressLine, personal.city, personal.state, personal.postalCode]
                                            .filter(Boolean)
                                            .join(", ")}
                                    </Detail>
                                    <Detail label="Emergency contact">
                                        {[personal.emergencyContactName, personal.emergencyContactRelation]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </Detail>
                                    <Detail label="Emergency phone">{personal.emergencyContactPhone}</Detail>
                                </dl>
                            </CardContent>
                        </Card>
                    </TabsContent>
                ) : null}

                {onboarding ? (
                    <TabsContent value="onboarding">
                        <OnboardingChecklist
                            tasks={onboarding}
                            completed={completed}
                            canManage={profile.canManageOnboarding}
                        />
                    </TabsContent>
                ) : null}
            </Tabs>

            {editable ? (
                <EmployeeFormSheet open={editing} onClose={() => setEditing(false)} employee={editable} />
            ) : null}
        </div>
    );
}

function OnboardingChecklist({
    tasks,
    completed,
    canManage,
}: {
    tasks: NonNullable<Profile["onboarding"]>;
    completed: number;
    canManage: boolean;
}) {
    const mutation = useSetOnboardingTask();
    const percent = tasks.length === 0 ? 0 : Math.round((completed / tasks.length) * 100);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center justify-between text-base">
                    Joining checklist
                    <span className="text-sm font-normal text-muted-foreground">
                        {completed} of {tasks.length} done
                    </span>
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
                <Progress value={percent} aria-label="Onboarding progress" />
                <ul className="divide-y">
                    {tasks.map((task) => (
                        <li key={task.id} className="flex items-center gap-3 py-2.5">
                            <Checkbox
                                id={`task-${task.id}`}
                                checked={task.status === "COMPLETED"}
                                disabled={!canManage || mutation.isPending}
                                onCheckedChange={(checked) =>
                                    mutation.mutate({ taskId: task.id, completed: checked === true })
                                }
                            />
                            <label
                                htmlFor={`task-${task.id}`}
                                className={
                                    task.status === "COMPLETED"
                                        ? "text-sm text-muted-foreground line-through"
                                        : "text-sm"
                                }
                            >
                                {task.title}
                            </label>
                        </li>
                    ))}
                </ul>
                {!canManage ? (
                    <p className="text-xs text-muted-foreground">HR completes these items as you submit documents.</p>
                ) : null}
            </CardContent>
        </Card>
    );
}

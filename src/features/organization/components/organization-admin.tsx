"use client";

import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { RefreshBtn } from "@/components/layout/refresh-btn";
import { StatusBadge } from "@/components/layout/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DepartmentSheet, type EditableDepartment } from "@/features/organization/components/department-sheet";
import { DesignationSheet, type EditableDesignation } from "@/features/organization/components/designation-sheet";
import { useGetDepartments, useGetDesignations } from "@/features/organization/hooks/use-organization";

export function OrganizationAdmin() {
    return (
        <Tabs defaultValue="departments">
            <TabsList>
                <TabsTrigger value="departments">Departments</TabsTrigger>
                <TabsTrigger value="designations">Designations</TabsTrigger>
            </TabsList>
            <TabsContent value="departments">
                <DepartmentsPanel />
            </TabsContent>
            <TabsContent value="designations">
                <DesignationsPanel />
            </TabsContent>
        </Tabs>
    );
}

type SheetState<T> = { open: boolean; item?: T };

function DepartmentsPanel() {
    const query = useGetDepartments();
    const [sheet, setSheet] = useState<SheetState<EditableDepartment>>({ open: false });

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex justify-end gap-2">
                    <RefreshBtn onRefresh={() => void query.refetch()} isRefreshing={query.isFetching} />
                    <Button onClick={() => setSheet({ open: true })}>
                        <PlusIcon /> Add department
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.length === 0}
                    emptyTitle="No departments yet"
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Department</TableHead>
                                <TableHead>Head</TableHead>
                                <TableHead>Employees</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.map((department) => (
                                <TableRow key={department.id}>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <span className="font-medium">{department.name}</span>
                                            <Badge variant="outline">{department.code}</Badge>
                                        </div>
                                        {department.description ? (
                                            <p className="text-xs text-muted-foreground">{department.description}</p>
                                        ) : null}
                                    </TableCell>
                                    <TableCell className="text-muted-foreground">
                                        {department.headName ?? "-"}
                                    </TableCell>
                                    <TableCell>{department.employeeCount}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={department.isActive ? "ACTIVE" : "INACTIVE"} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setSheet({ open: true, item: department })}
                                        >
                                            <PencilIcon /> Edit
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </DataWrapper>
            </CardContent>
            <DepartmentSheet open={sheet.open} department={sheet.item} onClose={() => setSheet({ open: false })} />
        </Card>
    );
}

function DesignationsPanel() {
    const query = useGetDesignations();
    const [sheet, setSheet] = useState<SheetState<EditableDesignation>>({ open: false });

    return (
        <Card>
            <CardContent className="space-y-4">
                <div className="flex justify-end gap-2">
                    <RefreshBtn onRefresh={() => void query.refetch()} isRefreshing={query.isFetching} />
                    <Button onClick={() => setSheet({ open: true })}>
                        <PlusIcon /> Add designation
                    </Button>
                </div>
                <DataWrapper
                    isLoading={query.isLoading}
                    isError={query.isError}
                    error={query.error}
                    isEmpty={query.data?.length === 0}
                    emptyTitle="No designations yet"
                    onRetry={() => void query.refetch()}
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Designation</TableHead>
                                <TableHead>Employees</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {query.data?.map((designation) => (
                                <TableRow key={designation.id}>
                                    <TableCell className="font-medium">{designation.name}</TableCell>
                                    <TableCell>{designation.employeeCount}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={designation.isActive ? "ACTIVE" : "INACTIVE"} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setSheet({ open: true, item: designation })}
                                        >
                                            <PencilIcon /> Edit
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </DataWrapper>
            </CardContent>
            <DesignationSheet open={sheet.open} designation={sheet.item} onClose={() => setSheet({ open: false })} />
        </Card>
    );
}

"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CustomPagination } from "@/components/layout/custom-pagination";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { SelectField, TextField } from "@/components/layout/form-fields";
import { StatusBadge } from "@/components/layout/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ASSET_CATEGORIES, ASSET_CATEGORY_LABELS } from "@/features/assets/constants";
import {
    useAssignAsset,
    useCreateAsset,
    useManagedAssets,
    useReturnAsset,
    useUpdateAsset,
} from "@/features/assets/hooks/use-assets";
import { useGetEmployeeOptions } from "@/features/employees/hooks/use-employees";

const createSchema = z.object({
    assetTag: z.string().trim().min(1).max(40),
    name: z.string().trim().min(1).max(120),
    category: z.enum(ASSET_CATEGORIES),
    serialNumber: z.string().optional(),
    notes: z.string().optional(),
});

type CreateValues = z.input<typeof createSchema>;

const assignSchema = z.object({
    employeeId: z.string().uuid(),
});

type AssignValues = z.input<typeof assignSchema>;

export function AssetsManage() {
    const [page, setPage] = useState(1);
    const [createOpen, setCreateOpen] = useState(false);
    const [assignAssetId, setAssignAssetId] = useState<string | null>(null);
    const query = useManagedAssets({ page, pageSize: 10 });
    const create = useCreateAsset();
    const update = useUpdateAsset();
    const assign = useAssignAsset();
    const returnAsset = useReturnAsset();
    const employees = useGetEmployeeOptions();
    const createForm = useForm<CreateValues>({
        resolver: zodResolver(createSchema),
        defaultValues: { assetTag: "", name: "", category: "LAPTOP", serialNumber: "", notes: "" },
    });
    const assignForm = useForm<AssignValues>({
        resolver: zodResolver(assignSchema),
        defaultValues: { employeeId: "" },
    });

    const employeeOptions =
        employees.data?.map((employee) => ({
            value: employee.id,
            label: `${employee.name} (${employee.employeeCode})`,
        })) ?? [];

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div>
                        <CardTitle className="text-base">Asset inventory</CardTitle>
                        <CardDescription>Create assets, assign them to employees, and record returns.</CardDescription>
                    </div>
                    <Button onClick={() => setCreateOpen(true)}>Add asset</Button>
                </CardHeader>
                <CardContent>
                    <DataWrapper
                        isLoading={query.isLoading}
                        isError={query.isError}
                        error={query.error}
                        isEmpty={!query.data?.items.length}
                        emptyTitle="No assets yet"
                        onRetry={() => void query.refetch()}
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Tag</TableHead>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Category</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Assignee</TableHead>
                                    <TableHead className="w-56" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {query.data?.items.map((asset) => (
                                    <TableRow key={asset.id}>
                                        <TableCell className="font-medium">{asset.assetTag}</TableCell>
                                        <TableCell>{asset.name}</TableCell>
                                        <TableCell>{ASSET_CATEGORY_LABELS[asset.category]}</TableCell>
                                        <TableCell>
                                            <StatusBadge status={asset.status} />
                                        </TableCell>
                                        <TableCell>{asset.currentEmployeeName ?? "—"}</TableCell>
                                        <TableCell className="space-x-2">
                                            {asset.status === "AVAILABLE" ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setAssignAssetId(asset.id)}
                                                >
                                                    Assign
                                                </Button>
                                            ) : null}
                                            {asset.status === "ASSIGNED" && asset.currentAssignmentId ? (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    disabled={returnAsset.isPending}
                                                    onClick={() =>
                                                        returnAsset.mutate({
                                                            assignmentId: asset.currentAssignmentId!,
                                                            conditionNote: null,
                                                        })
                                                    }
                                                >
                                                    Return
                                                </Button>
                                            ) : null}
                                            {asset.status === "AVAILABLE" || asset.status === "MAINTENANCE" ? (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    disabled={update.isPending}
                                                    onClick={() =>
                                                        update.mutate({
                                                            assetId: asset.id,
                                                            status:
                                                                asset.status === "AVAILABLE"
                                                                    ? "MAINTENANCE"
                                                                    : "AVAILABLE",
                                                        })
                                                    }
                                                >
                                                    {asset.status === "AVAILABLE" ? "Maintenance" : "Available"}
                                                </Button>
                                            ) : null}
                                            {asset.status !== "RETIRED" && asset.status !== "ASSIGNED" ? (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    disabled={update.isPending}
                                                    onClick={() =>
                                                        update.mutate({ assetId: asset.id, status: "RETIRED" })
                                                    }
                                                >
                                                    Retire
                                                </Button>
                                            ) : null}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        <CustomPagination page={page} totalPages={query.data?.totalPages ?? 1} onPageChange={setPage} />
                    </DataWrapper>
                </CardContent>
            </Card>

            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Add asset</DialogTitle>
                        <DialogDescription>Register a new inventory item.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={createForm.handleSubmit(async (values) => {
                            await create.mutateAsync({
                                ...values,
                                serialNumber: values.serialNumber || null,
                                notes: values.notes || null,
                            });
                            createForm.reset();
                            setCreateOpen(false);
                        })}
                    >
                        <FieldGroup>
                            <TextField control={createForm.control} name="assetTag" label="Asset tag" />
                            <TextField control={createForm.control} name="name" label="Name" />
                            <SelectField
                                control={createForm.control}
                                name="category"
                                label="Category"
                                options={ASSET_CATEGORIES.map((value) => ({
                                    value,
                                    label: ASSET_CATEGORY_LABELS[value],
                                }))}
                            />
                            <TextField control={createForm.control} name="serialNumber" label="Serial number" />
                            <TextField control={createForm.control} name="notes" label="Notes" multiline />
                        </FieldGroup>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={create.isPending}>
                                Create
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog
                open={Boolean(assignAssetId)}
                onOpenChange={(next) => {
                    if (!next) setAssignAssetId(null);
                }}
            >
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Assign asset</DialogTitle>
                        <DialogDescription>Choose the employee who will receive this asset.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="space-y-4"
                        onSubmit={assignForm.handleSubmit(async (values) => {
                            if (!assignAssetId) return;
                            await assign.mutateAsync({ assetId: assignAssetId, employeeId: values.employeeId });
                            assignForm.reset();
                            setAssignAssetId(null);
                        })}
                    >
                        <SelectField
                            control={assignForm.control}
                            name="employeeId"
                            label="Employee"
                            options={employeeOptions}
                        />
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setAssignAssetId(null)}>
                                Cancel
                            </Button>
                            <Button type="submit" disabled={assign.isPending}>
                                Assign
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </div>
    );
}

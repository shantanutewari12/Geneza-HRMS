"use client";

import { DownloadIcon, UploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { DataWrapper } from "@/components/layout/data-wrapper";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IdCardPreview } from "@/features/id-card/components/id-card-preview";
import {
    fileToBase64,
    useGetEmployeeIdCard,
    useUpdateBloodGroup,
    useUploadEmployeePhoto,
} from "@/features/id-card/hooks/use-id-card";

/** HR view: preview + blood group / photo maintenance for one employee. */
export function EmployeeIdCardAdmin({ employeeId }: { employeeId: string }) {
    const query = useGetEmployeeIdCard(employeeId);

    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
            <DataWrapper
                isLoading={query.isLoading}
                isError={query.isError}
                error={query.error}
                onRetry={() => void query.refetch()}
            >
                {query.data ? (
                    <div className="flex flex-col items-center gap-3">
                        <IdCardPreview data={query.data} />
                        <Button
                            variant="outline"
                            nativeButton={false}
                            render={<a href={`/api/id-card/${employeeId}/download`} />}
                        >
                            <DownloadIcon /> Download PDF
                        </Button>
                    </div>
                ) : null}
            </DataWrapper>

            {query.data ? (
                <IdCardAdminForm
                    key={`${employeeId}:${query.data.bloodGroup ?? ""}:${query.data.hasPhoto ? "1" : "0"}`}
                    employeeId={employeeId}
                    initialBloodGroup={query.data.bloodGroup ?? ""}
                />
            ) : null}
        </div>
    );
}

function IdCardAdminForm({ employeeId, initialBloodGroup }: { employeeId: string; initialBloodGroup: string }) {
    const updateBlood = useUpdateBloodGroup();
    const uploadPhoto = useUploadEmployeePhoto();
    const [bloodGroup, setBloodGroup] = useState(initialBloodGroup);
    const fileRef = useRef<HTMLInputElement>(null);

    return (
        <Card>
            <CardHeader>
                <CardTitle className="text-base">ID card details</CardTitle>
                <CardDescription>Blood group and photo appear on the digital ID card.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="space-y-2">
                    <Label htmlFor="blood-group">Blood group</Label>
                    <div className="flex gap-2">
                        <Input
                            id="blood-group"
                            value={bloodGroup}
                            onChange={(event) => setBloodGroup(event.target.value)}
                            placeholder="e.g. O-ve"
                            maxLength={16}
                        />
                        <Button
                            disabled={updateBlood.isPending}
                            onClick={() =>
                                updateBlood.mutate({
                                    employeeId,
                                    bloodGroup: bloodGroup.trim() || null,
                                })
                            }
                        >
                            Save
                        </Button>
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="photo">Profile photo (JPEG/PNG, max 2 MB)</Label>
                    <Input
                        id="photo"
                        ref={fileRef}
                        type="file"
                        accept="image/jpeg,image/png"
                        className="hidden"
                        onChange={async (event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            const fileBase64 = await fileToBase64(file);
                            uploadPhoto.mutate({
                                employeeId,
                                fileName: file.name,
                                contentType: file.type === "image/png" ? "image/png" : "image/jpeg",
                                fileBase64,
                            });
                            event.target.value = "";
                        }}
                    />
                    <Button variant="outline" disabled={uploadPhoto.isPending} onClick={() => fileRef.current?.click()}>
                        <UploadIcon /> Choose photo
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}

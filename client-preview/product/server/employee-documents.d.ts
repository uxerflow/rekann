import type { Database } from './db';
export declare function employeeDocuments(db: Database, viewerId: string, workspaceId: string, id: string): Promise<{
    hasFile: boolean;
    id: string;
    workspaceId: string;
    memberId: string;
    title: string;
    category: string;
    url: string | null;
    fileName: string | null;
    mime: string | null;
    size: number | null;
    visibleToEmployee: boolean;
    version: number;
    createdBy: string;
    createdAt: Date;
    deletedAt: Date | null;
}[]>;
export type EmployeeDocument = Awaited<ReturnType<typeof employeeDocuments>>[number];
export declare function saveEmployeeDocument(db: Database, bucket: R2Bucket | undefined, viewerId: string, raw: unknown, file?: File): Promise<{
    ok: boolean;
    id: string;
}>;
export declare function deleteEmployeeDocument(db: Database, viewerId: string, raw: unknown): Promise<{
    ok: boolean;
}>;
export declare function readEmployeeDocument(db: Database, bucket: R2Bucket | undefined, viewerId: string, workspaceId: string, id: string, documentId: string, download: boolean): Promise<Response>;

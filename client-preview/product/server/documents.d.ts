import type { Database } from './db';
export declare function listDocuments(db: Database, viewerId: string, workspaceId: string, bucket?: R2Bucket): Promise<{
    documents: {
        id: string;
        workspaceId: string;
        name: string;
        mime: string;
        size: number;
        access: "selected" | "admins" | "everyone";
        departments: string[];
        roles: string[];
        version: number;
        createdBy: string;
        createdAt: Date;
        deletedAt: Date | null;
    }[];
    admin: boolean;
    manageable: {
        id: string;
        name: string;
        mime: string;
        size: number;
        source: string;
        href: string;
    }[];
    storage: {
        company: number;
        timeOff: number;
        employee: number;
        used: number;
        limit: 50000000;
        fileLimit: 10000000;
        uploadsPaused: boolean;
        downloadsPaused: boolean;
    } | null;
    members: {
        role: import("./schema").Role;
        department: string | null;
    }[];
    departments: string[];
}>;
export type DocumentsData = Awaited<ReturnType<typeof listDocuments>>;
export type CompanyFile = DocumentsData['documents'][number];
export declare function uploadDocument(db: Database, bucket: R2Bucket | undefined, viewerId: string, raw: unknown, file: File): Promise<{
    id: string;
}>;
export declare function changeDocument(db: Database, viewerId: string, raw: unknown): Promise<{
    ok: boolean;
}>;
export declare function deleteDocument(db: Database, viewerId: string, raw: unknown): Promise<{
    ok: boolean;
}>;
export declare function readDocument(db: Database, bucket: R2Bucket | undefined, viewerId: string, workspaceId: string, documentId: string, download: boolean): Promise<Response>;

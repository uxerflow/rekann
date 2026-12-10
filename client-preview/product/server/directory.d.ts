import type { Database, Transaction } from './db';
export declare function directoryEmployees(db: Database | Transaction, viewerId: string, workspaceId: string, includeInactive?: boolean): Promise<({
    id: string;
    status: "active" | "removed";
    firstName: string;
    lastName: string;
    email: string;
    avatarKey: string | null;
    jobTitle: string;
    role: import("./schema").Role;
    employeeNumber: string | null;
    department: string | null;
    employmentType: "Full-time" | "Part-time" | "Contract" | "Internship" | "Freelance" | null;
    startDate: string | null;
} & {
    recordId?: string;
    recordStatus?: "draft" | "ready";
    status?: "active" | "removed";
})[]>;
type DirectoryRow = Awaited<ReturnType<typeof directoryEmployees>>[number];
export type DirectoryEmployee = Omit<DirectoryRow, 'status'> & {
    status?: 'active' | 'removed';
};
export {};

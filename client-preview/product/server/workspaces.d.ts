import type { Database, Transaction } from './db';
import type { Auth } from './auth';
import type { AppConfig } from './config';
import type { ManagerPermission, Role } from './schema';
export declare class AppError extends Error {
    status: number;
    constructor(status: number, message: string);
}
type Db = Database | Transaction;
type Identity = {
    id: string;
    email: string;
    name: string;
};
export declare function identity(auth: Auth, headers: Headers): Promise<Identity>;
export declare function canManage(role: Role, settings: {
    managersEnabled: boolean;
    managerPermissions: ManagerPermission[];
}, permission: ManagerPermission): boolean;
export declare function authorize(db: Db, userId: string, workspaceId: string, lock?: boolean): Promise<{
    company: {
        id: string;
        slug: string;
        name: string;
        description: string;
        country: string;
        industry: string;
        timeZone: string;
        logoKey: string | null;
        managersEnabled: boolean;
        managerPermissions: ManagerPermission[];
        createdBy: string;
        createdAt: Date;
        updatedAt: Date;
    };
    employee: {
        id: string;
        workspaceId: string;
        userId: string;
        role: Role;
        status: "active" | "removed";
        firstName: string;
        lastName: string;
        jobTitle: string;
        employeeNumber: string | null;
        department: string | null;
        employmentType: "Full-time" | "Part-time" | "Contract" | "Internship" | "Freelance" | null;
        startDate: string | null;
        phone: string;
        birthDate: string | null;
        birthPlace: string;
        avatarKey: string | null;
        profileCompleted: boolean;
        createdAt: Date;
        updatedAt: Date;
    };
}>;
export declare function limitAction(db: Database, userId: string, action: string, max?: number): Promise<void>;
export declare function bootstrap(db: Database, viewer: Identity): Promise<{
    user: Identity;
    workspaces: {
        id: string;
        slug: string;
        name: string;
        role: Role;
        profileCompleted: boolean;
    }[];
}>;
export declare function workspaceDetails(db: Database, viewer: Identity, workspaceId: string): Promise<{
    workspace: {
        id: string;
        slug: string;
        name: string;
        description: string;
        country: string;
        industry: string;
        timeZone: string;
        logoKey: string | null;
        managersEnabled: boolean;
        managerPermissions: ManagerPermission[];
        createdBy: string;
        createdAt: Date;
        updatedAt: Date;
    };
    employee: {
        id: string;
        workspaceId: string;
        userId: string;
        role: Role;
        status: "active" | "removed";
        firstName: string;
        lastName: string;
        jobTitle: string;
        employeeNumber: string | null;
        department: string | null;
        employmentType: "Full-time" | "Part-time" | "Contract" | "Internship" | "Freelance" | null;
        startDate: string | null;
        phone: string;
        birthDate: string | null;
        birthPlace: string;
        avatarKey: string | null;
        profileCompleted: boolean;
        createdAt: Date;
        updatedAt: Date;
    };
    welcomeSeenAt: Date | null;
    employees: {
        id: string;
        userId: string;
        firstName: string;
        lastName: string;
        jobTitle: string;
        role: Role;
        email: string;
        avatarKey: string | null;
        profileCompleted: boolean;
    }[];
    invitations: {
        id: string;
        email: string;
        role: Role;
        delivery: "pending" | "failed" | "sent";
        expiresAt: Date;
    }[];
    permissions: {
        admin: boolean;
        invite: boolean;
        remove: boolean;
    };
}>;
export declare function acknowledgeWelcome(db: Database, viewer: Identity): Promise<{
    ok: boolean;
}>;
export declare function workspaceBySlug(db: Database, viewer: Identity, slug: string): Promise<{
    workspace: {
        id: string;
        slug: string;
        name: string;
        description: string;
        country: string;
        industry: string;
        timeZone: string;
        logoKey: string | null;
        managersEnabled: boolean;
        managerPermissions: ManagerPermission[];
        createdBy: string;
        createdAt: Date;
        updatedAt: Date;
    };
    employee: {
        id: string;
        workspaceId: string;
        userId: string;
        role: Role;
        status: "active" | "removed";
        firstName: string;
        lastName: string;
        jobTitle: string;
        employeeNumber: string | null;
        department: string | null;
        employmentType: "Full-time" | "Part-time" | "Contract" | "Internship" | "Freelance" | null;
        startDate: string | null;
        phone: string;
        birthDate: string | null;
        birthPlace: string;
        avatarKey: string | null;
        profileCompleted: boolean;
        createdAt: Date;
        updatedAt: Date;
    };
    welcomeSeenAt: Date | null;
    employees: {
        id: string;
        userId: string;
        firstName: string;
        lastName: string;
        jobTitle: string;
        role: Role;
        email: string;
        avatarKey: string | null;
        profileCompleted: boolean;
    }[];
    invitations: {
        id: string;
        email: string;
        role: Role;
        delivery: "pending" | "failed" | "sent";
        expiresAt: Date;
    }[];
    permissions: {
        admin: boolean;
        invite: boolean;
        remove: boolean;
    };
}>;
export declare function createWorkspace(db: Database, viewer: Identity, raw: unknown): Promise<{
    id: string;
    slug: string;
}>;
export declare function updateOnboardingCompany(db: Database, viewer: Identity, raw: unknown): Promise<{
    id: string;
}>;
export declare function saveProfile(db: Database, viewer: Identity, raw: unknown): Promise<{
    ok: boolean;
}>;
export declare function tokenHash(token: string): Promise<string>;
export declare function createInvitation(db: Database, config: AppConfig, viewer: Identity, raw: unknown): Promise<{
    ok: boolean;
    inviteUrl: string;
}>;
export declare function invitationDetails(db: Database, token: string): Promise<{
    name: string;
    emailHint: string;
}>;
export declare function acceptInvitation(db: Database, viewer: Identity, raw: unknown): Promise<{
    workspaceId: string;
    profileCompleted: boolean;
}>;
export declare function revokeInvitation(db: Database, viewer: Identity, raw: unknown): Promise<{
    ok: boolean;
}>;
export declare function saveAccess(db: Database, viewer: Identity, raw: unknown): Promise<{
    ok: boolean;
}>;
export declare function changeEmployee(db: Database, viewer: Identity, raw: unknown, remove: boolean): Promise<{
    ok: boolean;
}>;
export type Bootstrap = Awaited<ReturnType<typeof bootstrap>>;
export type WorkspaceDetails = Awaited<ReturnType<typeof workspaceDetails>>;
export declare function workspaceCapacity(db: Database): Promise<{
    available: boolean;
}>;
export {};

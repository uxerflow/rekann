import type { Database, Transaction } from './db';
export declare function authorizeEmployee(db: Database | Transaction, userId: string, workspaceId: string, lock?: boolean): Promise<{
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
        managerPermissions: import("./schema").ManagerPermission[];
        createdBy: string;
        createdAt: Date;
        updatedAt: Date;
    };
    employee: {
        id: string;
        workspaceId: string;
        userId: string;
        role: import("./schema").Role;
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
export declare function employeeDetails(db: Database | Transaction, userId: string, workspaceId: string, id: string): Promise<{
    invite: {
        status: "pending" | "accepted" | "revoked";
        delivery: "pending" | "failed" | "sent";
        expiresAt: Date;
    };
    id: string;
    workspaceId: string;
    createdBy: string;
    memberId: string | null;
    invitationId: string | null;
    email: string;
    employeeNumber: string;
    status: "ready" | "draft";
    fields: {
        fullName: string;
        email: string;
        employeeNumber: string;
        phone: string;
        department: string;
        jobTitle: string;
        employmentType: "" | "Full-time" | "Part-time" | "Contract" | "Internship" | "Freelance";
        startDate: string;
        reportingManagerId: string;
        workLocation: string;
        workSchedule: string;
        attendanceMode: "Not required" | "Fixed" | "Flexible";
        role: "manager" | "employee";
        birthPlace: string;
        birthDate: string;
        nationality: string;
        gender: string;
        maritalStatus: string;
        nationalId: string;
        taxId: string;
        healthInsurance: string;
        socialInsurance: string;
        drivingLicense: string;
        address: string;
        city: string;
        province: string;
        zipCode: string;
        country: string;
        emergencyName: string;
        emergencyPhone: string;
        emergencyRelationship: string;
    };
    avatarKey: string | null;
    inactiveAt: Date | null;
    additionalContact: {
        name: string;
        phone: string;
        relationship: string;
    } | null;
    version: number;
    createdAt: Date;
    updatedAt: Date;
}>;
export type EmployeeDetails = Awaited<ReturnType<typeof employeeDetails>>;
export declare function employeeOptions(db: Database | Transaction, userId: string, workspaceId: string): Promise<{
    departments: string[];
    locations: string[];
    schedules: string[];
    managers: {
        id: string;
        name: string;
        email: string;
    }[];
    allowManager: boolean;
}>;
export declare function saveEmployee(db: Database | Transaction, userId: string, raw: unknown): Promise<{
    id: string;
    version: number;
}>;
export declare function nextEmployeeNumber(db: Database | Transaction, userId: string, workspaceId: string): Promise<{
    employeeNumber: string;
}>;

import type { Database, Transaction } from './db';
import { type PolicyView } from '../shared/company';
type Db = Database | Transaction;
export declare function getCompany(db: Db, userId: string, workspaceId: string): Promise<{
    version: number;
    profile: {
        name: string;
        description: string;
        industry: string;
        country: string;
        timeZone: string;
        companySize: string;
        addressCountry: string;
        vision: string;
        mission: string;
        founded: string;
        currency: string;
        address: string;
        city: string;
        province: string;
        zipCode: string;
        phone: string;
        email: string;
        website: string;
        instagram: string;
        x: string;
        threads: string;
        facebook: string;
    };
    departments: {
        id: string;
        name: string;
        description: string;
        managerId: string;
    }[];
    schedules: {
        id: string;
        name: string;
        timeZone: string;
        isDefault: boolean;
        days: {
            day: number;
            enabled: boolean;
            start: string;
            end: string;
            breakType: "Fixed" | "Flexible" | "None";
            breakStart: string;
            breakEnd: string;
            breakMinutes: number;
            lateMinutes: number;
        }[];
    }[];
    questions: {
        id: string;
        topic: string;
        question: string;
        answer: string;
    }[];
    topics: string[];
    people: {
        reportingManagerId: string;
        workSchedule: string;
        email: string;
        employeeNumber: string;
        employmentType: "" | "Full-time" | "Part-time" | "Contract" | "Internship" | "Freelance";
        startDate: string;
        recordId: string;
        id: string;
        firstName: string;
        lastName: string;
        jobTitle: string;
        department: string | null;
        avatarKey: string | null;
    }[];
    admin: boolean;
}>;
export type CompanyData = Awaited<ReturnType<typeof getCompany>>;
export declare function saveCompany(db: Db, userId: string, raw: unknown): Promise<{
    version: number;
}>;
export declare function listPolicies(db: Db, userId: string, workspaceId: string): Promise<{
    document: {
        title: string;
        chapters: never[];
    };
    id: string;
    version: number;
    published: boolean;
    hasChanges: boolean;
    departments: string[];
    updatedAt: string;
    canEdit: boolean;
}[]>;
export declare function getPolicy(db: Db, userId: string, workspaceId: string, id: string): Promise<PolicyView>;
export declare function savePolicy(db: Db, userId: string, raw: unknown): Promise<{
    version: number;
}>;
export declare function actOnPolicy(db: Db, userId: string, raw: unknown): Promise<{
    version: number;
}>;
export {};

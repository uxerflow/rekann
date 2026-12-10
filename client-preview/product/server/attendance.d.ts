import type { Database, Transaction } from './db';
import { type AttendanceContext } from '../shared/attendance';
type Db = Database | Transaction;
export declare function memberAttendanceContext(db: Db, workspaceId: string, memberId: string, fallbackZone: string): Promise<AttendanceContext>;
export declare function attendanceList(db: Db, viewerId: string, workspaceId: string, start?: string, end?: string, now?: Date): Promise<{
    today: string;
    timeZone: string;
    canManage: boolean;
    defaultSchedule: {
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
    } | null;
    members: {
        id: string;
        recordId: string;
        name: string;
        department: string;
        avatarKey: string | null;
        active: boolean;
        startDate: string | null;
        context: AttendanceContext;
    }[];
    rows: {
        sessions: {
            id: string;
            clockIn: string;
            clockOut: string | null;
            version: number;
            changes: import("../shared/attendance").AttendanceChange[];
        }[];
        timeOff: {
            type: string;
            duration: string;
            startTime: string | null;
            endTime: string | null;
        }[];
        status: "Not required" | "Present" | "Late" | "Not checked in" | "Working" | "Missing clock-out" | "Time off" | "Absent" | "Day off";
        minutes: number;
        target: number | null;
        lateMinutes: number;
        key: string;
        memberId: string;
        date: string;
        context: AttendanceContext;
    }[];
    hasRecords: boolean;
    range: {
        start: string;
        end: string;
    };
}>;
export type AttendanceData = Awaited<ReturnType<typeof attendanceList>>;
export type AttendanceRow = AttendanceData['rows'][number];
export declare function attendancePage(db: Db, viewerId: string, workspaceId: string, start?: string, end?: string, options?: unknown, now?: Date): Promise<{
    selectedRow: {
        sessions: {
            id: string;
            clockIn: string;
            clockOut: string | null;
            version: number;
            changes: import("../shared/attendance").AttendanceChange[];
        }[];
        timeOff: {
            type: string;
            duration: string;
            startTime: string | null;
            endTime: string | null;
        }[];
        status: "Not required" | "Present" | "Late" | "Not checked in" | "Working" | "Missing clock-out" | "Time off" | "Absent" | "Day off";
        minutes: number;
        target: number | null;
        lateMinutes: number;
        key: string;
        memberId: string;
        date: string;
        context: AttendanceContext;
    } | null;
    pagination: {
        page: number;
        pageSize: number;
        total: number;
    };
    today: string;
    timeZone: string;
    canManage: boolean;
    defaultSchedule: {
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
    } | null;
    members: {
        id: string;
        recordId: string;
        name: string;
        department: string;
        avatarKey: string | null;
        active: boolean;
        startDate: string | null;
        context: AttendanceContext;
    }[];
    rows: {
        sessions: {
            id: string;
            clockIn: string;
            clockOut: string | null;
            version: number;
            changes: import("../shared/attendance").AttendanceChange[];
        }[];
        timeOff: {
            type: string;
            duration: string;
            startTime: string | null;
            endTime: string | null;
        }[];
        status: "Not required" | "Present" | "Late" | "Not checked in" | "Working" | "Missing clock-out" | "Time off" | "Absent" | "Day off";
        minutes: number;
        target: number | null;
        lateMinutes: number;
        key: string;
        memberId: string;
        date: string;
        context: AttendanceContext;
    }[];
    hasRecords: boolean;
    range: {
        start: string;
        end: string;
    };
}>;
export type AttendancePageData = Awaited<ReturnType<typeof attendancePage>>;
export declare function saveAttendance(db: Database, viewerId: string, raw: unknown, now?: Date): Promise<{
    ok: boolean;
    recordId: string;
}>;
export {};

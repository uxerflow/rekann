import { Pool } from '@neondatabase/serverless';
import * as schema from './schema';
export declare function connectDatabase(connectionString: string): {
    db: import("drizzle-orm/neon-serverless").NeonDatabase<typeof schema> & {
        $client: Pool;
    };
    close: () => Promise<void>;
};
export type Database = ReturnType<typeof connectDatabase>['db'];
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

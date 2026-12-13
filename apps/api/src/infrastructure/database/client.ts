import 'dotenv/config';
import { Pool } from "pg";
import { drizzle } from 'drizzle-orm/node-postgres';
import { DATABASE_URL } from '../../env.js';

const pool = new Pool({
  connectionString: DATABASE_URL,
});

export const db = drizzle({ client: pool });

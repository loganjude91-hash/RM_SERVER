/**
 * Single source of truth for database connection.
 * Set MONGODB_URI (or MONGO_URI) in server/.env — change it once, all files use it.
 *
 * Atlas connection issues (e.g. querySrv ECONNREFUSED):
 * - Use MONGODB_DIRECT_URI with the "Direct connection" string from Atlas (Drivers → Node → "I have a direct connection string").
 * - Or set MONGODB_USE_PUBLIC_DNS=1 to use public DNS (8.8.8.8, 1.1.1.1) for SRV lookup.
 * - Ensure your IP is in Atlas Network Access (or use 0.0.0.0/0 for testing).
 */
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from server directory so this works when run from server/ or project root
dotenv.config({ path: join(__dirname, '..', '.env') });

/** Database URI: from .env (MONGODB_URI or MONGO_URI) or fallback. Edit only server/.env to change. */
export const MONGODB_URI =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  'mongodb://localhost:27017/RatingAdminLand';

/** Direct connection string (no SRV). Use when mongodb+srv fails with querySrv ECONNREFUSED. Get from Atlas: Connect → Drivers → "Direct connection". */
export const MONGODB_DIRECT_URI = process.env.MONGODB_DIRECT_URI || '';

/**
 * Returns the URI to use for connection. Prefers MONGODB_DIRECT_URI when set (fixes SRV/DNS issues).
 */
export function getMongoConnectionUri() {
  if (MONGODB_DIRECT_URI && MONGODB_DIRECT_URI.trim()) {
    return MONGODB_DIRECT_URI.trim();
  }
  return MONGODB_URI;
}

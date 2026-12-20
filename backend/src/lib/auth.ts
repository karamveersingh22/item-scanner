import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { Company, CompanyJWTPayload } from './types';
import { collection, ensureOwner, getCompany, type AppRole, type AppUser } from './mongo-store';

export type AuthUser = { username: string; role: AppRole; company_id: string };
function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET?.trim();
  if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32)) {
    throw new Error('JWT_SECRET must be set to at least 32 characters.');
  }
  return new TextEncoder().encode(secret || 'dev-insecure-secret-key-32-characters-minimum-for-hs256');
}
export async function hashPassword(value: string) { return bcrypt.hash(value, 12); }
export async function verifyPassword(value: string, hash: string) { return bcrypt.compare(value, hash); }

export async function signCompanyToken(user: AuthUser): Promise<string> {
  return new SignJWT({ company_id: user.company_id, username: user.username, role: user.role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuedAt().setExpirationTime('7d').sign(getJwtSecret());
}
export async function verifyCompanyToken(token: string): Promise<(CompanyJWTPayload & { role?: AppRole }) | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret(), { algorithms: ['HS256'] });
    return payload as unknown as CompanyJWTPayload & { role?: AppRole };
  } catch { return null; }
}
export type AuthResult =
  | { authenticated: true; company: Company; user: AuthUser }
  | { authenticated: false; error: string; status: number };

export async function authenticateRequest(request: Request): Promise<AuthResult> {
  const authHeader = request.headers.get('authorization');
  let token = authHeader?.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    const match = request.headers.get('cookie')?.match(/(?:^|;\s*)session=([^;]+)/);
    if (match) token = decodeURIComponent(match[1]);
  }
  if (!token) return { authenticated: false, error: 'Authentication token missing or invalid', status: 401 };
  const payload = await verifyCompanyToken(token);
  if (!payload?.company_id || !payload.username) return { authenticated: false, error: 'Invalid or expired authentication session', status: 401 };
  const ownerName = process.env.PLATFORM_ADMIN_USERNAME?.trim();
  const ownerHash = process.env.PLATFORM_ADMIN_PASSWORD_HASH?.trim();
  if (ownerName && ownerHash) await ensureOwner(ownerName, ownerHash);
  const users = await collection<AppUser>('users');
  const account = await users.findOne({ username: payload.username, company_id: payload.company_id });
  if (!account || account.status !== 'ACTIVE') return { authenticated: false, error: 'Account is disabled or no longer exists.', status: 403 };
  const storedRole = account.role;
  const user = { username: account.username, role: storedRole, company_id: account.company_id };
  const data = await getCompany();
  const company = {
    id: data._id, company_name: data.company_name, username: account.username, password_hash: '',
    status: 'ACTIVE' as const, google_drive_folder_id: null, google_drive_file_id: null,
    google_drive_file_name: null, google_drive_md5: null, google_drive_modified_time: null,
    google_refresh_token: null, active_catalog_version: data.active_catalog_version,
    data_version: data.data_version, item_count: data.item_count, last_sync_at: data.last_sync_at,
    sync_status: 'SUCCESS' as const, sync_error: null, created_at: new Date(), updated_at: new Date(),
  } as Company;
  return { authenticated: true, company, user };
}

export async function authenticateLogin(username: string, password: string) {
  const ownerName = process.env.PLATFORM_ADMIN_USERNAME?.trim();
  const ownerHash = process.env.PLATFORM_ADMIN_PASSWORD_HASH?.trim();
  if (ownerName && ownerHash) await ensureOwner(ownerName, ownerHash);
  const users = await collection<AppUser>('users');
  const account = await users.findOne({ username: username.trim() });
  if (!account || account.status !== 'ACTIVE' || !(await verifyPassword(password, account.password_hash))) return null;
  const company = await getCompany();
  return {
    user: { username: account.username, role: account.role, company_id: account.company_id },
    company: {
      id: company._id, company_name: company.company_name, username: account.username,
      password_hash: '', status: 'ACTIVE' as const, google_drive_folder_id: null,
      google_drive_file_id: null, google_drive_file_name: null, google_drive_md5: null,
      google_drive_modified_time: null, google_refresh_token: null,
      active_catalog_version: company.active_catalog_version, data_version: company.data_version,
      item_count: company.item_count, last_sync_at: company.last_sync_at,
      sync_status: 'SUCCESS' as const, sync_error: null, created_at: new Date(), updated_at: new Date(),
    } as Company,
  };
}

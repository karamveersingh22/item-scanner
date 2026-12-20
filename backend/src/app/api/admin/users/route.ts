import { NextRequest } from 'next/server';
import { authenticateRequest, hashPassword } from '@/lib/auth';
import { collection, type AppUser } from '@/lib/mongo-store';
import { apiError, apiSuccess } from '@/lib/response';

async function owner(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (!auth.authenticated) return { error: apiError(auth.error, auth.status) };
  if (auth.user.role !== 'OWNER') return { error: apiError('Only the platform owner can manage accounts.', 403) };
  return { auth };
}
export async function GET(request: NextRequest) {
  try {
    const checked = await owner(request); if ('error' in checked) return checked.error;
    const users = await collection<AppUser>('users');
    const rows = await users.find({}, { projection: { password_hash: 0 } }).sort({ username: 1 }).toArray();
    return apiSuccess(rows);
  } catch (error) { console.error('List users failed', error); return apiError('Unable to load accounts.', 503); }
}
export async function POST(request: NextRequest) {
  try {
    const checked = await owner(request); if ('error' in checked) return checked.error;
    const body = await request.json();
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role;
    if (!/^[A-Za-z0-9._-]{3,64}$/.test(username)) return apiError('Username must be 3–64 letters, numbers, dots, underscores, or hyphens.', 400);
    if (password.length < 10) return apiError('Password must be at least 10 characters.', 400);
    if (role !== 'CLIENT' && role !== 'EMPLOYEE') return apiError('Choose CLIENT or EMPLOYEE.', 400);
    await (await collection<AppUser>('users')).insertOne({ username, password_hash: await hashPassword(password), role, status: 'ACTIVE', company_id: 'company-primary', created_at: new Date() });
    return apiSuccess({ username, role }, 201);
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000) return apiError('That username is already in use.', 409);
    console.error('Create user failed', error); return apiError('Could not create account.', 503);
  }
}
export async function PATCH(request: NextRequest) {
  try {
    const checked = await owner(request); if ('error' in checked) return checked.error;
    const body = await request.json();
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || password.length < 10) return apiError('Choose an account and enter a password of at least 10 characters.', 400);
    const result = await (await collection<AppUser>('users')).updateOne({ username, role: { $ne: 'OWNER' } }, { $set: { password_hash: await hashPassword(password) } });
    if (!result.matchedCount) return apiError('Client or employee account was not found.', 404);
    return apiSuccess({ username, message: 'Password reset.' });
  } catch (error) { console.error('Reset user password failed', error); return apiError('Could not reset account password.', 503); }
}

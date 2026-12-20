import { NextRequest } from 'next/server';
import { authenticateLogin, signCompanyToken } from '@/lib/auth';
import { apiError, apiSuccess } from '@/lib/response';
import { toSafeCompany } from '@/lib/types';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { username, password } = body;

    if (!username || typeof username !== 'string' || !username.trim()) {
      return apiError('Username is required', 400);
    }

    if (!password || typeof password !== 'string') {
      return apiError('Password is required', 400);
    }

    const result = await authenticateLogin(username, password);
    if (!result) return apiError('Invalid username or password', 401);
    const token = await signCompanyToken(result.user);
    const safeCompany = toSafeCompany(result.company);

    const response = apiSuccess({
      token,
      company: safeCompany,
      user: { username: result.user.username, role: result.user.role },
    });

    // Set secure session cookie (for Company Management Web Panel)
    response.cookies.set('session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 days
      path: '/',
    });

    return response;
  } catch (error) {
    console.error('Login error:', error);
    return apiError('An error occurred during authentication', 500);
  }
}

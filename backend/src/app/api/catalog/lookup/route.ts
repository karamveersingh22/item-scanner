import { NextRequest } from 'next/server';
import { authenticateRequest } from '@/lib/auth';
import { findCatalogItem } from '@/lib/mongo-store';
import { apiError, apiSuccess } from '@/lib/response';

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.authenticated) return apiError(auth.error, auth.status);
    const code = (request.nextUrl.searchParams.get('code') || '').trim().replace(/\.0+$/, '');
    if (!code || code.length > 128) return apiError('A valid item code is required.', 400);
    const item = await findCatalogItem(code);
    return apiSuccess({ item: item ? Object.fromEntries(Object.entries(item).filter(([key]) => key !== '_id' && key !== 'version')) : null });
  } catch (error) {
    console.error('Item lookup failed:', error);
    return apiError('The shared catalog is temporarily unavailable. Please retry.', 503);
  }
}

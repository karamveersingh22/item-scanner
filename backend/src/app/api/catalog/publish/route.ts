import { NextRequest } from 'next/server';
import { authenticateRequest } from '@/lib/auth';
import { publishCatalog } from '@/lib/mongo-store';
import { apiError, apiSuccess } from '@/lib/response';

export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.authenticated) return apiError(auth.error, auth.status);
    if (auth.user.role !== 'OWNER' && auth.user.role !== 'CLIENT') return apiError('Only the owner or client uploader can publish a workbook.', 403);
    const body = await request.json();
    const previewId = typeof body.preview_id === 'string' ? body.preview_id : '';
    if (!/^[0-9a-f-]{36}$/i.test(previewId)) return apiError('Upload a workbook and review its preview first.', 400);
    const result = await publishCatalog(previewId);
    return apiSuccess({ ...result, message: `${result.item_count} items are now shared with employee phones.` });
  } catch (error) {
    console.error('Catalog publish failed:', error);
    return apiError(error instanceof Error ? error.message : 'Could not publish this workbook.', 503);
  }
}

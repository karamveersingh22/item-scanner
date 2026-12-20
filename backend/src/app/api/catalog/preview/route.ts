import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { authenticateRequest } from '@/lib/auth';
import { parseExcelBuffer, ExcelValidationError } from '@/lib/excel-parser';
import { stageCatalog } from '@/lib/mongo-store';
import { apiError, apiSuccess } from '@/lib/response';

export const runtime = 'nodejs';
const MAX_UPLOAD_BYTES = Number(process.env.MAX_UPLOAD_BYTES) || 4 * 1024 * 1024;
export async function POST(request: NextRequest) {
  try {
    const auth = await authenticateRequest(request);
    if (!auth.authenticated) return apiError(auth.error, auth.status);
    if (auth.user.role !== 'OWNER' && auth.user.role !== 'CLIENT') return apiError('Only the owner or client uploader can upload a workbook.', 403);
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return apiError('Choose an .xlsx workbook first.', 400);
    if (!file.name.toLowerCase().endsWith('.xlsx')) return apiError('Only .xlsx workbooks are accepted.', 400);
    if (file.size < 1 || file.size > MAX_UPLOAD_BYTES) return apiError(`Workbook must be between 1 byte and ${Math.round(MAX_UPLOAD_BYTES / 1024 / 1024)} MB.`, 413);
    const parsed = parseExcelBuffer(Buffer.from(await file.arrayBuffer()));
    if (!parsed.items.length) return apiError('No item rows were found in this workbook.', 400);
    if (parsed.duplicate_count > 0) return apiError(`The workbook contains ${parsed.duplicate_count} duplicate I_CODE value(s). Fix these before publishing.`, 400);
    const version = randomUUID();
    await stageCatalog(version, parsed.items, 10);
    return apiSuccess({ preview_id: version, filename: file.name, item_count: parsed.item_count,
      duplicate_count: parsed.duplicate_count, sample_rows: parsed.items.slice(0, 10),
      message: 'Preview ready. Review the sample before publishing.' });
  } catch (error) {
    const message = error instanceof ExcelValidationError ? error.message : 'Workbook preview failed. Please try again.';
    console.error('Catalog preview failed:', error);
    return apiError(message, error instanceof ExcelValidationError ? 400 : 503);
  }
}

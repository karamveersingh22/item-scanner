import { apiError } from './response';

export async function retiredEndpoint() {
  return apiError('This API feature has been retired. Use the workbook upload and publish flow.', 410);
}

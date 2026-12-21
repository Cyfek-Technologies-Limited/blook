import { categories } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// categories feature handler for this endpoint.
const endpoint = bindApi(categories, []);
export const GET = endpoint;
export const POST = endpoint;

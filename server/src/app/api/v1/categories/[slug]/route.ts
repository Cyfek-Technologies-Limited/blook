import { categories } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// categories feature handler for this endpoint.
const endpoint = bindApi(categories, ["[slug]"]);
export const GET = endpoint;
export const PATCH = endpoint;

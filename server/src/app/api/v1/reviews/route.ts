import { reviews } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// reviews feature handler for this endpoint.
const endpoint = bindApi(reviews, []);
export const GET = endpoint;
export const POST = endpoint;

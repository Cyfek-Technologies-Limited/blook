import { conversations } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// conversations feature handler for this endpoint.
const endpoint = bindApi(conversations, []);
export const GET = endpoint;
export const POST = endpoint;

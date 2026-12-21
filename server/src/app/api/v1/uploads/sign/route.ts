import { uploads } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// uploads feature handler for this endpoint.
const endpoint = bindApi(uploads, []);
export const POST = endpoint;

import { admin } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// admin feature handler for this endpoint.
const endpoint = bindApi(admin, ["settings"]);
export const GET = endpoint;
export const PUT = endpoint;

import { admin } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// admin feature handler for this endpoint.
const endpoint = bindApi(admin, ["vendors","[id]"]);
export const PATCH = endpoint;

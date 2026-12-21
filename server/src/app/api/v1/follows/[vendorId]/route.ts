import { follows } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// follows feature handler for this endpoint.
const endpoint = bindApi(follows, ["[vendorId]"]);
export const POST = endpoint;
export const DELETE = endpoint;

import { vendors } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// vendors feature handler for this endpoint.
const endpoint = bindApi(vendors, ["[id]","follow"]);
export const POST = endpoint;
export const DELETE = endpoint;

import { vendors } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// vendors feature handler for this endpoint.
const endpoint = bindApi(vendors, ["me","services","[id]"]);
export const GET = endpoint;
export const PATCH = endpoint;
export const DELETE = endpoint;

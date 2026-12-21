import { services } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// services feature handler for this endpoint.
const endpoint = bindApi(services, ["[id]"]);
export const GET = endpoint;
export const PATCH = endpoint;
export const DELETE = endpoint;

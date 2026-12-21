import { locations } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// locations feature handler for this endpoint.
const endpoint = bindApi(locations, ["[id]"]);
export const PATCH = endpoint;
export const DELETE = endpoint;

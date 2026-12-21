import { availability } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// availability feature handler for this endpoint.
const endpoint = bindApi(availability, ["exceptions","[id]"]);
export const DELETE = endpoint;

import { availability } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// availability feature handler for this endpoint.
const endpoint = bindApi(availability, ["slots"]);
export const GET = endpoint;

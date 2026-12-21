import { reports } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// reports feature handler for this endpoint.
const endpoint = bindApi(reports, []);
export const POST = endpoint;

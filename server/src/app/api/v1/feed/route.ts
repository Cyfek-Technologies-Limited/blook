import { feed } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// feed feature handler for this endpoint.
const endpoint = bindApi(feed, []);
export const GET = endpoint;

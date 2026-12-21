import { reviews } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// reviews feature handler for this endpoint.
const endpoint = bindApi(reviews, ["[id]"]);
export const PATCH = endpoint;

import { comments } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// comments feature handler for this endpoint.
const endpoint = bindApi(comments, ["[id]","replies"]);
export const POST = endpoint;

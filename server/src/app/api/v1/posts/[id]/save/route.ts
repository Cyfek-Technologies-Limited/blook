import { posts } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// posts feature handler for this endpoint.
const endpoint = bindApi(posts, ["[id]","save"]);
export const POST = endpoint;
export const DELETE = endpoint;

import { posts } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// posts feature handler for this endpoint.
const endpoint = bindApi(posts, ["[id]","comments"]);
export const GET = endpoint;
export const POST = endpoint;

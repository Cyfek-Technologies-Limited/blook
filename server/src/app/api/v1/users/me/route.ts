import { users } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// users feature handler for this endpoint.
const endpoint = bindApi(users, ["me"]);
export const GET = endpoint;
export const PATCH = endpoint;

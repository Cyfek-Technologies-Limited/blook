import { notifications } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// notifications feature handler for this endpoint.
const endpoint = bindApi(notifications, ["[id]"]);
export const PATCH = endpoint;

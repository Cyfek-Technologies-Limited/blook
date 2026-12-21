import { payments } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// payments feature handler for this endpoint.
const endpoint = bindApi(payments, ["initialize"]);
export const POST = endpoint;

import { payments } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// payments feature handler for this endpoint.
const endpoint = bindApi(payments, ["refund"]);
export const POST = endpoint;

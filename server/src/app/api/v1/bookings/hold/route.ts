import { bookings } from '@/modules/api';
import { bindApi } from '@/lib/route-handler';

// bookings feature handler for this endpoint.
const endpoint = bindApi(bookings, ["hold"]);
export const POST = endpoint;

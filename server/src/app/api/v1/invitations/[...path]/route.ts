import { invitations } from "@/modules/onboarding";
import { bindApi } from "@/lib/route-handler";

const endpoint = bindApi(invitations, ["[...path]"]);
export const GET = endpoint;
export const POST = endpoint;

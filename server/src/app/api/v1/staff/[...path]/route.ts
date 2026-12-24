import { staffWorkspace } from "@/modules/onboarding";
import { bindApi } from "@/lib/route-handler";

const endpoint = bindApi(staffWorkspace, ["[...path]"]);
export const GET = endpoint;
export const PATCH = endpoint;

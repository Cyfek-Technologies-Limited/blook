import { onboarding } from "@/modules/onboarding";
import { bindApi } from "@/lib/route-handler";

const endpoint = bindApi(onboarding, ["[...path]"]);
export const GET = endpoint;
export const POST = endpoint;
export const PUT = endpoint;
export const PATCH = endpoint;
export const DELETE = endpoint;

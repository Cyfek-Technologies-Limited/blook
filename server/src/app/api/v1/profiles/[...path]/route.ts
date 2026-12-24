import { profiles } from "@/modules/profiles";
import { bindApi } from "@/lib/route-handler";

const endpoint = bindApi(profiles, ["[...path]"]);
export const GET = endpoint;

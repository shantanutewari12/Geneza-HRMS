import "server-only";
import { getCurrentActor } from "@/server/access-control/current-actor";
import { createActionRunner } from "@/server/actions/secure-action";

/** The app's `secureAction`, bound to the real session. Every server action is built with this. */
export const secureAction = createActionRunner({ getActor: getCurrentActor });

// Session boundary: Clerk owns the session; the frontend's one duty is wiping the
// react-query cache so one account's data never renders for the next.
import { queryClient } from "./queryClient";

// Call after every successful sign-in/sign-up.
export function beginSession(): void {
  queryClient.clear();
}

// Every sign-out control routes through here with Clerk's signOut.
export async function endSession(signOut: (opts?: { redirectUrl?: string }) => Promise<unknown>, redirectTo = "/"): Promise<void> {
  queryClient.clear();
  await signOut({ redirectUrl: redirectTo });
}

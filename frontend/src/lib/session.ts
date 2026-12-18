// Session boundary: auth is an httpOnly cookie the backend owns; the frontend's one
// duty is wiping the react-query cache so one account's data never renders for the next.
import { queryClient } from "./queryClient";
import { apiPost } from "./api";
import type { Usuario } from "./auth";

// Call after every successful login. The login response already contains the
// authenticated user, so seed the auth query before navigating to protected
// routes. This avoids an immediate /auth/me request racing the Set-Cookie
// response (which previously made the UI look as though login did nothing
// until the browser was refreshed). Remove old account data but keep the
// currently executing login mutation alive.
export function beginSession(user: Usuario): void {
  // Remove data from a previous account but preserve the confirmed auth query.
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
  queryClient.setQueryData(["me"], user);
}

// Call from every sign-out control; the hard redirect resets all in-memory state.
export async function endSession(redirectTo: string = "/login"): Promise<void> {
  try {
    await apiPost("/auth/logout");
  } finally {
    queryClient.clear();
    window.location.assign(redirectTo);
  }
}

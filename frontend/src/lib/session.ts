import { queryClient } from "./queryClient";

export function beginSession(): void {
  queryClient.clear();
}
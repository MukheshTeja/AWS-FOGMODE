import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { Context, type Network, type State } from "../data";
import fixtures from "./fixtures.json";

export const network = {
  ...fixtures.network,
  demo: true,
} as unknown as Network;
export const state = fixtures.state as unknown as State;
export const replays = fixtures.replays;

export function respond(routes: Record<string, unknown>) {
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    const key = Object.keys(routes).find((k) => url.includes(k));
    return new Response(JSON.stringify(key ? routes[key] : {}), {
      status: key ? 200 : 404,
    });
  });
}

export function renderAt(
  path: string,
  pattern: string,
  element: ReactNode,
  value: Partial<{ net: Network; state: State }> = {},
) {
  const run = vi.fn(async (fn: () => Promise<void>) => fn());
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Context.Provider
          value={{
            net: value.net ?? network,
            state: value.state ?? state,
            run,
            busy: false,
            notify: vi.fn(),
          }}
        >
          <Routes>
            <Route path={pattern} element={element} />
          </Routes>
        </Context.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, run };
}

import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { silenceAbortedViewTransitions } from "./lib/view-transitions";

// An aborted page transition isn't an app error; keep it out of the error capture.
silenceAbortedViewTransitions();

export const getRouter = () => {
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Cross-fades between pages where the browser supports View Transitions.
    // The animation itself (and its reduced-motion opt-out) lives in styles.css.
    // Only a real page change animates: filters, search, paging and opening a detail
    // panel only change the address's query, and must update instantly, not fade.
    defaultViewTransition: {
      types: ({ pathChanged }) => (pathChanged ? ["page"] : false),
    },
    defaultPreloadStaleTime: 0,
  });

  return router;
};

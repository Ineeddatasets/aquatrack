/**
 * Page transitions (see `defaultViewTransition` in router.tsx) are started by the
 * router with `document.startViewTransition(...)`, which ignores the object it
 * returns. When a transition is aborted, which is normal and harmless (the tab is
 * hidden, or a second navigation starts before the first finishes), that object's
 * promises reject with no one listening. The rejection then shows up in the
 * console and in this app's unhandled-rejection capture as if it were a fault.
 *
 * Wrapping the call once attaches the missing handlers. The transition itself is
 * returned untouched, so behaviour is unchanged.
 */

type TransitionPromises = {
  ready?: Promise<unknown>;
  finished?: Promise<unknown>;
  updateCallbackDone?: Promise<unknown>;
};

type StartViewTransition = (...args: never[]) => TransitionPromises;

let applied = false;

export function silenceAbortedViewTransitions(): void {
  if (applied || typeof document === "undefined") return;
  const native = (document as unknown as { startViewTransition?: StartViewTransition })
    .startViewTransition;
  if (typeof native !== "function") return;
  applied = true;

  const ignore = () => undefined;
  const wrapped: StartViewTransition = (...args) => {
    const transition = native.apply(document, args);
    transition.ready?.catch(ignore);
    transition.finished?.catch(ignore);
    transition.updateCallbackDone?.catch(ignore);
    return transition;
  };

  (document as unknown as { startViewTransition: StartViewTransition }).startViewTransition =
    wrapped;
}

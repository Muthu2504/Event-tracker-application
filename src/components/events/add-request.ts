/** The bar can be ready before the page under it. A request to add made in between is kept until the page listens. */
let waiting = false;

export function requestAdd() {
  // The page answers by cancelling the event; if nobody did, nobody was listening yet.
  waiting = window.dispatchEvent(new Event('pinned:add', { cancelable: true }));
}

/** Calls `add` for every request, including one that came early. Returns how to stop. */
export function onAddRequest(add: () => void) {
  const listener = (e: Event) => {
    e.preventDefault();
    add();
  };
  window.addEventListener('pinned:add', listener);
  if (waiting) {
    waiting = false;
    add();
  }
  return () => window.removeEventListener('pinned:add', listener);
}

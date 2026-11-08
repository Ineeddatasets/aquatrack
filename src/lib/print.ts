/**
 * Shared browser-print helper.
 *
 * Renders a standalone HTML document inside a hidden iframe and opens the
 * browser print dialog against it. Printing from an iframe (rather than the
 * live page) keeps the app shell — sidebar, topbar, nav — out of the sheet and
 * lets each document own its own @page size, which is what makes an 80mm
 * receipt and an A4 report coexist.
 */

/** Escapes a value for safe interpolation into an HTML document. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;",
  );
}

/**
 * Opens the print dialog for a complete HTML document.
 * Resolves once the dialog has been handed to the browser.
 */
export function printHtmlDocument(html: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof document === "undefined") {
      resolve();
      return;
    }

    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);

    const cleanup = () => {
      window.setTimeout(() => frame.remove(), 1000);
    };

    // Guard against browsers where onload never fires.
    const timeout = window.setTimeout(() => {
      cleanup();
      reject(new Error("Printing timed out while preparing the sheet."));
    }, 5000);

    frame.onload = () => {
      window.clearTimeout(timeout);
      const win = frame.contentWindow;
      if (!win) {
        cleanup();
        reject(new Error("Could not access the print window."));
        return;
      }
      win.focus();
      win.print();
      cleanup();
      resolve();
    };

    const doc = frame.contentDocument;
    if (!doc) {
      window.clearTimeout(timeout);
      frame.remove();
      reject(new Error("Could not create the print document."));
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();
  });
}

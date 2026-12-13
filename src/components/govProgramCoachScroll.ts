/** Scroll Research tab so the coached Queue button is in the readable area. */
export function scrollGovResearchCoachAnchor(anchorId: string): void {
  const el = document.getElementById(anchorId);
  if (!el) return;

  const root = el.closest(
    ".research-view.hub-synced-tab-view .hub-synced-tab-scroll-body",
  ) as HTMLElement | null;

  if (root) {
    const rootRect = root.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const pad = 28;
    const targetTop =
      elRect.top -
      rootRect.top -
      Math.max(0, (root.clientHeight - elRect.height) / 2 - pad);
    if (
      elRect.top < rootRect.top + pad ||
      elRect.bottom > rootRect.bottom - pad
    ) {
      root.scrollTop += targetTop;
    }
    return;
  }

  el.scrollIntoView({
    block: "center",
    inline: "nearest",
    behavior: "auto",
  });
}

/** Scroll Secretary Job view so growth-report coach anchors sit in the readable area. */
export function scrollGovJobReportCoachAnchor(anchorId: string): void {
  const el = document.getElementById(anchorId);
  if (!el) return;

  const root = el.closest(
    ".secretary-view.hub-synced-tab-view .hub-synced-tab-scroll-body",
  ) as HTMLElement | null;

  if (root) {
    const rootRect = root.getBoundingClientRect();
    const elRect = el.getBoundingClientRect();
    const pad = 28;
    const targetTop =
      elRect.top -
      rootRect.top -
      Math.max(0, (root.clientHeight - elRect.height) / 2 - pad);
    if (
      elRect.top < rootRect.top + pad ||
      elRect.bottom > rootRect.bottom - pad
    ) {
      root.scrollTop += targetTop;
    }
    return;
  }

  el.scrollIntoView({
    block: "center",
    inline: "nearest",
    behavior: "auto",
  });
}

export function govJobReportCoachAnchorNeedsScroll(anchorId: string): boolean {
  return (
    anchorId === "gov-coach-anchor-job-report-dismiss" ||
    anchorId === "gov-coach-anchor-job-reports-tab"
  );
}

export function govResearchCoachAnchorNeedsScroll(anchorId: string): boolean {
  return anchorId.startsWith("gov-coach-anchor-research-queue-");
}
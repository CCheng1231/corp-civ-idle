import { describe, expect, it } from "vitest";
import { isVisibleLogEntry, logEntryCard } from "./logbook";
import type { LogEntry } from "./types";

function entry(partial: Partial<LogEntry> & Pick<LogEntry, "summary" | "category">): LogEntry {
  return {
    id: "log-1",
    at: Date.parse("2026-12-15T20:52:00"),
    officeId: "hq",
    ...partial,
  };
}

describe("isVisibleLogEntry", () => {
  it("keeps jobs and drops build, sell, and recruit rows", () => {
    expect(
      isVisibleLogEntry({
        category: "job_complete",
        summary: "Crew returned from Grid transformer repair",
      }),
    ).toBe(true);
    expect(
      isVisibleLogEntry({
        category: "job_engage",
        summary: "Engaged: Grid transformer repair",
      }),
    ).toBe(false);
    expect(
      isVisibleLogEntry({
        category: "job_complete",
        summary: "Shift complete: Grid transformer repair",
      }),
    ).toBe(false);
    expect(
      isVisibleLogEntry({
        category: "job_complete",
        summary: "Job completed: Grid transformer repair",
      }),
    ).toBe(false);
    expect(isVisibleLogEntry({ category: "research_complete" })).toBe(true);
    expect(isVisibleLogEntry({ category: "structure_upgrade" })).toBe(false);
    expect(isVisibleLogEntry({ category: "structure_complete" })).toBe(false);
    expect(isVisibleLogEntry({ category: "structure_sell" })).toBe(false);
    expect(isVisibleLogEntry({ category: "recruit" })).toBe(false);
    expect(isVisibleLogEntry({ category: "recruit_cancel" })).toBe(false);
  });
});

describe("logEntryCard", () => {
  it("shows the contract, payout, and crew on a crew-return row", () => {
    const shift = entry({
      id: "shift",
      category: "job_complete",
      summary: "Shift complete: Grid transformer repair",
      gained: { cash: 1240 },
      impacts: ["Full shift payout", "2× Field Tech"],
    });
    const returned = entry({
      category: "job_complete",
      summary: "Crew returned from Grid transformer repair",
      impacts: ["2× Field Tech", "Back at office"],
      at: shift.at + 1000,
    });

    const deployed = entry({
      id: "deploy",
      category: "job_engage",
      summary: "Engaged: Grid transformer repair",
      at: shift.at - 1000,
      impacts: [
        "2× Field Tech",
        "40 supply · 4 hex round trip",
        "Shift ~3 hr once on site",
      ],
    });

    const card = logEntryCard(returned, [returned, shift, deployed]);
    expect(card.kicker).toBe("Crew returned · HQ");
    expect(card.title).toBe("Grid transformer repair");
    expect(card.facts.map((fact) => fact.text)).toEqual([
      "$1.24K",
      "~3 hr shift",
      "2× Field Tech",
    ]);
    expect(card.facts[0]?.emphasis).toBe("cash");
  });

  it("keeps a quit note and drops the category chip wording", () => {
    const card = logEntryCard(
      entry({
        category: "job_complete",
        summary: "Shift complete: Night patrol",
        gained: { cash: 80 },
        impacts: ["Full shift payout", "1× Guard", "1 Guard quit — insufficient security"],
      }),
    );
    expect(card.kicker).toBe("Shift complete · HQ");
    expect(card.title).toBe("Night patrol");
    expect(card.facts.map((fact) => fact.text)).toEqual([
      "$80",
      "1× Guard",
      "1 Guard quit — insufficient security",
    ]);
  });

  it("leaves non-job rows as a single title plus costs", () => {
    const card = logEntryCard(
      entry({
        category: "research_complete",
        summary: "Branch Management completed",
        officeId: undefined,
      }),
    );
    expect(card.kicker).toBeNull();
    expect(card.title).toBe("Branch Management completed");
    expect(card.facts).toEqual([]);
  });
});

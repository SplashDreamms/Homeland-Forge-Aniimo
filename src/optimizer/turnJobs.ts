// Assign recipes that may take turns to physical facility units of any type.
// Ported from core-engine

import type { PlanStep } from './models';

export interface TurnJob {
  item: string;
  cycle: number;
  rate: number;
}

export function allocateTurnJobs(rows: PlanStep[], owned: number): TurnJob[][] {
  const usable = rows
    .filter((row) => (row.cycle_time ?? 0) > 0 && row.item_name !== null)
    .map((row) => ({
      item: row.item_name as string,
      cycle: row.cycle_time as number,
      busy: Math.max(0, row.busy_units ?? row.facility_count),
      units: Math.max(0, row.facility_count || 0),
    }))
    .filter((row) => row.busy > 1e-9);

  if (owned <= 0) return [];
  if (usable.length === 0) return Array.from({ length: owned }, () => []);

  const totalBusy = usable.reduce((sum, row) => sum + row.busy, 0);
  const requested = usable.reduce((sum, row) => sum + row.units, 0);
  const count = Math.min(owned, Math.max(Math.ceil(totalBusy - 1e-6), requested));
  const machines: Array<{ busy: number; jobs: TurnJob[] }> = Array.from({ length: count }, () => ({
    busy: 0,
    jobs: [],
  }));

  const fractions: typeof usable = [];
  let nextEmpty = 0;
  for (const row of usable) {
    let remaining = row.busy;
    while (remaining >= 1 - 1e-6 && nextEmpty < machines.length) {
      machines[nextEmpty].busy = 1;
      machines[nextEmpty].jobs.push({ item: row.item, cycle: row.cycle, rate: 1 / row.cycle });
      nextEmpty++;
      remaining -= 1;
    }
    if (remaining > 1e-6) {
      fractions.push({ ...row, busy: remaining });
    }
  }

  for (const row of fractions) {
    let remaining = row.busy;
    if (nextEmpty < machines.length) {
      machines[nextEmpty].busy = remaining;
      machines[nextEmpty].jobs.push({ item: row.item, cycle: row.cycle, rate: remaining / row.cycle });
      nextEmpty++;
      continue;
    }
    for (const machine of machines) {
      const share = Math.min(remaining, 1 - machine.busy);
      if (share <= 1e-6) continue;
      machine.busy += share;
      machine.jobs.push({ item: row.item, cycle: row.cycle, rate: share / row.cycle });
      remaining -= share;
      if (remaining <= 1e-6) break;
    }
  }

  while (machines.length < owned) machines.push({ busy: 0, jobs: [] });
  return machines.map((m) => m.jobs);
}

export function allocateTurnFacilities(
  steps: PlanStep[],
  ownedFor: (facility: string) => number,
  takesTurnsFn: (step: PlanStep) => boolean,
): Map<string, TurnJob[][]> {
  const facilities = new Set(steps.filter(takesTurnsFn).map((step) => step.facility));
  const rowsByFacility = new Map<string, PlanStep[]>();
  for (const step of steps) {
    if (!facilities.has(step.facility)) continue;
    const list = rowsByFacility.get(step.facility) ?? [];
    list.push(step);
    rowsByFacility.set(step.facility, list);
  }
  const result = new Map<string, TurnJob[][]>();
  for (const [facility, rows] of rowsByFacility) {
    result.set(facility, allocateTurnJobs(rows, ownedFor(facility)));
  }
  return result;
}

export function redistributeTurnFacilityRows(
  steps: PlanStep[],
  ownedFor: (facility: string) => number,
  takesTurnsFn: (step: PlanStep) => boolean,
): PlanStep[] {
  const allocations = allocateTurnFacilities(steps, ownedFor, takesTurnsFn);
  const idleByFacility = new Map<string, number>();
  for (const [facility, units] of allocations) {
    idleByFacility.set(facility, units.filter((jobs) => jobs.length === 0).length);
  }
  const idleShown = new Set<string>();

  return steps.flatMap((step) => {
    if (!allocations.has(step.facility) || step.status === 'producing') return [step];
    const idle = idleByFacility.get(step.facility) ?? 0;
    if (idle <= 0 || idleShown.has(step.facility)) return [];
    idleShown.add(step.facility);
    return [{ ...step, facility_count: idle }];
  });
}

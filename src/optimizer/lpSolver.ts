// CPLEX LP model builder and HiGHS WASM solver adapter

export type OptimizationDirection = 'Maximize' | 'Minimize';
export type ComparisonOp = '<=' | '>=' | '=';

export interface HighsColumnResult {
  Index: number;
  Lower: number;
  Upper: number | null;
  Type?: string;
  Primal?: number;
  Name?: string;
}

export interface HighsSolveResult {
  Status: string;
  ObjectiveValue?: number;
  Columns?: Record<string, HighsColumnResult>;
}

export interface HighsOptions {
  mip_rel_gap?: number;
  time_limit?: number;
  presolve?: 'on' | 'off' | 'choose';
  mip_feasibility_tolerance?: number;
  output_flag?: boolean;
  log_to_console?: boolean;
}

export interface HighsInstance {
  solve(lpText: string, options?: HighsOptions): HighsSolveResult;
}

let activeHighs: HighsInstance | null = null;

export function setActiveHighs(instance: HighsInstance): void {
  activeHighs = instance;
}

export function getActiveHighs(): HighsInstance | null {
  return activeHighs;
}

export function solveLpWithHighs(
  lpText: string,
  options: HighsOptions = {},
  instance: HighsInstance | null = activeHighs,
): HighsSolveResult | null {
  if (!instance) {
    throw new Error('HiGHS solver is not initialized.');
  }
  const mergedOpts: HighsOptions = {
    output_flag: false,
    log_to_console: false,
    ...options,
  };
  let result = instance.solve(lpText, mergedOpts);
  if (result.Status === 'Infeasible' && mergedOpts.presolve !== 'off') {
    result = instance.solve(lpText, { ...mergedOpts, presolve: 'off' });
  }
  return result;
}

export interface LpConstraint {
  terms: Array<[number, number]>;
  op: ComparisonOp;
  rhs: number;
}

/**
 * Lightweight CPLEX LP model builder that matches microlp/exact.rs ergonomics,
 * deduplicating repeated variable occurrences in constraints cleanly.
 */
export class LpModelBuilder {
  direction: OptimizationDirection;
  objective: number[] = [];
  bounds: Array<[number, number]> = [];
  varTypes: Array<'Continuous' | 'Integer' | 'Binary'> = [];
  constraints: LpConstraint[] = [];

  constructor(direction: OptimizationDirection = 'Maximize') {
    this.direction = direction;
  }

  addVar(objCoeff: number, lo: number, hi: number, kind: 'Continuous' | 'Integer' | 'Binary' = 'Continuous'): number {
    const idx = this.objective.length;
    this.objective.push(objCoeff);
    this.bounds.push([lo, hi]);
    this.varTypes.push(kind);
    return idx;
  }

  addBinaryVar(objCoeff: number): number {
    return this.addVar(objCoeff, 0, 1, 'Binary');
  }

  addIntegerVar(objCoeff: number, lo: number, hi: number): number {
    return this.addVar(objCoeff, lo, hi, 'Integer');
  }

  addConstraint(terms: Array<[number, number]>, op: ComparisonOp, rhs: number): void {
    const merged = new Map<number, number>();
    for (const [v, c] of terms) {
      merged.set(v, (merged.get(v) ?? 0) + c);
    }
    const clean: Array<[number, number]> = [];
    for (const [v, c] of merged) {
      if (Math.abs(c) > 1e-15) {
        clean.push([v, c]);
      }
    }
    if (clean.length === 0) {
      const violated =
        (op === '<=' && rhs < -1e-12) ||
        (op === '>=' && rhs > 1e-12) ||
        (op === '=' && Math.abs(rhs) > 1e-12);
      if (violated && this.objective.length > 0) {
        this.constraints.push({ terms: [[0, 0]], op, rhs });
      }
      return;
    }
    this.constraints.push({ terms: clean, op, rhs });
  }

  private fmtTerm(c: number, v: number): string {
    return `${c < 0 ? '-' : '+'} ${Math.abs(c)} x${v}`;
  }

  toLpString(relaxed = false): string {
    const lines: string[] = [];
    lines.push(this.direction);
    let objStr = ' obj:';
    let hasObj = false;
    for (let v = 0; v < this.objective.length; v++) {
      const c = this.objective[v];
      if (c !== 0) {
        objStr += ' ' + this.fmtTerm(c, v);
        hasObj = true;
      }
    }
    if (!hasObj) {
      objStr += this.objective.length > 0 ? ' + 0 x0' : ' 0';
    }
    lines.push(objStr);
    lines.push('Subject To');
    for (let k = 0; k < this.constraints.length; k++) {
      const { terms, op, rhs } = this.constraints[k];
      const lhs = terms.map(([v, c]) => this.fmtTerm(c, v)).join(' ');
      lines.push(` c${k}: ${lhs} ${op} ${rhs}`);
    }
    lines.push('Bounds');
    for (let v = 0; v < this.bounds.length; v++) {
      const [lo, hi] = this.bounds[v];
      if (Number.isFinite(hi)) {
        lines.push(` ${lo} <= x${v} <= ${hi}`);
      } else {
        lines.push(` x${v} >= ${lo}`);
      }
    }
    if (!relaxed) {
      const generals: number[] = [];
      for (let v = 0; v < this.varTypes.length; v++) {
        if (this.varTypes[v] === 'Integer' || this.varTypes[v] === 'Binary') {
          generals.push(v);
        }
      }
      if (generals.length > 0) {
        lines.push('General');
        for (const v of generals) {
          lines.push(` x${v}`);
        }
      }
    }
    lines.push('End');
    return lines.join('\n') + '\n';
  }

  solve(options: HighsOptions = {}, instance: HighsInstance | null = activeHighs): {
    status: string;
    optimal: boolean;
    feasible: boolean;
    objective: number;
    values: number[];
  } | null {
    const lp = this.toLpString(false);
    const result = solveLpWithHighs(lp, options, instance);
    if (!result) return null;
    const optimal = result.Status === 'Optimal';
    const feasible = optimal || result.Status === 'Time limit reached';
    if (!feasible || !Number.isFinite(result.ObjectiveValue) || !result.Columns) {
      return null;
    }
    const values = new Array<number>(this.objective.length);
    for (let i = 0; i < this.objective.length; i++) {
      values[i] = result.Columns[`x${i}`]?.Primal ?? 0;
    }
    return {
      status: result.Status,
      optimal,
      feasible,
      objective: result.ObjectiveValue ?? 0,
      values,
    };
  }
}

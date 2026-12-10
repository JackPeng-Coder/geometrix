export type CasOperation =
  | 'simplify'
  | 'expand'
  | 'factor'
  | 'derivative'
  | 'integral'
  | 'definite'
  | 'limit'
  | 'series'
  | 'solve'
  | 'system'
  | 'inequality'
  | 'evaluate';

export interface CasOptions {
  variable?: string;
  order?: number;
  lower?: string;
  upper?: string;
  point?: string;
}

export interface CasResult {
  ok: boolean;
  operation: CasOperation;
  input: string;
  output: string;
  latex: string;
  steps: string[];
  error?: string;
}

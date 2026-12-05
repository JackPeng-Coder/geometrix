export type CasOperation =
  | 'simplify'
  | 'expand'
  | 'factor'
  | 'derivative'
  | 'integral'
  | 'definite'
  | 'solve'
  | 'evaluate';

export interface CasOptions {
  variable?: string;
  order?: number;
  lower?: string;
  upper?: string;
}

export interface CasResult {
  ok: boolean;
  operation: CasOperation;
  input: string;
  output: string;
  latex: string;
  error?: string;
}

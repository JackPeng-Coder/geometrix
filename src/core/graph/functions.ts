import type { GraphExpression } from '../document/types';
import type { CustomFunctionDefinition } from '../math/ast';
import { FUNCTION_NAMES } from '../math';

/** Collects valid `f(x) = ...` rows for parser/compiler call resolution. */
export function collectFunctionDefinitions(
  expressions: GraphExpression[],
): Record<string, CustomFunctionDefinition> {
  const definitions: Record<string, CustomFunctionDefinition> = {};
  for (const expression of expressions) {
    const source = expression.source
      .trim()
      .replace(/\{[^{}]*\}\s*$/, '')
      .trim();
    const match = /^([a-zA-Z][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*=\s*(.+)$/s.exec(source);
    if (!match) continue;
    const name = match[1]!;
    const lower = name.toLowerCase();
    const parameters = (match[2] ?? '')
      .split(',')
      .map((parameter) => parameter.trim())
      .filter(Boolean);
    if (
      parameters.length === 0 ||
      parameters.some((parameter) => !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(parameter)) ||
      new Set(parameters).size !== parameters.length ||
      ['x', 'y', 't', 'theta', 'r'].includes(lower) ||
      FUNCTION_NAMES.some((builtin) => builtin.toLowerCase() === lower)
    ) {
      continue;
    }
    definitions[lower] = { name, parameters, body: (match[3] ?? '').trim() };
  }
  return definitions;
}

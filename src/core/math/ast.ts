export type BinaryOperator = '+' | '-' | '*' | '/' | '^';
export type ComparisonOperator = '<' | '<=' | '>' | '>=' | '=' | '!=';
export type LogicalOperator = 'and' | 'or';

export interface NumberNode {
  type: 'number';
  value: number;
}

export interface VariableNode {
  type: 'variable';
  name: string;
}

export interface BinaryNode {
  type: 'binary';
  op: BinaryOperator;
  left: AstNode;
  right: AstNode;
}

export interface UnaryNode {
  type: 'unary';
  op: '+' | '-';
  operand: AstNode;
}

export interface CallNode {
  type: 'call';
  name: string;
  args: AstNode[];
}

export interface PostfixNode {
  type: 'postfix';
  op: '!' | '%';
  operand: AstNode;
}

export interface ChainNode {
  type: 'chain';
  operators: ComparisonOperator[];
  operands: AstNode[];
}

export interface LogicalNode {
  type: 'logical';
  op: LogicalOperator;
  left: AstNode;
  right: AstNode;
}

export interface ListNode {
  type: 'list';
  items: AstNode[];
}

export type AstNode =
  | NumberNode
  | VariableNode
  | BinaryNode
  | UnaryNode
  | CallNode
  | PostfixNode
  | ChainNode
  | LogicalNode
  | ListNode;

export interface ParseError {
  message: string;
  position: number;
  length: number;
  hint?: string;
}

export type ParseResult =
  { ok: true; ast: AstNode; source: string } | { ok: false; error: ParseError; source: string };

export type AngleMode = 'rad' | 'deg';

export interface CompileOptions {
  angleMode?: AngleMode;
  functions?: Record<string, CustomFunctionDefinition>;
}

export interface CustomFunctionDefinition {
  name: string;
  parameters: string[];
  body: string;
}

export interface CompiledExpression {
  evaluate: (values: number[]) => number;
  variables: string[];
  source: string;
  ast: AstNode;
}

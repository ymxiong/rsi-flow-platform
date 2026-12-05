import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const DATA_PATH = join(process.cwd(), 'public', 'math_calc.jsonl');

type RawTask = {
  id: number;
  context: string;
  input: string;
  answer: number[];
  options?: unknown[];
};

export type TaskSummary = {
  id: number;
  index: number;
  question: string;
  expressionStart: string;
  expressionEnd: string;
  contextLength: number;
  termCount: number;
  stepCount: number;
  mismatchCount: number;
  firstMismatch: number | null;
  initialValue: number;
  finalValue: number;
  referenceFinal: number | null;
  steps: { step: number; operation: string; calculated: number; expected: number | null; matches: boolean }[];
};

export async function readTasks(): Promise<RawTask[]> {
  const text = await readFile(DATA_PATH, 'utf8');
  return text.split(/\r?\n/).filter((line) => line.trim()).map((line, index) => {
    try {
      const row: unknown = JSON.parse(line);
      if (!row || typeof row !== 'object') throw new Error('不是 JSON 对象');
      const task = row as Partial<RawTask>;
      if (typeof task.id !== 'number' || typeof task.context !== 'string'
        || typeof task.input !== 'string' || !Array.isArray(task.answer)) {
        throw new Error('缺少 id、context、input 或 answer');
      }
      return task as RawTask;
    } catch (error) {
      throw new Error(`math_calc.jsonl 第 ${index + 1} 行解析失败：${String(error)}`);
    }
  });
}

export function summarizeTask(task: RawTask, index: number): TaskSummary {
  // Only arithmetic tokens are interpreted; no eval of dataset content.
  const parts = task.context.match(/\d+|[+-]/g) ?? [];
  const first = Number(parts[0]);
  let calculated = first;
  let mismatchCount = 0;
  let firstMismatch: number | null = null;
  const steps: TaskSummary['steps'] = [];
  let stepCount = 0;
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const operator = parts[i];
    const operand = Number(parts[i + 1]);
    if ((operator !== '+' && operator !== '-') || !Number.isFinite(operand)) break;
    calculated += operator === '+' ? operand : -operand;
    const expected = typeof task.answer[stepCount] === 'number' ? task.answer[stepCount] : null;
    const matches = expected === calculated;
    if (!matches) {
      mismatchCount += 1;
      if (firstMismatch === null) firstMismatch = stepCount + 1;
    }
    if (steps.length < 5) steps.push({ step: stepCount + 1, operation: `${operator} ${operand}`, calculated, expected, matches });
    stepCount += 1;
  }
  // Missing or extra reference results are also mismatches.
  mismatchCount += Math.abs(task.answer.length - stepCount);
  if (firstMismatch === null && task.answer.length !== stepCount) firstMismatch = Math.min(task.answer.length, stepCount) + 1;
  return {
    id: task.id, index, question: task.input,
    expressionStart: task.context.slice(0, 140), expressionEnd: task.context.slice(-100),
    contextLength: task.context.length, termCount: stepCount + 1, stepCount,
    mismatchCount, firstMismatch, initialValue: first, finalValue: calculated,
    referenceFinal: typeof task.answer.at(-1) === 'number' ? task.answer.at(-1)! : null,
    steps,
  };
}

export async function getTaskSummaries(): Promise<TaskSummary[]> {
  const tasks = await readTasks();
  return tasks.map(summarizeTask);
}

export async function getTaskContext(index: number): Promise<{ id: number; context: string } | null> {
  const tasks = await readTasks();
  const task = tasks[index];
  return task ? { id: task.id, context: task.context } : null;
}

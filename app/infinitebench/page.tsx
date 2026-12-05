import InfiniteBenchPage from '@/src/xpages/InfiniteBench';
import { getTaskSummaries } from '@/src/infinitebench/data';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const result = await getTaskSummaries().then(
    (tasks) => ({ tasks, error: null }),
    (error: unknown) => ({ tasks: null, error: error instanceof Error ? error.message : String(error) }),
  );
  if (result.error !== null) {
    return <main style={{ padding: 32, fontFamily: 'sans-serif' }}>
      <h1>InfiniteBench 数据集读取失败</h1>
      <p>请确认 public/math_calc.jsonl 存在且内容为有效的 JSONL。</p>
      <pre>{result.error}</pre>
    </main>;
  }
  return <InfiniteBenchPage tasks={result.tasks ?? []} />;
}

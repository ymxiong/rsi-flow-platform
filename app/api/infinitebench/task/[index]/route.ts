import { getTaskContext } from '@/src/infinitebench/data';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ index: string }> }) {
  const { index } = await params;
  if (!/^(0|[1-9]\d*)$/.test(index)) return Response.json({ error: '无效任务编号' }, { status: 400 });
  try {
    const task = await getTaskContext(Number(index));
    if (!task) return Response.json({ error: '任务不存在' }, { status: 404 });
    return Response.json(task, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: '数据文件不可读取' }, { status: 500 });
  }
}

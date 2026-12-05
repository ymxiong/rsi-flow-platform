'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalculatorOutlined, CheckCircleOutlined, CloseCircleOutlined, FileTextOutlined } from '@ant-design/icons';
import type { TaskSummary } from '@/src/infinitebench/data';
import FlowDiagram from './FlowDiagram';
import styles from './index.module.css';

const PAGE_SIZE = 3;

type ContextState = { text?: string; loading?: boolean; error?: string };

function TaskFlow({ task, contextState, onLoad }: { task: TaskSummary; contextState?: ContextState; onLoad: () => void }) {
  const verified = task.mismatchCount === 0;
  return <article className={styles.flowCard} aria-label={`任务 ${task.id} 流程结构`}>
    <div className={styles.cardHeader}>
      <div className={styles.titleGroup}><span className={styles.flowIcon}><CalculatorOutlined /></span>
        <div><h3>Math Calc · 任务 #{task.id}</h3><span>{task.stepCount.toLocaleString()} 步运算 · {task.contextLength.toLocaleString()} 字符长上下文</span></div>
      </div>
      <span className={`${styles.status} ${verified ? styles.pass : styles.fail}`}>
        {verified ? <CheckCircleOutlined /> : <CloseCircleOutlined />}{verified ? '参考校验通过' : `${task.mismatchCount} 处不一致`}
      </span>
    </div>
    <div className={styles.flowViewport}><FlowDiagram task={task} /></div>
    <div className={styles.cardFooter}>
      <span>算式预览：<code>{task.expressionStart.slice(0, 90)}…</code></span>
      <button type="button" onClick={onLoad} disabled={contextState?.loading}>
        {contextState?.text ? '收起完整算式' : contextState?.loading ? '正在读取…' : '查看完整算式与前 5 步'}
      </button>
    </div>
    {contextState?.error && <p className={styles.error}>{contextState.error}</p>}
    {contextState?.text && <div className={styles.details}>
      <div className={styles.steps}><strong>前 5 步校验</strong>
        {task.steps.map((step) => <span key={step.step}>#{step.step} {step.operation} → {step.calculated}（参考 {step.expected ?? '缺失'}）{step.matches ? '✓' : '✕'}</span>)}
      </div>
      <div><strong>完整表达式</strong><pre>{contextState.text}</pre></div>
    </div>}
  </article>;
}

export default function InfiniteBenchPage({ tasks }: { tasks: TaskSummary[] }) {
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [contexts, setContexts] = useState<Record<number, ContextState>>({});
  const pageCount = Math.ceil(tasks.length / PAGE_SIZE);
  const visible = tasks.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const filtered = useMemo(() => tasks.filter((task) => `#${task.id}`.includes(query.trim()) || String(task.index + 1).includes(query.trim())), [tasks, query]);

  const toggleContext = async (task: TaskSummary) => {
    if (contexts[task.index]?.loading) return;
    if (contexts[task.index]?.text) {
      setContexts((current) => ({ ...current, [task.index]: {} }));
      return;
    }
    setContexts((current) => ({ ...current, [task.index]: { loading: true } }));
    try {
      const response = await fetch(`/api/infinitebench/task/${task.index}`);
      if (!response.ok) throw new Error('无法读取完整算式');
      const result: { context: string } = await response.json();
      setContexts((current) => ({ ...current, [task.index]: { text: result.context } }));
    } catch (error) {
      setContexts((current) => ({ ...current, [task.index]: { error: error instanceof Error ? error.message : '读取失败' } }));
    }
  };

  return <main className={styles.layout}>
    <aside className={styles.sidebar}>
      <div className={styles.sidebarTop}><div className={styles.brand}><CalculatorOutlined /></div>
        <div><h1>InfiniteBench</h1><p>Math Calc · 任务分析</p></div></div>
      <div className={styles.sideIntro}><span>DATASET / LOCAL</span><strong>{tasks.length} 条算式任务</strong><small>数据源：public/math_calc.jsonl</small></div>
      <label className={styles.search}>筛选任务编号<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="例如 12" /></label>
      <div className={styles.listLabel}>任务列表 <span>{filtered.length}</span></div>
      <nav className={styles.taskList} aria-label="InfiniteBench 任务列表">
        {filtered.map((task) => <button type="button" key={`${task.id}-${task.index}`}
          className={`${styles.taskItem} ${visible.some((item) => item.index === task.index) ? styles.active : ''}`}
          onClick={() => setPage(Math.floor(task.index / PAGE_SIZE))}>
          <span className={styles.taskIcon}><FileTextOutlined /></span><span className={styles.taskText}><strong>任务 #{task.id}</strong><small>{task.stepCount.toLocaleString()} 步 · {task.contextLength.toLocaleString()} 字符</small></span>
          <i className={task.mismatchCount ? styles.badDot : styles.goodDot} />
        </button>)}
        {filtered.length === 0 && <p className={styles.empty}>没有匹配的任务。</p>}
      </nav>
      <div className={styles.sideFooter}>每页展示 3 条任务 <Link href="/data">返回数据工作台</Link></div>
    </aside>
    <section className={styles.content}>
      <header className={styles.topBar}><div><div className={styles.eyebrow}>LONG CONTEXT BENCHMARK / MATH CALC</div>
        <h2>任务流程分析</h2><p>逐行读取 JSONL · 展示算式解析、累加结果与参考答案对照</p></div>
        <div className={styles.pagination}><span>{tasks.length ? `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, tasks.length)}` : '0'} / {tasks.length}</span>
          <button type="button" onClick={() => setPage((p) => p - 1)} disabled={page === 0}>上一组</button>
          <button type="button" onClick={() => setPage((p) => p + 1)} disabled={page >= pageCount - 1}>下一组</button></div>
      </header>
      <div className={styles.cards}>
        {visible.map((task) => <TaskFlow key={`${task.id}-${task.index}`} task={task} contextState={contexts[task.index]} onLoad={() => void toggleContext(task)} />)}
        {tasks.length === 0 && <div className={styles.emptyState}>文件中没有可展示的任务。</div>}
      </div>
    </section>
  </main>;
}

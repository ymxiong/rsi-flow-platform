'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircleOutlined, FileTextOutlined, ThunderboltOutlined } from '@ant-design/icons';
import VisualDiagram, {
  type LinkState, type ViewState, type VisualCanvasConfig, type VisualDiagramHandle,
  type VisualElementProps,
} from '@horsecoder/visual-core';
import type { TaskSummary } from '@/src/infinitebench/data';
import styles from './index.module.css';

type FlowDetail = {
  kind: 'start' | 'skill' | 'end';
  caption: string;
  description: string;
  input?: string;
  output?: string;
};

type Path = { id: string; d: string; start: { x: number; y: number }; end: { x: number; y: number } };

function TaskNode({ element }: VisualElementProps) {
  const detail = element.state.pendant?.data.detail as FlowDetail | undefined;
  if (!detail) return null;
  const Icon = detail.kind === 'start' ? FileTextOutlined : detail.kind === 'skill' ? ThunderboltOutlined : CheckCircleOutlined;
  return <div className={styles.diagramNode} data-flow-node={element.id}>
    {detail.input && <div className={styles.diagramInput} data-input={detail.input}>
      <span className={styles.diagramPort} />入参 <strong>{detail.input}</strong>
    </div>}
    <div className={`${styles.diagramNodeBody} ${styles[`${detail.kind}Body`]}`}>
      <div className={styles.diagramNodeTitle}><Icon /><strong>{element.state.name}</strong><span>{detail.kind.toUpperCase()}</span></div>
      <div className={styles.diagramNodeContent}><small>{detail.caption}</small><p title={detail.description}>{detail.description}</p></div>
    </div>
    {detail.output && <div className={styles.diagramOutput} data-output={detail.output}>
      出参 <strong>{detail.output}</strong><span className={styles.diagramPort} />
    </div>}
  </div>;
}

function makeView(task: TaskSummary): ViewState {
  const prefix = `task-${task.index}`;
  const element = (suffix: string, name: string, x: number, color: string, detail: FlowDetail) => ({
    id: `${prefix}-${suffix}`, name, type: 'taskNode', color, x, y: 25, select: false, locked: false,
    pendant: { data: { type: 'taskNode', detail } },
  });
  const link = (suffix: string, from: string, to: string, fromParameter: string, toParameter: string) => ({
    id: `${prefix}-${suffix}`, type: 'parameterRelation', name: `${fromParameter} → ${toParameter}`,
    color: '#817bd4', points: [], fromElementId: `${prefix}-${from}`, toElementId: `${prefix}-${to}`,
    pendant: { data: { type: 'parameterRelation', detail: { fromParameter, toParameter } } },
  });
  return {
    id: prefix,
    elements: [
      element('start', '读取算式', 76, '#5a8fee', {
        kind: 'start', caption: `${task.termCount.toLocaleString()} 个数字 · ${task.contextLength.toLocaleString()} 字符`,
        description: task.expressionStart, output: 'expression',
      }),
      element('skill', '逐步计算', 390, '#e0a24d', {
        kind: 'skill', caption: `初始值 ${task.initialValue}`, description: `逐项计算 ${task.stepCount.toLocaleString()} 个中间结果`,
        input: 'expression', output: 'results',
      }),
      element('end', '对照参考答案', 704, '#25aa83', {
        kind: 'end', caption: `参考终值 ${task.referenceFinal ?? '—'}`,
        description: task.mismatchCount === 0 ? '全部中间结果匹配' : `首次不一致：第 ${task.firstMismatch} 步`,
        input: 'results',
      }),
    ],
    links: [
      link('expression', 'start', 'skill', 'expression', 'expression'),
      link('results', 'skill', 'end', 'results', 'results'),
    ],
  };
}

function ParameterLinks({ view }: { view: ViewState }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<Path[]>([]);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      const svg = svgRef.current;
      if (svg) {
        const bounds = svg.getBoundingClientRect();
        const nodes = Array.from(svg.parentElement?.querySelectorAll<HTMLElement>('[data-flow-node]') ?? []);
        const next = view.links.flatMap((link: LinkState) => {
          const detail = link.pendant?.data.detail as { fromParameter?: string; toParameter?: string } | undefined;
          const from = nodes.find((node) => node.dataset.flowNode === link.fromElementId);
          const to = nodes.find((node) => node.dataset.flowNode === link.toElementId);
          const output = Array.from(from?.querySelectorAll<HTMLElement>('[data-output]') ?? [])
            .find((row) => row.dataset.output === detail?.fromParameter);
          const input = Array.from(to?.querySelectorAll<HTMLElement>('[data-input]') ?? [])
            .find((row) => row.dataset.input === detail?.toParameter);
          if (!output || !input || !bounds.width || !bounds.height) return [];
          const a = output.getBoundingClientRect();
          const b = input.getBoundingClientRect();
          const start = { x: a.right - bounds.left, y: a.top + a.height / 2 - bounds.top };
          const end = { x: b.left - bounds.left, y: b.top + b.height / 2 - bounds.top };
          const middle = (start.x + end.x) / 2;
          return [{ id: link.id, start, end, d: `M ${start.x} ${start.y} H ${middle} V ${end.y} H ${end.x}` }];
        });
        setPaths((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [view]);
  return <svg ref={svgRef} className={styles.diagramLinks} aria-hidden="true">
    {paths.map(({ id, d, start, end }) => <g key={id}>
      <path d={d} fill="none" stroke="#817bd4" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={start.x} cy={start.y} r="3" fill="#817bd4" />
      <circle cx={end.x} cy={end.y} r="3" fill="#817bd4" />
    </g>)}
  </svg>;
}

export default function FlowDiagram({ task }: { task: TaskSummary }) {
  const ref = useRef<VisualDiagramHandle>(null);
  const view = useMemo(() => makeView(task), [task]);
  const config = useMemo<VisualCanvasConfig>(() => ({
    toolbarConfig: [],
    elementConfig: { components: { taskNode: { component: TaskNode, minSize: { width: 220, height: 144 } } } },
    // VisualDiagram owns the link data; the overlay places endpoints on parameter rows.
    linkConfig: { components: { parameterRelation: { component: () => null, hasArrow: false, showName: false } } },
    globalConfig: { gridSize: 25 },
  }), []);
  useEffect(() => { ref.current?.setView(view); }, [view]);
  return <div className={styles.diagramCanvas} aria-label={`任务 ${task.id} VisualDiagram 流程图`}>
    <VisualDiagram ref={ref} canvasConfig={config} />
    <ParameterLinks view={view} />
  </div>;
}

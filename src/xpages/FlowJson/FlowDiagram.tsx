'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ThunderboltOutlined } from '@ant-design/icons';
import VisualDiagram, { type LinkState, type ViewState, type VisualCanvasConfig,
  type VisualDiagramHandle, type VisualElementProps, type ElementState } from '@horsecoder/visual-core';
import type { NodeDetail } from './flowModel';
import dataStyles from '@/src/xpages/Data/index.module.css';
import styles from './index.module.css';

type DiagramPath = { id: string; d: string; x: number; y: number; condition?: string; isCondition?: boolean; isLoop?: boolean; isData?: boolean; isEntry?: boolean; startX?: number; startY?: number; endX?: number; endY?: number };

function FlowNode({ element }: VisualElementProps) {
  const detail = element.state.pendant?.data.detail as NodeDetail | undefined;
  if (!detail) return null;
  return <div className={dataStyles.flowNode} data-flow-node={element.id}>
    {detail.inputs.length > 0 && <div className={`${dataStyles.parameterGroup} ${dataStyles.inputGroup}`}>
      <div className={dataStyles.parameterHeading}>入参 <span>INPUT</span></div>
      {detail.inputs.map((param) => <div key={param.name} data-input={param.name} className={dataStyles.parameterRow}>
        <span className={dataStyles.inputPort} /><strong>{param.name}</strong><small>{param.type}</small>
      </div>)}
    </div>}
    <div className={dataStyles.flowNodeHeading} style={{ borderTopColor: element.state.color }}>
      {detail.kind === 'step' ? <span className={dataStyles.skillIcon}><ThunderboltOutlined /></span>
        : <span className={dataStyles.nodeDot} style={{ background: element.state.color }} />}
      <strong title={element.state.name}>{element.state.name}</strong>
      {detail.reference && <small className={styles.skillReference} title={detail.reference}>{detail.reference}</small>}
      <span className={dataStyles.flowKind}>{detail.kind === 'start' ? 'START' : detail.kind === 'end' ? 'END' : 'STEP'}</span>
    </div>
    {detail.outputs.length > 0 && <div className={`${dataStyles.parameterGroup} ${dataStyles.outputGroup}`}>
      <div className={dataStyles.parameterHeading}>出参 <span>OUTPUT</span></div>
      {detail.outputs.map((param) => <div key={param.name} data-output={param.name} className={dataStyles.parameterRow}>
        <span className={dataStyles.outputPort} /><strong>{param.name}</strong>
        {param.aliases?.length ? <small title={`别名：${param.aliases.join(', ')}`}>别名: {param.aliases.join(', ')}</small> : <small>{param.type}</small>}
      </div>)}
    </div>}
  </div>;
}

function RouteLines({ view }: { view: ViewState }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<DiagramPath[]>([]);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      const svg = svgRef.current;
      if (svg) {
        const bounds = svg.getBoundingClientRect();
        const nodes = Array.from(svg.parentElement?.querySelectorAll<HTMLElement>('[data-flow-node]') ?? []);
        const next = view.links.flatMap((link: LinkState, index: number) => {
          const source = nodes.find((node) => node.dataset.flowNode === link.fromElementId);
          const target = nodes.find((node) => node.dataset.flowNode === link.toElementId);
          if (!source || !target) return [];
          const detail = link.pendant?.data.detail as { sourcePort?: string; targetPort?: string; condition?: string; isCondition?: boolean; isLoop?: boolean; isData?: boolean; isEntry?: boolean } | undefined;
          const output = Array.from(source.querySelectorAll<HTMLElement>('[data-output]'))
            .find((row) => row.dataset.output === detail?.sourcePort);
          const input = Array.from(target.querySelectorAll<HTMLElement>('[data-input]'))
            .find((row) => row.dataset.input === detail?.targetPort);
          const a = (output ?? source).getBoundingClientRect();
          const b = (input ?? target).getBoundingClientRect();
          const start = { x: a.right - bounds.left, y: a.top + a.height / 2 - bounds.top };
          const end = { x: b.left - bounds.left, y: b.top + b.height / 2 - bounds.top };
          if (detail?.isData) {
            const dataIndex = view.links.slice(0, index).filter((item: LinkState) =>
              (item.pendant?.data.detail as { isData?: boolean } | undefined)?.isData).length;
            const railY = Math.max(24, Math.min(source.getBoundingClientRect().top, target.getBoundingClientRect().top) - bounds.top - 100 - dataIndex * 30);
            const outX = start.x + 32;
            const inX = end.x - 32;
            return [{ id: link.id, isData: true, condition: detail.sourcePort,
              d: `M ${start.x} ${start.y} H ${outX} V ${railY} H ${inX} V ${end.y} H ${end.x}`,
              x: (outX + inX) / 2, y: railY }];
          }
          if (detail?.isLoop) {
            const loopCount = view.links.slice(0, index).filter((item: LinkState) =>
              (item.pendant?.data.detail as { isLoop?: boolean } | undefined)?.isLoop).length;
            const railY = Math.max(32, Math.min(a.top, b.top) - bounds.top - 60 - loopCount * 30);
            const outX = start.x + 28 + loopCount * 12;
            const inX = end.x - 28 - loopCount * 12;
            return [{ id: link.id, isLoop: true, isCondition: detail.isCondition, condition: detail.condition ?? '循环返回',
              d: `M ${start.x} ${start.y} H ${outX} V ${railY} H ${inX} V ${end.y} H ${end.x}`,
              x: (outX + inX) / 2, y: railY }];
          }
          const midX = (start.x + end.x) / 2;
          const lane = index % 2 === 0 ? -8 : 8;
          const midY = (start.y + end.y) / 2 + lane;
          const d = end.x > start.x + 20
            ? `M ${start.x} ${start.y} H ${midX} V ${end.y} H ${end.x}`
            : `M ${start.x} ${start.y} H ${start.x + 22} V ${midY} H ${end.x - 22} V ${end.y} H ${end.x}`;
          return [{ id: link.id, d, x: midX, y: midY,
            condition: detail?.isEntry ? detail.sourcePort : detail?.condition,
            isCondition: detail?.isCondition,
            isEntry: detail?.isEntry, startX: start.x, startY: start.y, endX: end.x, endY: end.y }];
        });
        setPaths((old) => JSON.stringify(old) === JSON.stringify(next) ? old : next);
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [view]);
  return <svg ref={svgRef} className={styles.links} aria-hidden="true">
    <defs>
      <marker id="loop-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#e38a40" /></marker>
      <marker id="condition-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#d9468a" /></marker>
    </defs>
    {paths.map(({ id, d, x, y, condition, isLoop, isData, isCondition, isEntry, startX, startY, endX, endY }) => <g key={id}>
      <path d={d} fill="none" stroke={isCondition ? '#d9468a' : isData ? '#0f9eac' : isEntry ? '#4f8cff' : isLoop ? '#e38a40' : '#7774cf'} strokeWidth={isEntry ? 2.5 : 2} strokeLinejoin="round" markerEnd={isCondition ? 'url(#condition-arrow)' : isLoop ? 'url(#loop-arrow)' : undefined} />
      {isEntry && <><circle cx={startX} cy={startY} r="4" fill="#4f8cff" /><circle cx={endX} cy={endY} r="4" fill="#4f8cff" /></>}
      {condition && <><rect x={x - Math.max(28, condition.length * 4 + 8)} y={y - 16} width={Math.max(56, condition.length * 8 + 16)} height="20" rx="6" fill="white" stroke={isCondition ? '#f3aad0' : isData ? '#8ad0d8' : isEntry ? '#a6c4ff' : isLoop ? '#f1bf90' : '#dcd9f6'} />
        <text x={x} y={y - 2} textAnchor="middle" fill={isCondition ? '#ac2866' : isData ? '#087f89' : isEntry ? '#2d67c7' : isLoop ? '#ad5f29' : '#5a55ae'} fontSize="11">{condition}</text></>}
    </g>)}
  </svg>;
}

export default function FlowDiagram({ view }: { view: ViewState }) {
  const diagramRef = useRef<VisualDiagramHandle>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const config = useMemo<VisualCanvasConfig>(() => ({
    toolbarConfig: [],
    elementConfig: { components: { flowNode: { component: FlowNode, minSize: { width: 220, height: 170 } } } },
    linkConfig: { components: { route: { component: () => null, hasArrow: false, showName: false } } },
    globalConfig: { gridSize: 25 },
  }), []);
  useEffect(() => {
    diagramRef.current?.setView(view);
    if (viewportRef.current) viewportRef.current.scrollLeft = 0;
  }, [view]);
  const width = Math.max(1100, ...view.elements.map((element: ElementState) => element.x + 300));
  const height = Math.max(650, ...view.elements.map((element: ElementState) => element.y + 290));
  return <div ref={viewportRef} className={styles.scrollCanvas}>
    <div className={styles.canvasInner} style={{ minWidth: width, minHeight: height }}>
      <VisualDiagram ref={diagramRef} canvasConfig={config} />
      <RouteLines view={view} />
    </div>
  </div>;
}

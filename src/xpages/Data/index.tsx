'use client';

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { RobotOutlined, ThunderboltOutlined } from '@ant-design/icons';
import VisualDiagram, { type ViewState, type VisualCanvasConfig, type VisualDiagramHandle, type VisualElementProps, type LinkState, type ElementState } from '@horsecoder/visual-core';
import { databaseExample, databaseLink, flowExamples, type FlowNodeDetail } from './sampleViews';
import styles from './index.module.css';

type RunPayload = { database: ViewState; flowId: string; flowTitle: string; flow: ViewState };
type FieldEndpoint = { table: string; field: string };
type DatabaseField = { name: string; fieldTitle: string; type: string; length: string };

const FieldSelectionContext = createContext<{
  selected: FieldEndpoint | null;
  select: (endpoint: FieldEndpoint) => void;
}>({ selected: null, select: () => {} });

function TableNode({ element }: VisualElementProps) {
  const { selected, select } = useContext(FieldSelectionContext);
  const detail = element.state.pendant?.data.detail as { model?: { fields?: DatabaseField[] } } | undefined;
  const fields = detail?.model?.fields ?? [];
  return <div className={styles.tableNode} data-table-id={element.id} style={{ borderTopColor: element.state.color }}>
    <div className={styles.tableHeading}><span className={styles.agentIcon}><RobotOutlined /></span>
      <strong>{element.state.name}</strong><code>{element.id}</code></div>
    <div className={styles.tableColumns}><span>字段</span><span>类型</span><span>标记</span></div>
    {fields.map((field) => {
      const isPrimary = field.name === 'id';
      const isForeign = field.name === 'userId' || field.name === 'orderId';
      const isSelected = selected?.table === element.id && selected?.field === field.name;
      return <button key={field.name} type="button" data-field={field.name}
        className={`${styles.fieldRow} ${isSelected ? styles.fieldSelected : ''}`}
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => { event.stopPropagation(); select({ table: element.id, field: field.name }); }}
        title={`${field.fieldTitle} · 点击选择关联字段`}>
        <span className={styles.fieldName}>{field.name}<small>{field.fieldTitle}</small></span>
        <code>{field.length ? `${field.type}(${field.length})` : field.type}</code>
        <span className={isPrimary ? styles.pk : isForeign ? styles.fk : styles.emptyKey}>{isPrimary ? 'PK' : isForeign ? 'FK' : '—'}</span>
      </button>;
    })}
  </div>;
}

function DatabaseFieldLinks({ view }: { view: ViewState }) {
  const [paths, setPaths] = useState<{ id: string; d: string; start: { x: number; y: number }; end: { x: number; y: number } }[]>([]);
  const surfaceRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      const surface = surfaceRef.current;
      if (surface) {
        const bounds = surface.getBoundingClientRect();
        const next = view.links.flatMap((link: LinkState) => {
          const detail = link.pendant?.data.detail as { fromField?: string; toField?: string } | undefined;
          if (!detail?.fromField || !detail?.toField) return [];
          const findRow = (table: string, field: string) =>
            Array.from(surface.parentElement?.querySelectorAll<HTMLElement>('[data-table-id] [data-field]') ?? [])
              .find((row) => row.closest<HTMLElement>('[data-table-id]')?.dataset.tableId === table && row.dataset.field === field);
          const source = findRow(link.fromElementId, detail.fromField);
          const target = findRow(link.toElementId, detail.toField);
          if (!source || !target || !bounds.width || !bounds.height) return [];
          const a = source.getBoundingClientRect();
          const b = target.getBoundingClientRect();
          const leftToRight = a.left < b.left;
          const start = { x: (leftToRight ? a.right : a.left) - bounds.left, y: a.top + a.height / 2 - bounds.top };
          const end = { x: (leftToRight ? b.left : b.right) - bounds.left, y: b.top + b.height / 2 - bounds.top };
          const bend = (start.x + end.x) / 2;
          return [{ id: link.id, start, end, d: `M ${start.x} ${start.y} H ${bend} V ${end.y} H ${end.x}` }];
        });
        setPaths((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [view]);
  return <svg ref={surfaceRef} className={styles.fieldLinks} aria-hidden="true">
    {paths.map(({ id, d, start, end }) => <g key={id}><path d={d} fill="none" stroke="#8583dd" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={start.x} cy={start.y} r="4" fill="#8583dd" /><circle cx={end.x} cy={end.y} r="4" fill="#8583dd" /></g>)}
  </svg>;
}

function FlowNode({ element }: VisualElementProps) {
  const detail = element.state.pendant?.data.detail as FlowNodeDetail | undefined;
  if (!detail) return null;
  return <div className={styles.flowNode} data-flow-node={element.id}>
    {detail.inputs.length > 0 && <div className={`${styles.parameterGroup} ${styles.inputGroup}`}>
      <div className={styles.parameterHeading}>入参 <span>INPUT</span></div>
      {detail.inputs.map((param) => <div key={param.name} data-input={param.name} className={styles.parameterRow}>
        <span className={styles.inputPort} /> <strong>{param.name}</strong><small>{param.label}</small><code>{param.type}</code>
      </div>)}
    </div>}
    <div className={styles.flowNodeHeading} style={{ borderTopColor: element.state.color }}>
      {detail.kind === 'step' ? <span className={styles.skillIcon}><ThunderboltOutlined /></span>
        : <span className={styles.nodeDot} style={{ background: element.state.color }} />}
      <strong>{element.state.name}</strong>
      <span className={styles.flowKind}>{detail.kind === 'start' ? 'START' : detail.kind === 'end' ? 'END' : 'STEP'}</span>
    </div>
    {detail.outputs.length > 0 && <div className={`${styles.parameterGroup} ${styles.outputGroup}`}>
      <div className={styles.parameterHeading}>出参 <span>OUTPUT</span></div>
      {detail.outputs.map((param) => <div key={param.name} data-output={param.name} className={styles.parameterRow}>
        <span className={styles.outputPort} /> <strong>{param.name}</strong><small>{param.label}</small><code>{param.type}</code>
      </div>)}
    </div>}
  </div>;
}

type DiagramPath = { id: string; d: string; start: { x: number; y: number }; end: { x: number; y: number } };

function FlowParameterLinks({ view }: { view: ViewState }) {
  const surfaceRef = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<DiagramPath[]>([]);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      const surface = surfaceRef.current;
      if (surface) {
        const bounds = surface.getBoundingClientRect();
        const nodes = Array.from(surface.parentElement?.querySelectorAll<HTMLElement>('[data-flow-node]') ?? []);
        const next = view.links.flatMap((link: LinkState) => {
          const detail = link.pendant?.data.detail as { fromParameter?: string; toParameter?: string } | undefined;
          if (!detail?.fromParameter || !detail.toParameter) return [];
          const from = nodes.find((node) => node.dataset.flowNode === link.fromElementId);
          const to = nodes.find((node) => node.dataset.flowNode === link.toElementId);
          const output = Array.from(from?.querySelectorAll<HTMLElement>('[data-output]') ?? []).find((row) => row.dataset.output === detail.fromParameter);
          const input = Array.from(to?.querySelectorAll<HTMLElement>('[data-input]') ?? []).find((row) => row.dataset.input === detail.toParameter);
          if (!output || !input || !bounds.width || !bounds.height) return [];
          const a = output.getBoundingClientRect();
          const b = input.getBoundingClientRect();
          const start = { x: a.right - bounds.left, y: a.top + a.height / 2 - bounds.top };
          const end = { x: b.left - bounds.left, y: b.top + b.height / 2 - bounds.top };
          const middle = (start.x + end.x) / 2;
          return [{ id: link.id, start, end,
            d: `M ${start.x} ${start.y} H ${middle} V ${end.y} H ${end.x}` }];
        });
        setPaths((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
      }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [view]);
  return <svg ref={surfaceRef} className={styles.fieldLinks} aria-hidden="true">
    {paths.map(({ id, d, start, end }) => <g key={id}>
      <path d={d} fill="none" stroke="#7774cf" strokeWidth="1.7" strokeLinejoin="round" />
      <circle cx={start.x} cy={start.y} r="3" fill="#7774cf" />
      <circle cx={end.x} cy={end.y} r="3" fill="#7774cf" />
    </g>)}
  </svg>;
}

export default function Workspace() {
  const databaseRef = useRef<VisualDiagramHandle>(null);
  const databaseCanvasRef = useRef<HTMLDivElement>(null);
  const flowRefs = useRef<Record<string, VisualDiagramHandle | null>>({});
  const flowCanvasRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [selectedAgent, setSelectedAgent] = useState('users');
  const [notice, setNotice] = useState('');
  const [runData, setRunData] = useState<RunPayload | null>(null);
  const [databaseView, setDatabaseView] = useState<ViewState>(databaseExample);
  const [flowViews, setFlowViews] = useState<Record<string, ViewState>>(() =>
    Object.fromEntries(flowExamples.map(({ id, view }) => [id, view])));
  const flowViewsRef = useRef(flowViews);
  const [selectedField, setSelectedField] = useState<FieldEndpoint | null>(null);
  const flowChangeHandlers = useMemo(() => Object.fromEntries(flowExamples.map(({ id }) => [id,
    (view: ViewState) => {
      const previous = flowViewsRef.current[id];
      if (JSON.stringify(previous) === JSON.stringify(view)) return;
      flowViewsRef.current = { ...flowViewsRef.current, [id]: view };
      setFlowViews(flowViewsRef.current);
    },
  ])) as Record<string, (view: ViewState) => void>, []);

  const selectField = (endpoint: FieldEndpoint) => {
    if (!selectedField) {
      setSelectedField(endpoint);
      return;
    }
    setSelectedField(null);
    if (selectedField.table === endpoint.table) return;
    const view = databaseRef.current?.getView();
    if (!view) return;
    const link = databaseLink(selectedField.table, selectedField.field, endpoint.table, endpoint.field);
    if (view.links.some((item: LinkState) => item.id === link.id)) return;
    databaseRef.current?.createLink(link);
  };

  const databaseConfig = useMemo<VisualCanvasConfig>(() => ({
    toolbarConfig: [],
    elementConfig: { components: { model: { component: TableNode, minSize: { width: 252, height: 244 } } } },
    linkConfig: { components: { fieldRelation: { component: () => null, hasArrow: false, showName: false } } },
    globalConfig: { gridSize: 25 },
  }), []);

  const canvasConfig = useMemo<VisualCanvasConfig>(() => ({
    toolbarConfig: [],
    elementConfig: { components: { flowNode: { component: FlowNode, minSize: { width: 220, height: 200 } } } },
    linkConfig: { components: { parameterRelation: { component: () => null, hasArrow: false, showName: false } } },
    globalConfig: { gridSize: 25 },
  }), []);

  useEffect(() => {
    const centerView = (view: ViewState, container: HTMLDivElement | null, nodeWidth: number, nodeHeight: (element: ElementState) => number): ViewState => {
      if (!container || !view.elements.length) return view;
      const left = Math.min(...view.elements.map((element: ElementState) => element.x));
      const top = Math.min(...view.elements.map((element: ElementState) => element.y));
      const right = Math.max(...view.elements.map((element: ElementState) => element.x + nodeWidth));
      const bottom = Math.max(...view.elements.map((element: ElementState) => element.y + nodeHeight(element)));
      const viewportWidth = Math.max(container.clientWidth, Number.parseFloat(getComputedStyle(container.firstElementChild ?? container).minWidth) || 0);
      const dx = Math.max(24, (viewportWidth - (right - left)) / 2) - left;
      const dy = Math.max(18, (container.clientHeight - (bottom - top)) / 2) - top;
      return {
        ...view,
        elements: view.elements.map((element: ElementState) => ({ ...element, x: element.x + dx, y: element.y + dy })),
      };
    };

    databaseRef.current?.setView(centerView(databaseExample, databaseCanvasRef.current, 252, () => 244));
    flowExamples.forEach(({ id, view }) => {
      flowRefs.current[id]?.setView(centerView(view, flowCanvasRefs.current[id], 220, (element) => {
        const detail = element.pendant?.data.detail as FlowNodeDetail | undefined;
        return 46 + (detail?.inputs.length ? 23 + detail.inputs.length * 30 : 0)
          + (detail?.outputs.length ? 23 + detail.outputs.length * 30 : 0)
          + (detail?.inputs.length ? 7 : 0) + (detail?.outputs.length ? 7 : 0);
      }));
    });
  }, []);

  const run = (flowId: string, flowTitle: string) => {
    const database = databaseRef.current?.getView();
    const flow = flowRefs.current[flowId]?.getView();
    if (!database || !flow) {
      setNotice('画布还在加载，请稍后重试。');
      return;
    }
    const payload = { database, flowId, flowTitle, flow };
    setRunData(payload);
    console.info('收集到的数据库和流程结构:', payload);
    setNotice(`已收集「${flowTitle}」：${database.elements.length} 张数据表、${database.links.length} 条字段关联；流程 ${flow.elements.length} 个节点、${flow.links.length} 条连线。`);
  };

  const copyData = async () => {
    if (!runData) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(runData, null, 2));
      setNotice('结构 JSON 已复制到剪贴板。');
    } catch {
      setNotice('复制失败，请直接从结果框选取 JSON。');
    }
  };

  return (
    <main className={styles.workspace}>
      <aside className={styles.agentPanel} aria-label="数据 Agent 选择">
        <header className={styles.agentHeader}>
          <span className={styles.brandIcon}><RobotOutlined /></span>
          <div><h1>数据 Agent</h1><p>选择数据模型与查看运行结果</p></div>
        </header>
        <div className={styles.agentBody}>
          <div className={styles.sectionLabel}>数据模型 <span>{databaseView.elements.length}</span></div>
          {databaseView.elements.map((element: ElementState) => <button key={element.id} type="button"
            className={`${styles.agentOption} ${selectedAgent === element.id ? styles.agentOptionActive : ''}`}
            onClick={() => { setSelectedAgent(element.id); databaseRef.current?.moveCanvasCenterToElement(element.id); }}>
            <span className={styles.agentOptionIcon}><RobotOutlined /></span>
            <span><strong>{element.name} Agent</strong><small>{element.id} · {(element.pendant?.data.detail as { model?: { fields?: DatabaseField[] } } | undefined)?.model?.fields?.length ?? 0} 个字段</small></span>
          </button>)}
          <p className={styles.agentHint}>点击 Agent 定位数据表；在中间画布点击不同表的字段即可创建关联。</p>
          {notice && <div className={styles.notice} role="status">{notice}</div>}
          {runData && <section className={styles.result}>
            <div className={styles.resultHeader}><strong>{runData.flowTitle} · 运行数据</strong><button type="button" onClick={copyData}>复制 JSON</button></div>
            <pre>{JSON.stringify(runData, null, 2)}</pre>
          </section>}
        </div>
      </aside>
      <section className={styles.mainPanel}>
        <header className={styles.topBar}>
          <div><div className={styles.eyebrow}>DESIGN WORKSPACE <span> / 示例项目</span></div><h2>数据 Agent 与流程设计</h2></div>
          <Link href="/login" className={styles.loginLink}>返回 Login</Link>
        </header>
        <div className={styles.diagrams}>
          <section className={`${styles.diagramPanel} ${styles.databasePanel}`} aria-label="数据库结构图">
            <div className={styles.panelHeader}><div><span className={`${styles.panelIcon} ${styles.databaseIcon}`}>▤</span><strong>数据库结构</strong><span className={styles.panelSubtitle}>点击两张表的字段可创建关联{selectedField ? ` · 已选择 ${selectedField.table}.${selectedField.field}` : ''}</span></div><span className={styles.panelBadge}>DATABASE</span></div>
            <FieldSelectionContext.Provider value={{ selected: selectedField, select: selectField }}>
              <div ref={databaseCanvasRef} className={`${styles.canvas} ${styles.databaseCanvas}`}>
                <VisualDiagram ref={databaseRef} canvasConfig={databaseConfig} onChange={setDatabaseView} />
                <DatabaseFieldLinks view={databaseView} />
              </div>
            </FieldSelectionContext.Provider>
          </section>
          <div className={styles.flowGrid} aria-label="流程图列表">
            {flowExamples.map(({ id, title, subtitle }) => (
              <section key={id} className={styles.diagramPanel} aria-label={`${title}流程图`}>
                <div className={styles.panelHeader}>
                  <div><span className={`${styles.panelIcon} ${styles.flowIcon}`}>◇</span><strong>{title}</strong><span className={styles.panelSubtitle}>{subtitle}</span></div>
                  <button type="button" className={styles.runButton} onClick={() => run(id, title)} aria-label={`运行${title}流程`}><span aria-hidden="true">▶</span> 运行</button>
                </div>
                <div ref={(instance) => { flowCanvasRefs.current[id] = instance; }} className={`${styles.canvas} ${styles.flowCanvas}`}>
                  <VisualDiagram ref={(instance) => { flowRefs.current[id] = instance; }} canvasConfig={canvasConfig}
                    onChange={flowChangeHandlers[id]} />
                  <FlowParameterLinks view={flowViews[id]} />
                </div>
              </section>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

'use client';

import { useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { FileTextOutlined, UploadOutlined } from '@ant-design/icons';
import type { ViewState } from '@horsecoder/visual-core';
import example from './example.json';
import loopExample from './loopExample.json';
import mathCalcExample from './mathCalcExample.json';
import { buildFlowView, parseFlowJson, type FlowDocument } from './flowModel';
import FlowDiagram from './FlowDiagram';
import styles from './index.module.css';

const sample = JSON.stringify(example, null, 2);
const initial = parseFlowJson(sample);

export default function FlowJsonPage() {
  const [text, setText] = useState(sample);
  const [flow, setFlow] = useState<FlowDocument>(initial);
  const [view, setView] = useState<ViewState>(() => buildFlowView(initial));
  const [error, setError] = useState('');
  const [filename, setFilename] = useState('内置示例');

  const render = (value: string) => {
    try {
      const parsed = parseFlowJson(value);
      setFlow(parsed);
      setView(buildFlowView(parsed));
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '无法解析流程');
    }
  };

  const loadExample = (value: object, label: string) => {
    const contents = JSON.stringify(value, null, 2);
    setText(contents);
    setFilename(label);
    render(contents);
  };

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { setError('JSON 文件不能超过 2 MB'); return; }
    try {
      const contents = await file.text();
      const parsed = parseFlowJson(contents);
      setText(contents);
      setFlow(parsed);
      setView(buildFlowView(parsed));
      setFilename(file.name);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '文件读取失败');
    }
  };

  return <main className={styles.page}>
    <aside className={styles.sidebar}>
      <header className={styles.sideHeader}><span className={styles.brand}><FileTextOutlined /></span>
        <div><h1>流程 JSON</h1><small>上传与预览</small></div></header>
      <div className={styles.sideBody}>
        <div className={styles.tag}>FLOW DESIGN / JSON</div>
        <h2>导入流程结构</h2>
        <p>上传符合示例结构的 JSON 文件，或在下方编辑 JSON，再点击生成流程图。流程仅在浏览器中解析，不会上传至服务器。</p>
        <label className={styles.upload}><UploadOutlined /> 选择 JSON 文件
          <input type="file" accept=".json,application/json" onChange={(event) => void upload(event)} />
        </label>
        <div className={styles.fileInfo}>当前数据：{filename}</div>
        <label htmlFor="flow-json" className={styles.editorTitle}>流程定义 JSON</label>
        <textarea id="flow-json" className={styles.editor} spellCheck={false} value={text} onChange={(event) => setText(event.target.value)} />
        {error && <div role="alert" className={styles.error}>{error}</div>}
        <button type="button" className={styles.generate} onClick={() => render(text)}>生成流程图</button>
        <div className={styles.examples}>
          <button type="button" onClick={() => loadExample(example, '条件分支示例')}>条件分支示例</button>
          <button type="button" onClick={() => loadExample(loopExample, '条件循环示例')}>条件循环示例</button>
          <button type="button" onClick={() => loadExample(mathCalcExample, 'Math Calc #0 流程')}>Math Calc #0</button>
        </div>
        <div className={styles.helper}>路由只需 source、target 和可选 condition；同名或别名的参数各自连接，condition 另绘洋红色控制线。没有参数匹配的路由只连节点本体；页面仅绘图，不执行 Skill。</div>
      </div>
      <footer className={styles.sideFooter}><Link href="/data">返回数据工作台</Link></footer>
    </aside>
    <section className={styles.main}>
      <header className={styles.topBar}><div><div className={styles.tag}>VISUAL DIAGRAM / FLOW</div>
        <h2>{flow.name}</h2><p>{flow.id} · {flow.nodes.length} 个事件 · {flow.routes.length} 条路由</p></div>
        <span className={styles.badge}>FLOW</span></header>
      <div className={styles.content}>
        <div className={styles.legend}><span>● 开始 / 结束</span><span>⚡ 事件 Skill</span><span>紫色：参数连线</span><span className={styles.conditionLegend}>洋红色：条件控制线</span><span className={styles.loopLegend}>橙色：无条件循环返回</span><span>蓝绿：流程入出参对应</span></div>
        <FlowDiagram view={view} />
      </div>
    </section>
  </main>;
}

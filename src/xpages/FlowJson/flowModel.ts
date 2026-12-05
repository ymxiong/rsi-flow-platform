import type { LinkState, ViewState } from '@horsecoder/visual-core';

export type Parameter = { name: string; type: string; aliases?: string[] };

function matchingPorts(outputs: Parameter[], inputs: Parameter[]): { sourcePort: string; targetPort: string }[] {
  return inputs.flatMap((input) => {
    const output = outputs.find((port) => port.name === input.name)
      ?? outputs.find((port) => port.aliases?.includes(input.name));
    return output ? [{ sourcePort: output.name, targetPort: input.name }] : [];
  });
}
export type FlowEvent = { id: string; type: string; name: string; reference?: string; params: Parameter[]; results: Parameter[] };
export type FlowRoute = { source: string; target: string; condition?: string };
export type FlowDocument = { id: string; type: 'flow'; name: string; params: Parameter[]; results: Parameter[]; nodes: FlowEvent[]; routes: FlowRoute[]; description?: string };
export type NodeDetail = { kind: 'start' | 'step' | 'end'; inputs: Parameter[]; outputs: Parameter[]; reference?: string };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} 必须是非空字符串`);
  return value;
}

function params(value: unknown, label: string, allowAliases = false): Parameter[] {
  if (!Array.isArray(value)) throw new Error(`${label} 必须是数组`);
  const result: Parameter[] = value.map((item, index) => {
    if (!record(item)) throw new Error(`${label}[${index}] 必须是对象`);
    const name = text(item.name, `${label}[${index}].name`);
    const type = text(item.type, `${label}[${index}].type`);
    if (item.aliases === undefined) return { name, type };
    if (!allowAliases) throw new Error(`${label}[${index}].aliases 仅允许出参使用`);
    if (!Array.isArray(item.aliases)) throw new Error(`${label}[${index}].aliases 必须是字符串数组`);
    return { name, type, aliases: item.aliases.map((alias: unknown, aliasIndex: number) =>
      text(alias, `${label}[${index}].aliases[${aliasIndex}]`)) };
  });
  const names = result.flatMap((item) => [item.name, ...(item.aliases ?? [])]);
  if (new Set(names).size !== names.length) throw new Error(`${label} 中存在重复的参数名或别名`);
  return result;
}

export function parseFlowJson(source: string): FlowDocument {
  let value: unknown;
  try { value = JSON.parse(source); } catch { throw new Error('JSON 格式错误，请检查括号、逗号和引号'); }
  if (!record(value)) throw new Error('顶层必须是流程对象');
  if (value.type !== 'flow') throw new Error('type 必须为 flow');
  if (!Array.isArray(value.nodes) || !Array.isArray(value.routes)) throw new Error('nodes 和 routes 必须是数组');
  const nodes: FlowEvent[] = value.nodes.map((item, index) => {
    if (!record(item)) throw new Error(`nodes[${index}] 必须是对象`);
    return {
      id: text(item.id, `nodes[${index}].id`), type: text(item.type, `nodes[${index}].type`),
      name: text(item.name, `nodes[${index}].name`),
      reference: typeof item.reference === 'string' ? item.reference : undefined,
      params: params(item.params, `nodes[${index}].params`), results: params(item.results, `nodes[${index}].results`, true),
    };
  });
  const flowParams = params(value.params, 'params', true);
  const flowResults = params(value.results, 'results');
  const ids = nodes.map((node) => node.id);
  if (ids.includes('start') || ids.includes('end') || new Set(ids).size !== ids.length) throw new Error('节点 id 必须唯一，且不能使用 start/end');
  const valid = new Set(['start', 'end', ...ids]);
  const routes: FlowRoute[] = value.routes.map((item, index) => {
    if (!record(item)) throw new Error(`routes[${index}] 必须是对象`);
    const sourceId = text(item.source, `routes[${index}].source`);
    const targetId = text(item.target, `routes[${index}].target`);
    if (!valid.has(sourceId) || !valid.has(targetId)) throw new Error(`routes[${index}] 指向不存在的节点`);
    if (sourceId === 'end' || targetId === 'start') throw new Error(`routes[${index}] 的起止方向无效`);
    if (item.type !== undefined) throw new Error(`routes[${index}].type 已移除，请只使用 source、target 和可选 condition`);
    return { source: sourceId, target: targetId,
      condition: typeof item.condition === 'string' && item.condition.trim() ? item.condition : undefined };
  });
  return { id: text(value.id, 'id'), type: 'flow', name: text(value.name, 'name'),
    params: flowParams, results: flowResults, nodes, routes,
    description: typeof value.description === 'string' ? value.description : undefined };
}

function levels(flow: FlowDocument): { depth: Map<string, number>; backEdges: Set<number> } {
  const depth = new Map<string, number>([['start', 0]]);
  const backEdges = new Set<number>();
  const active = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string) => {
    active.add(id);
    visited.add(id);
    flow.routes.forEach((route, index) => {
      if (route.source !== id || route.target === 'end') return;
      if (active.has(route.target)) { backEdges.add(index); return; }
      if (!visited.has(route.target)) visit(route.target);
    });
    active.delete(id);
  };
  visit('start');
  // Detect cycles in disconnected subgraphs too.
  for (const node of flow.nodes) if (!visited.has(node.id)) visit(node.id);
  // Forward edges form a DAG; bounded relaxation handles branches that merge.
  for (let pass = 0; pass < flow.nodes.length + 1; pass += 1) {
    let changed = false;
    flow.routes.forEach((route, index) => {
      if (backEdges.has(index) || route.target === 'end') return;
      const source = depth.get(route.source);
      if (source === undefined) return;
      const next = source + 1;
      if ((depth.get(route.target) ?? -1) < next) { depth.set(route.target, next); changed = true; }
    });
    if (!changed) break;
  }
  for (const node of flow.nodes) if (!depth.has(node.id)) depth.set(node.id, 1);
  depth.set('end', Math.max(1, ...Array.from(depth.values())) + 1);
  return { depth, backEdges };
}

export function buildFlowView(flow: FlowDocument): ViewState {
  const { depth, backEdges } = levels(flow);
  const allNodes = [
    { id: 'start', name: '开始', kind: 'start' as const, inputs: [] as Parameter[], outputs: flow.params },
    ...flow.nodes.map((node) => ({ id: node.id, name: node.name, kind: 'step' as const,
      inputs: node.params, outputs: node.results, reference: node.reference })),
    { id: 'end', name: '结束', kind: 'end' as const, inputs: flow.results, outputs: [] as Parameter[] },
  ];
  const positions = new Map<number, number>();
  const elements = allNodes.map((node) => {
    const column = depth.get(node.id) ?? 1;
    const row = positions.get(column) ?? 0;
    positions.set(column, row + 1);
    const detail: NodeDetail = { kind: node.kind, inputs: node.inputs, outputs: node.outputs,
      reference: 'reference' in node ? node.reference : undefined };
    return { id: node.id, name: node.name, type: 'flowNode',
      color: node.kind === 'start' ? '#4f8cff' : node.kind === 'end' ? '#19ad91' : '#e6a34b',
      x: 70 + column * 420, y: 170 + row * 300, select: false, locked: false,
      pendant: { data: { type: 'flowNode', detail } } };
  });
  const nodesById = new Map(allNodes.map((node) => [node.id, node]));
  const links: LinkState[] = flow.routes.flatMap((route, index): LinkState[] => {
    const from = nodesById.get(route.source)!;
    const to = nodesById.get(route.target)!;
    const pairs = matchingPorts(from.outputs, to.inputs);
    const portLinks = pairs.map((pair) => ({
      id: `route-${index}-${pair.sourcePort}-${pair.targetPort}`, name: '', type: 'route', color: '#7774cf', points: [],
      fromElementId: route.source, toElementId: route.target,
      pendant: { data: { type: 'route', detail: {
        sourcePort: pair.sourcePort, targetPort: pair.targetPort,
        isLoop: backEdges.has(index), isEntry: route.source === 'start',
      } } },
    }));
    if (route.condition) {
      const direct = route.condition.match(/^\s*([A-Za-z_]\w*)\s*(?:==|!=|>=|<=|>|<)/)?.[1];
      const argument = route.condition.match(/^\s*[A-Za-z_]\w*\s*\(\s*([A-Za-z_]\w*)\s*\)/)?.[1];
      const conditionName = direct ?? argument;
      const sourcePort = from.outputs.find((output) => output.name === conditionName || output.aliases?.includes(conditionName ?? ''))?.name;
      return [...portLinks, {
        id: `route-${index}-condition`, name: route.condition, type: 'route', color: '#d9468a', points: [],
        fromElementId: route.source, toElementId: route.target,
        pendant: { data: { type: 'route', detail: {
          sourcePort, condition: route.condition, isCondition: true, isLoop: backEdges.has(index),
        } } },
      }];
    }
    if (portLinks.length || route.target === 'end') return portLinks;
    return [{
      id: `route-${index}-node`, name: '', type: 'route', color: '#7774cf', points: [],
      fromElementId: route.source, toElementId: route.target,
      pendant: { data: { type: 'route', detail: { isLoop: backEdges.has(index), isEntry: route.source === 'start' } } },
    }];
  });
  // Flow-level input/output correspondence is visible even without a start -> end control route.
  const flowOutputLinks = flow.routes.some((route) => route.source === 'start' && route.target === 'end')
    ? []
    : matchingPorts(flow.params, flow.results)
      .map((pair) => ({
        id: `flow-io-${pair.sourcePort}-${pair.targetPort}`, name: '', type: 'route', color: '#0f9eac', points: [],
        fromElementId: 'start', toElementId: 'end',
        pendant: { data: { type: 'route', detail: {
          sourcePort: pair.sourcePort, targetPort: pair.targetPort, isLoop: false, isData: true,
        } } },
      }));
  return { id: flow.id, elements, links: [...links, ...flowOutputLinks] };
}

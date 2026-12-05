import type { ViewState } from '@horsecoder/visual-core';

type SampleField = { name: string; fieldTitle: string; type: string; length: string; notes: string; notnull?: boolean };

const model = (id: string, name: string, x: number, y: number, color: string, fields: SampleField[]) => ({
  id, name, type: 'model', color, x, y, select: false, locked: false,
  pendant: { data: { type: 'model', detail: {
    id,
    model: { module: 'demo', modelTitle: name, name: id, id, pk: ['id'], fields },
    component: { id, modelId: id, isCollapse: true, x, y },
    fields: fields.map((field) => ({ field })),
    familyId: 'sample', thirdParty: false,
    size: { width: 180, height: 55 },
  } } },
});

const field = (name: string, fieldTitle: string, type = 'String', length = '64'): SampleField => ({
  name, fieldTitle, type, length, notes: fieldTitle, notnull: true,
});

export type DatabaseRelation = { fromElementId: string; toElementId: string; fromField: string; toField: string };

export const databaseLink = (fromElementId: string, fromField: string, toElementId: string, toField: string) => ({
  id: `${fromElementId}.${fromField}-${toElementId}.${toField}`,
  name: `${fromField} → ${toField}`,
  color: '#818cf8',
  type: 'fieldRelation',
  points: [],
  fromElementId,
  toElementId,
  pendant: { data: { type: 'relation', detail: {
    fromField, toField,
    relation: { relationType: 'ONE2MANY', modelMainId: fromElementId, modelMainKey: [fromField],
      modelRelatedId: toElementId, modelRelatedKey: [toField] },
  } } },
});

export const databaseExample: ViewState = {
  id: 'sample-database',
  elements: [
    model('users', '用户', -365, -164, '#4f8cff', [field('id', '用户 ID', 'varchar', '32'), field('name', '姓名', 'varchar', '64'), field('email', '邮箱', 'varchar', '128'), field('createdAt', '创建时间', 'datetime', '')]),
    model('orders', '订单', -65, -164, '#8b72e9', [field('id', '订单 ID', 'varchar', '32'), field('userId', '所属用户', 'varchar', '32'), field('total', '订单金额', 'decimal', '10,2'), field('status', '订单状态', 'varchar', '20')]),
    model('order_items', '订单明细', 235, -164, '#19ad91', [field('id', '明细 ID', 'varchar', '32'), field('orderId', '所属订单', 'varchar', '32'), field('productId', '商品 ID', 'varchar', '32'), field('quantity', '数量', 'int', '11')]),
  ],
  links: [
    databaseLink('users', 'id', 'orders', 'userId'),
    databaseLink('orders', 'id', 'order_items', 'orderId'),
  ],
};

export type FlowParameter = { name: string; label: string; type: string };
export type FlowNodeDetail = {
  kind: 'start' | 'step' | 'end';
  inputs: FlowParameter[];
  outputs: FlowParameter[];
};

const parameter = (name: string, label: string, type = 'String'): FlowParameter => ({ name, label, type });

const flowNode = (id: string, name: string, x: number, y: number, color: string, detail: FlowNodeDetail) => ({
  id, name, type: 'flowNode', color, x, y, select: false, locked: false,
  pendant: { data: { type: 'flowNode', detail } },
});

export const parameterLink = (fromElementId: string, fromParameter: string, toElementId: string, toParameter: string) => ({
  id: `${fromElementId}.${fromParameter}-${toElementId}.${toParameter}`,
  name: `${fromParameter} → ${toParameter}`,
  color: '#6f74c9', type: 'parameterRelation', points: [], fromElementId, toElementId,
  pendant: { data: { type: 'parameterRelation', detail: { fromParameter, toParameter } } },
});

const flowView = (id: string, startOutputs: FlowParameter[], stepName: string, stepInputs: FlowParameter[], stepOutputs: FlowParameter[], endInputs: FlowParameter[]): ViewState => {
  const startId = `${id}-start`;
  const stepId = `${id}-step`;
  const endId = `${id}-end`;
  return {
    id: `sample-${id}-flow`,
    elements: [
      flowNode(startId, '开始', -360, -80, '#4f8cff', { kind: 'start', inputs: [], outputs: startOutputs }),
      flowNode(stepId, stepName, -80, -80, '#e6a34b', { kind: 'step', inputs: stepInputs, outputs: stepOutputs }),
      flowNode(endId, '结束', 200, -80, '#19ad91', { kind: 'end', inputs: endInputs, outputs: [] }),
    ],
    links: [
      ...startOutputs.filter((param) => stepInputs.some((input) => input.name === param.name))
        .map((param) => parameterLink(startId, param.name, stepId, param.name)),
      ...stepOutputs.filter((param) => endInputs.some((input) => input.name === param.name))
        .map((param) => parameterLink(stepId, param.name, endId, param.name)),
    ],
  };
};

export const flowExamples = [
  {
    id: 'order', title: '订单创建', subtitle: '接收并校验订单',
    view: flowView('order', [parameter('orderId', '订单 ID'), parameter('userId', '用户 ID')],
      '校验并创建订单', [parameter('orderId', '订单 ID'), parameter('userId', '用户 ID')],
      [parameter('orderId', '订单 ID'), parameter('status', '订单状态')],
      [parameter('orderId', '订单 ID'), parameter('status', '订单状态')]),
  },
  {
    id: 'payment', title: '支付处理', subtitle: '确认支付并更新订单',
    view: flowView('payment', [parameter('paymentId', '支付 ID'), parameter('orderId', '订单 ID')],
      '确认支付', [parameter('paymentId', '支付 ID'), parameter('orderId', '订单 ID')],
      [parameter('orderId', '订单 ID'), parameter('paid', '支付结果', 'Boolean')],
      [parameter('orderId', '订单 ID'), parameter('paid', '支付结果', 'Boolean')]),
  },
  {
    id: 'shipping', title: '发货处理', subtitle: '生成物流并通知用户',
    view: flowView('shipping', [parameter('orderId', '订单 ID'), parameter('userId', '用户 ID')],
      '生成物流单', [parameter('orderId', '订单 ID'), parameter('userId', '用户 ID')],
      [parameter('trackingId', '物流单号'), parameter('userId', '用户 ID')],
      [parameter('trackingId', '物流单号'), parameter('userId', '用户 ID')]),
  },
];

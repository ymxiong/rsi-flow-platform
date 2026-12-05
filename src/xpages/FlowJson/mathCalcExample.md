# InfiniteBench Math Calc #0：出参别名示意

[流程 JSON](./mathCalcExample.json) 可在 `/flow-json` 点击 **Math Calc #0** 查看。它展示 `FLOW_REGEX → FLOW_ADD/FLOW_SUB → FLOW_CONCAT` 的循环，退出时进入待接入的 `FLOW_PARSE_INT` 转换节点。

## 别名规则

- 节点 `results` 的出参可声明可选 `aliases: string[]`；例如 `FLOW_CONCAT` 的 `expression: String` 具有别名 `finalExpression`。
- Regex 到 Add/Sub 的 `left`、`right` 各自连接同名入参；`operator=='+'` 和 `operator=='-'` 各自另画一条洋红色控制线，从 Regex 的 `operator` 出参连接到目标节点本体。`hasNextOperation(expression)==true/false` 也分别在 Concat 的 `expression` 出参处额外产生洋红色控制线，参数关联线不会被条件线取代。
- 出参别名匹配优先使用原名，不匹配时使用别名；`FLOW_CONCAT.expression` 连接到 `FLOW_PARSE_INT.finalExpression`，不改变源端口名。
- `FLOW_PARSE_INT` 的入参在本流程中为 `finalExpression: String`，出参为 `result: Integer`，后者与 `end.result` 同名相连。
- 开始节点 `expression` 连接 Regex。Regex → Concat 现为普通无条件路由，按 `restExpression` 同名参数连线，不再使用 `type: "data"`。转换节点入参若改为不匹配的名称，退出条件控制线仍显示，但不会生成该参数关联线。

同一节点的输出原名及别名必须互不重复；不同节点之间允许重复端口名。别名只是该页面的**连线匹配规则**，不是实际 Skill 的改名或执行时的自动参数映射。这里 `FLOW_PARSE_INT` 仍是占位引用，尚无实现，页面只绘图，不执行流程。

第 0 条数据集算式曾通过独立算法模拟得到 14,999 个中间结果、终值 35；这不是本流程图执行的结果。

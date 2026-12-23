# StockTwin · 车间料库数字孪生测试版

一个独立、静态、可交互的 3D 散料库原型。公开仓库只包含纯合成示例，未包含真实工厂的名称、尺寸、库存、物料编号或原始 Excel。导入 JSON 后，数据在浏览器内解析与保存，不向服务器提交。导出后可在其他电脑导入；请自行保护导出的真实数据。

- 3D 旋转、缩放、俯视、自动巡航、全屏、库位选择。
- 两车间视图、库位吨数/容量/预警、材料分类。
- 参数管理：长、宽、实测平均料高、墙高、满库标准高度、堆积密度、形状系数、吨数修正、预警阈值、X/Z 坐标、方向。保存后即时联动。
- 模拟流仅对合成数据开放；不是 PLC、SAP 或传感器实时接入。
- 散料估算吨数 = 长 × 宽 × 平均料高 × 堆积密度 × 形状系数 / 1000 + 修正吨数。占用率按独立满库标准。吨数是估算而非过磅。未归属吨数单列。

## 参考项目
- [Three.js](https://github.com/mrdoob/three.js)（MIT），使用 WebGL、OrbitControls、射线拾取，随本项目分发原许可证。
- [3d-warehouse-simulator](https://github.com/confxsd/3d-warehouse-simulator)：借鉴库存高度表现和库位选择思路。
- [warehouse-mapping-tool](https://github.com/jonathanlawhh/warehouse-mapping-tool)：参考数据驱动布局、区域筛选与坐标导入。
- [3d-digital-twin-warehouse](https://github.com/skotturu79/3d-digital-twin-warehouse)：参考数据与场景分离、后续 WebSocket 对接思路。

业务 UI 与计算独立实现，未复制上述仓库的业务代码。Three.js 以原许可证分发。
正式部署需要内网或受认证保护的服务、真实数据来源、审计与持久存储。GitHub Pages 只是公开静态演示，无真实后台数据库。

## 本地预览
运行 `python -m http.server 8000` 后打开 http://localhost:8000/。

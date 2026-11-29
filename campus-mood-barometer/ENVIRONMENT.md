# 环境与配置

## 运行要求

- 现代浏览器，支持 JavaScript modules、`fetch` 和 File API。
- 使用本地静态 HTTP 服务器提供页面和内置 JSON 数据。若需运行内置测试，可选用 Node.js 18 或更高版本。
- 应用没有 npm 依赖、服务端进程或构建步骤。

## 启动

从仓库根目录执行：

```powershell
python -m http.server 8000
```

访问 <http://localhost:8000/campus-mood-barometer/>。也可在应用目录启动该命令，然后访问 <http://localhost:8000/>。如需使用其他静态服务器，请确保其能同时提供 `index.html`、`app.mjs`、`data.mjs`、`styles.css` 及 `data/` 下的示例数据文件。

## 配置与服务

无需环境变量、`.env` 文件、API 密钥、后端或外部服务。页面不向网络发送导入文件；唯一的初始数据请求是同目录下的 `data/demo-data.json`。图表、报告和提醒均为本地模板/规则演示，不代表真实 AI 分析。

## 可选验证

在仓库根目录运行纯数据解析测试：

```powershell
node --test campus-mood-barometer/tests/data.test.mjs
```

测试使用 Node.js 内置测试运行器，不需要安装软件包。

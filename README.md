# Tag Manager for Zotero

[![Zotero 11](https://img.shields.io/badge/Zotero-11-green?style=flat-square&logo=zotero&logoColor=CC2936)](https://www.zotero.org)
[![Using Zotero Plugin Template](https://img.shields.io/badge/Using-Zotero%20Plugin%20Template-blue?style=flat-square&logo=github)](https://github.com/windingwind/zotero-plugin-template)

用于 Zotero 标签管理的插件。目前只有项目骨架，尚未实现具体功能。

仅支持 Zotero 11。

## 开发

需要 Node.js 和 Zotero 11。

```bash
npm install
cp .env.example .env
```

在 `.env` 中填写 Zotero 程序路径（macOS 上是 `/Applications/Zotero.app/Contents/MacOS/zotero`）和一个**单独的开发用配置文件**路径，不要使用日常的配置文件。

| 命令                 | 作用                                   |
| -------------------- | -------------------------------------- |
| `npm start`          | 启动 Zotero 并加载插件，改动后自动重载 |
| `npm run build`      | 构建到 `.scaffold/build/`，并检查类型  |
| `npm test`           | 在 Zotero 中运行测试                   |
| `npm run lint:check` | 检查格式和代码规范                     |
| `npm run lint:fix`   | 自动修复格式和代码规范                 |

更多约定见 [AGENTS.md](AGENTS.md)。

## 许可证

[AGPL-3.0-or-later](LICENSE)。基于 [zotero-plugin-template](https://github.com/windingwind/zotero-plugin-template) 开发。

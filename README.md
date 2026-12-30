# Tag Manager for Zotero

[![Zotero 11](https://img.shields.io/badge/Zotero-11-green?style=flat-square&logo=zotero&logoColor=CC2936)](https://www.zotero.org)
[![Using Zotero Plugin Template](https://img.shields.io/badge/Using-Zotero%20Plugin%20Template-blue?style=flat-square&logo=github)](https://github.com/windingwind/zotero-plugin-template)

用于 Zotero 标签管理的插件。

## 功能

- **标签使用数量**：在左下角的标签面板中，每个标签后面显示当前视图（所选文库或分类，以及搜索和已选标签的筛选结果）中使用它的条目数。子笔记、附件和 PDF 注释上的标签计入所属的顶层条目，同一条目只计一次。不想看到数量时，点标签面板搜索框旁的按钮，取消勾选“显示使用数量”（默认勾选）。
- **按使用数量排序**：点标签面板搜索框旁的按钮，勾选“按使用数量排序”，标签就按使用数量从多到少排列，数量相同的按字母顺序。再点一次恢复 Zotero 原来的字母顺序。彩色标签始终在最前面。不显示数量时也可以按数量排序。

仅支持 Zotero 11。

## 安装

1. 从 [Releases](https://github.com/HaoshuaiXu/zotero-tag-manager/releases/latest) 下载 `tag-manager-for-zotero.xpi`。用 Firefox 下载时，右键点链接选“另存为”，否则 Firefox 会尝试把它装到自己身上。
2. 在 Zotero 中打开“工具 → 插件”，把下载的文件拖进插件窗口。

之后有新版本时，Zotero 会自动更新插件。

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

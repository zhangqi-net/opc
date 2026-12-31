# OPC 基建指引

写给 **一人公司（One Person Company）** 的 IT 基础设施手册：怎么用最低成本把域名、备案、云主机、网站、数据库、安全基线搭起来并保持合规；负载变重之后，怎么算清云账单、判断要不要托管物理机，以及如何用 AI Agent 按 Skill 来运维它们。

- 在线阅读：<https://opc.zhangqi.net/>
- 仓库：<https://github.com/zhangqi-net/opc>
- 面向中国大陆读者编写，合规口径以《网络安全法》（2026-01-01 施行的修订版）、《数据安全法》、《个人信息保护法》、《网络数据安全管理条例》等公开规定为准；内容更新日期见站点页脚。

> 本站是信息整理，不构成法律意见、财务意见或任何形式的保证；具体义务以主管部门规定和专业人士意见为准。

## 内容地图

| 板块 | 回答什么问题 | 篇目 |
| --- | --- | --- |
| **01 低资源起步** `low-resource/` | 不想花太多钱、不想管服务器：从域名到上线的完整路径 | 路线总览 · 域名申请 · ICP 与公安备案 · 云主机购买 · 网站搭建（Nginx / HTTPS / 发布回滚）· 安全指引 · 数据库与缓存 |
| **02 高资源自托管** `high-resource/` | 负载变重后：云账单怎么拆、自托管是否划算、AI 怎么参与运维 | 路线总览 · 云资源成本核算 · 云主机 vs 托管物理机 TCO · 用 AI 管理基础设施 · 4 个 OS / 服务 Skill：OS 选型 · 系统安装 · OS 基础配置 · 服务搭建 |
| **03 OPC 创业清单** `opc/` | 技术之外，一人公司还需要办什么 | 全景与 30 天路线 · 主体设立 · 合规地图（备案 / 等保 / AI / 数据出境）· 收款与税务 · 知识产权与合同 · 增长与风险 |
| **04 工具与清单** `tools/` | 立刻能用的浏览器工具 | 上线合规与安全检查清单（41 项，六阶段）· 云资源成本计算器（云 vs 自托管 TCO） |

交互工具均为纯前端、零依赖，不上传数据，状态只保存在本机浏览器（localStorage），可导出 / 导入 JSON。

## AI 运维 Skill 与脚本模板

`skills/` 按通用 Agent Skill 规范组织（每个技能目录含 `SKILL.md`，可附带 `scripts/`、`templates/`），安装到 WorkBuddy / Claude Code 或通过 `AGENTS.md` 引用：

| 路径 | 内容 |
| --- | --- |
| `skills/opc-infra/SKILL.md` | 总入口：路由到子技能 + 共享安全约束（先只读、先备份、先 dry-run、L0–L3 权限分级） |
| `skills/os-selection/SKILL.md` | OS 选型：四问决策、版本与 EOL 口径、输出模板 |
| `skills/os-install/SKILL.md` | 云主机重装 / 物理机安装 / 分区 / 数据盘挂载 / 首次登录验收 |
| `skills/os-baseline/SKILL.md` + `scripts/harden.sh` | 八项安全基线 + 幂等加固脚本（`--dry-run`、`--user`、`--docker`、`--ssh-port`、`--ssh-from`，Debian 12+ / Ubuntu 22.04+） |
| `skills/service-setup/SKILL.md` + `templates/` + `scripts/backup.sh` | Docker Compose + Caddy + PostgreSQL + Redis + Uptime Kuma 全栈、备份恢复、升级回滚、systemd 托管 |
| `templates/` | `cost-model.csv`、`nginx-site.conf`、`Caddyfile`、`myapp.service`、`backup.sh` 与说明 |

安装方式（示例）：

```bash
git clone https://github.com/zhangqi-net/opc.git
cd opc
# WorkBuddy（用户级）
mkdir -p ~/.workbuddy/skills && cp -r skills/* ~/.workbuddy/skills/
# Claude Code
mkdir -p ~/.claude/skills && cp -r skills/* ~/.claude/skills/
```

`harden.sh` 执行前务必先 `--dry-run` 预览，并保留一个已登录终端再改 SSH。详见各 `SKILL.md`。

## 仓库结构

```
.
├── src/
│   ├── site.config.mjs        # 站点信息与板块定义
│   ├── partners.config.mjs    # 域名 / 云主机厂商申请入口与返佣链接
│   ├── layout.mjs             # 布局：home / chapter / wide / page
│   └── pages/                 # 内容源：front matter + HTML 片段
├── docs/affiliate.md          # 各云厂商返佣计划调研与所需资料
├── docs/affiliate-checklist.md# 返佣申请清单（分平台勾选、资料、台账）
├── scripts/
│   ├── build.mjs              # 零依赖生成器：页面、搜索索引、sitemap、404
│   └── serve.mjs              # 本地预览服务器
├── assets/                    # css / js / 图标（favicon.svg + PNG 多尺寸）/ search-index.json
├── skills/                    # 5 个 AI 运维 Skill 与脚本、模板
├── templates/                 # 通用配置与脚本模板
├── .github/workflows/pages.yml# GitHub Pages 自动部署
├── CNAME                      # 自定义域名 opc.zhangqi.net（构建生成）
├── index.html / 404.html / sitemap.xml / robots.txt / site.webmanifest / *.html   # 构建产物（已提交，便于静态托管）
└── src/pages/site/            # 首页与关于页
```

## 本地开发

环境：Node.js 18+（无第三方依赖，无需 `npm install`）。

```bash
npm run build     # 生成站点到仓库根目录
npm run dev       # 构建并启动本地预览 http://localhost:4173
```

### 新增一篇指南

在对应板块下新建 `src/pages/<section>/<slug>.html`，开头为 JSON front matter：

```html
---
{
  "navTitle": "侧栏短标题",
  "title": "页面标题",
  "order": 5,
  "summary": "用于搜索结果与列表页的一句摘要。",
  "tags": ["标签1", "标签2"]
}
---
<p>正文 HTML 片段。代码块围栏首行写「语言 标题」（如 bash 配置文件路径），h2/h3 自动生成锚点与 TOC，支持 callout 等样式。</p>
```

`layout` 可选 `chapter`（默认，侧栏 + TOC）、`wide`（工具页）、`page`（独立页）；`slug` 为 `index` 时输出为该目录首页。保存后运行 `npm run build`，提交构建产物与源文件。

### 厂商申请入口与返佣链接

域名与云主机的「申请入口」集中在 `src/partners.config.mjs`，页面正文里写 `href="{{partner:aliyun-swas}}"`，构建时替换为对应 URL：

- 加入某家返佣计划后：把该条 `url` 换成专属推广链接，`promo` 改为 `true`（页面会自动出现推广声明）。
- `{{promo-disclosure}}` 占位符在任一 `promo: true` 时输出声明，否则为空。
- 各平台返佣比例、加入条件、需要准备的资料与风控坑，见 [`docs/affiliate.md`](docs/affiliate.md)；逐项勾选的申请清单见 [`docs/affiliate-checklist.md`](docs/affiliate-checklist.md)。

## 部署到 GitHub Pages

站点当前绑定自定义域名 **<https://opc.zhangqi.net/>**，仓库已内置 `.github/workflows/pages.yml`：

1. 推送到 `main` 分支。
2. 仓库 **Settings → Pages → Build and deployment → Source** 选择 **GitHub Actions**。
3. workflow 会重新构建并部署整个静态目录；仓库根目录的 `CNAME`（内容 `opc.zhangqi.net`，由构建自动生成）告诉 Pages 使用该自定义域名。

**自定义域名 DNS**：在 `zhangqi.net` 的解析服务商处添加一条记录 —— 类型 `CNAME`、主机记录 `ops`、记录值 `zhangqi-net.github.io`、TTL 600。若用 Cloudflare，代理状态需设为 **DNS only（灰云）**。然后在 **Settings → Pages → Custom domain** 填入 `opc.zhangqi.net`，DNS 校验通过后勾选 **Enforce HTTPS**。

也可以选择 **Deploy from a branch**：分支 `main`、目录 `/ (root)`（构建产物已提交在根目录，且包含 `.nojekyll` 与 `CNAME`）。

换域名时：修改 `src/site.config.mjs` 中的 `SITE.url`（如 `https://opc.zhangqi.net`），重新 `npm run build` —— `CNAME`、404 页前缀、canonical、sitemap 会一起更新（`SITE.url` 不是 `*.github.io` 时构建会自动写入 `CNAME`）。

## 贡献

- 发现事实错误、过期口径或失效链接：直接提 Issue 或 PR。
- 合规相关内容请在 PR 中附上官方来源链接与生效日期；不接受无出处的断言。
- 每篇页面底部有「在 GitHub 编辑本页」入口，可直接改 `src/pages/` 下的源文件；纯文字改动也可以在 GitHub 上改构建后的 HTML，但下次构建会被覆盖，建议改源文件。

## 许可

- 代码（构建脚本、前端 JS/CSS、Skill 脚本、Shell 模板）：**MIT**。
- 文字内容（`src/pages/`、`SKILL.md`、文档）：**CC BY-NC-SA 4.0**（署名、非商业、相同方式共享）。

详见 [LICENSE](LICENSE)。

## 免责声明

本站内容为一般性信息整理，不构成法律、财务或安全保证。法规、备案要求、云产品价格与发行版生命周期都可能变化，请以主管部门、云厂商与发行版官方网站的最新信息为准；重大业务上线前建议咨询执业律师或专业人士。

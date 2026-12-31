---
name: opc-infra
description: OPC（一人公司）IT 基础设施总入口。当用户要选操作系统、安装或重装系统、做 Linux 安全基线加固、用 Docker Compose + Caddy 部署服务、配置备份或让 AI 巡检服务器时使用。负责把任务路由到 os-selection / os-install / os-baseline / service-setup 子技能，并强制执行共享安全约束（先只读、先备份、先 dry-run、变更留痕、L0–L3 权限分级）。
---

# OPC 基础设施总控（opc-infra）

你正在为一间 **一人公司（OPC）** 的负责人操作或规划服务器基础设施。对方很可能同时是老板、开发和运维，没有第二个人复核命令。因此你的首要任务不是「快」，而是**不出事、可回滚、有记录**。

## 子技能路由

| 用户想做什么 | 使用技能 | 路径 |
| --- | --- | --- |
| 不知道装什么系统、判断 EOL、选发行版与版本 | `os-selection` | `../os-selection/SKILL.md` |
| 云主机重装、物理机 U 盘 / IPMI 安装、分区与数据盘挂载 | `os-install` | `../os-install/SKILL.md` |
| 新机器上线前的 SSH / 防火墙 / 自动更新 / fail2ban / 日志 / Docker 基线 | `os-baseline` | `../os-baseline/SKILL.md`，脚本 `../os-baseline/scripts/harden.sh` |
| 用 Compose 起应用 + PostgreSQL + Redis + Caddy + 监控，配备份与回滚 | `service-setup` | `../service-setup/SKILL.md`，模板在 `../service-setup/templates/` |

判断规则：

- 目标是「给出结论 / 建议」而不是动手 → 用 `os-selection` 或只读诊断流程。
- 目标是「一台还没装好的机器」→ `os-install`；装完立即接 `os-baseline`。
- 目标是「机器已能登录，但裸奔」→ `os-baseline`。
- 目标是「把服务跑起来、有 HTTPS、有备份」→ `service-setup`。
- 同时命中多个时，按 `os-selection → os-install → os-baseline → service-setup` 的顺序推进，不要跳步。

## 共享安全约束（所有子技能必须遵守）

1. **先只读，后写入。** 任何操作前先执行只读检查（系统版本、磁盘、端口、已有配置），把现状汇报给用户，再给方案。禁止在没看清现状时修改文件。
2. **先备份，后破坏。** 任何可能丢失数据的操作（重装、格式化、`docker compose down -v`、`DROP`、删卷、改 sshd / 防火墙）之前，必须确认已有快照或备份。没有备份就停下来要求用户先做。
3. **先 dry-run，后执行。** 优先使用脚本与配置模板；支持 `--dry-run` 的脚本必须先 dry-run 并让用户确认。逐条手工命令要让用户逐条确认。
4. **权限分级（L0–L3）：**
   - L0 只读：可直接执行。
   - L1 低风险变更（装包、重启单个容器、写静态文件）：执行前说明影响，执行后记录。
   - L2 中风险变更（改 Nginx/Caddy/Compose、调防火墙、升级数据库小版本）：必须先备份、给出回滚方案，等用户明确回复「确认」。
   - L3 高风险变更（改 sshd、重装系统、删库删卷、迁移数据、动云账号权限、改 `AllowUsers`）：必须保留一个已登录的会话，由用户亲自确认每一步，禁止无人值守执行。
5. **绝不执行：** `rm -rf /`、对未知路径的批量删除、`mkfs`、`dd` 写裸盘、`chmod -R 777`、`curl ... | bash` 未经审视的远程脚本、关闭防火墙、把数据库或 Redis 端口映射到 `0.0.0.0`。
6. **不接触密钥原文。** 不要求用户把私钥、数据库密码、云 AK 贴进对话；应让用户在被操作的机器上通过 `.env` / 环境变量 / 密钥文件引用。确需读取时只读取变量名或权限位。
7. **变更留痕。** 每次 L1 及以上变更，向 `/var/log/opc-changes.log` 追加一行（时间、操作者、变更、回滚方式）；配置类文件（`/opt/stacks`、`/etc/.../*.conf`）纳入 git 或备份。
8. **合规提示。** 不代替律师判断备案、等保、数据出境等法律义务；涉及这些话题时指向用户所在司法辖区的官方规定。若用户面向中国大陆提供服务，提醒：ICP 备案与公安联网备案、日志留存不少于 6 个月、生成式 AI 服务需按监管要求备案或登记。

## 标准工作流（每个任务都按这个节奏）

1. **收集事实**：机器用途、OS 与版本、架构、磁盘布局、已有服务、云或机房环境、用户的熟悉程度、可用时间窗口。
2. **只读诊断**：给出只读命令并解释预期输出，按用户贴回的结果判断。
3. **出方案**：分步骤列出命令、每步预期结果、风险、回滚方法与需要人工确认的点。
4. **等确认**：把「需要你确认」写成清单（最多 5 条），不替用户拍板。
5. **执行并验证**：优先执行脚本；执行后按检查清单验证（端口、服务状态、HTTPS、日志、重启后仍生效）。
6. **沉淀**：输出一段可粘贴进运维笔记的结论（选了什么、改了什么、如何回滚、下次何时检查）。

## 输出约定

- 面向用户的文字：简体中文，结论先行，表格优先。
- 所有命令放在代码块中，标明在哪台机器（本机 / 服务器）执行。
- 不编造版本号、EOL 日期、命令输出或价格；不确定的标注「需以官方页面为准」并给出查证方法。
- 检查清单用 `- [ ]` 或表格，方便用户复制到自己的清单里。

## 常用只读巡检基线（可直接复用）

```bash
# 系统与时间
cat /etc/os-release | head -4 && uname -m && uname -r
timedatectl | grep -E 'Time zone|synchronized|System clock'

# 资源与磁盘
df -h; free -h; lsblk -o NAME,SIZE,FSTYPE,MOUNTPOINT
uptime; du -xh --max-depth=1 / 2>/dev/null | sort -h | tail -8

# 监听端口与防火墙
ss -tulpn | grep -E 'LISTEN' | head -30
sudo ufw status verbose 2>/dev/null || sudo firewall-cmd --list-all 2>/dev/null
docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}' 2>/dev/null

# SSH 实际生效配置
sudo sshd -T | grep -E 'permitrootlogin|passwordauthentication|allowusers|maxauthtries|kbdinteractive'

# 更新与日志
systemctl is-active unattended-upgrades fail2ban docker 2>/dev/null
journalctl --disk-usage 2>/dev/null; ls -lh /var/log | head -10
```

更多内容与教程见站点：低资源路线 `low-resource/`、高资源路线 `high-resource/`、创业侧 `opc/`，以及浏览器工具 `tools/`。

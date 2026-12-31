---
name: os-selection
description: 为 OPC 的云主机或托管物理机做操作系统选型。当用户问「该装什么系统」「Ubuntu 还是 Debian」「Rocky 能用吗」「这个版本还在支持周期吗」「GPU 机器装什么系统」时使用。按负载、生命周期、生态与熟悉度四个问题给出首选与备选（含版本号与 EOL 提醒），并给出上机核对 EOL 的只读命令。
---

# OS 选型（os-selection）

## 何时使用

- 新买云主机 / 托管物理机，尚未确定系统。
- 存量机器系统临近 EOL，评估是否迁移。
- 需要 GPU、信创、RHEL 兼容等特殊约束。

不适用：已经装好系统需要加固 → `os-baseline`；需要装机的具体步骤 → `os-install`。

## 先问四个问题（缺信息就只问必要的，最多 4 个）

1. **跑什么？** Web / 数据库 / GPU（NVIDIA 型号）/ 容器 / 中间件 / 信创。
2. **打算多久不动？** 1 年内 / 3 年 / 5 年。
3. **你和你的 AI 熟悉什么？** 只用过 Ubuntu / 用过 Debian / 只用过 Windows 面板 / 无偏好。
4. **有没有外部约束？** 客户指定、国产 CPU 架构（x86_64 / aarch64 / 鲲鹏 / 飞腾）、云厂商镜像列表、等保或招标要求。

## 决策表

| 场景 | 首选 | 备选 | 关键理由 |
| --- | --- | --- | --- |
| 云主机，通用 Web / 应用 / 数据库 | Ubuntu 24.04 LTS | Debian 13（Trixie） | 资料多、云镜像全、安全更新及时 |
| 托管物理机，通用服务器 | Debian 13 | Ubuntu 24.04 LTS | 稳定、轻量、变更少；Ubuntu 硬件驱动更省心 |
| GPU 训练 / 推理 | Ubuntu 24.04 LTS | Ubuntu 22.04 LTS | NVIDIA 驱动、CUDA、容器运行时官方支持完整 |
| K8s / RHEL 兼容中间件 | Rocky Linux 9 或 10 | AlmaLinux 9 / 10 | RHEL 生态、SELinux、长生命周期 |
| 容器基础镜像 | `debian:stable-slim` | `alpine` | 体积小；Alpine 注意 musl 兼容性 |
| 信创 / 政企项目 | openEuler LTS / 麒麟 / 统信（按客户要求） | — | 合规优先，先验证软件与 CPU 架构 |

### 版本与生命周期口径（截至 2026 年初，需以官网为准）

- **Ubuntu LTS**：22.04 LTS 标准支持至 2027-04；24.04 LTS 至 2029-04，可购 ESM 延长。非 LTS 版本只支持约 9 个月，不要用于生产。
- **Debian**：稳定版常规支持约 3 年 + LTS 约 2 年；13（Trixie）为当前稳定版，12（Bookworm）仍在 LTS 期。
- **Rocky Linux**：9 支持至 2032-05，10 至 2035 年左右；与 RHEL 生命周期对齐。
- **AlmaLinux**：与 RHEL 对齐。
- **Alpine**：每稳定分支约 2 年，适合容器，不建议做通用服务器。
- **已 EOL，不要用于新机器**：CentOS 7（2024-06-30 EOL）、CentOS 8（2021-12-31 EOL）、Ubuntu 20.04（标准支持 2025-05 结束）。
- **CentOS Stream**：RHEL 上游滚动预览，不是稳定发行版。

> 任何具体 EOL 日期都要提示用户到发行版官网或 endoflife.date 核对后再写进决策记录；不要凭记忆断言。

## 输出格式

1. **结论**：首选（发行版 + 版本号 + 架构）与一条理由；备选一个。
2. **对比表**：生命周期 / 生态与驱动 / 你与 AI 的熟悉度 / 外部约束，4 行以内。
3. **要避开的坑**：针对该版本列 2–3 条（如某版本默认启用某服务、某驱动需额外步骤）。
4. **EOL 提醒**：建议写进日历的日期与「何时开始评估下一次升级」。
5. **上机核对命令**（只读）：

```bash
cat /etc/os-release
uname -m && uname -r
apt list --upgradable 2>/dev/null | head -20     # Debian / Ubuntu
dnf check-update --security 2>/dev/null | head   # Rocky / Alma / openEuler
pro status 2>/dev/null || true                   # Ubuntu ESM 状态
```

6. **运维笔记一行版**：`Debian 13 | 2028 年 Q1 评估升级 | 安装日期 2026-xx-xx`。

## 检查清单

- [ ] 所选版本仍在支持周期内，未使用 EOL 系统。
- [ ] 已确认 CPU 架构（x86_64 / aarch64）与所需软件兼容。
- [ ] 已确认云厂商提供官方镜像，或物理机使用官方 ISO 并校验 SHA256。
- [ ] 结论与 EOL 提醒已写入运维笔记 / 日历。

## 红线

- 不凭记忆给出精确的 EOL 日期或版本号；不确定就写「以官网为准」并给出核对方法。
- 不为「轻」或「新」推荐 Alpine / 非 LTS / CentOS Stream 给生产服务器。
- 遇到信创、等保、招标指定 OS 时，合规要求优先于个人偏好，但要提醒用户先验证软件兼容性。

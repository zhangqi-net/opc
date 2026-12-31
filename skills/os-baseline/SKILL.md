---
name: os-baseline
description: 对刚装好的 Debian 12+ / Ubuntu 22.04+ 服务器执行上线前安全基线加固：运维用户与 SSH 仅密钥登录、ufw 防火墙、自动安全更新、fail2ban、时区与 journald 日志上限、内核参数、目录规范、Docker 日志限制。附带幂等加固脚本 harden.sh（支持 --dry-run）。当用户说「新机器怎么加固」「SSH 怎么防止被爆破」「帮我巡检服务器基线」时使用。
---

# OS 基础配置 / 安全基线（os-baseline）

## 何时使用

- 云主机重装或物理机装完系统，准备部署服务之前。
- 存量服务器做安全自查、等保整改、上线前巡检。
- 用户问「SSH 怎么配才安全」「防火墙怎么开」「日志会不会撑爆磁盘」。

不适用：机器还没装好 → `os-install`；要部署具体服务 → `service-setup`。

## 八项基线

| # | 项目 | 目标 | 验收命令 |
| --- | --- | --- | --- |
| ① | 用户与权限 | 普通运维用户 + sudo 组；禁止 root 直接登录 | `id deploy` · `sshd -T \| grep permitrootlogin` |
| ② | SSH | 仅密钥、禁密码、限制可登录用户、最大尝试 3 次 | `sshd -T \| grep -E 'passwordauthentication\|allowusers'` |
| ③ | 防火墙 | 默认拒绝入站，仅放行 80、443、限定来源的 SSH | `sudo ufw status verbose` |
| ④ | 自动更新 | 安全更新自动安装 | `systemctl status unattended-upgrades` |
| ⑤ | 入侵防护 | fail2ban 保护 SSH | `sudo fail2ban-client status sshd` |
| ⑥ | 时间与日志 | Asia/Shanghai + NTP；journald 持久化并限 1G | `timedatectl` · `journalctl --disk-usage` |
| ⑦ | Docker | 官方源安装；日志上限 10m × 3；live-restore | `docker info \| grep -E 'Logging\|Docker Root'` |
| ⑧ | 目录规范 | `/opt/stacks`、`/srv`、`/data/backup` 就位 | `ls -ld /opt/stacks /srv /data` |

## 工作流（必须按顺序）

### 1. 只读诊断（L0）

```bash
cat /etc/os-release | head -4; uname -m
id; sudo -l 2>/dev/null | head -5
sudo sshd -T | grep -E 'permitrootlogin|passwordauthentication|allowusers|maxauthtries|kbdinteractive'
sudo ufw status verbose 2>/dev/null || true
systemctl is-active fail2ban unattended-upgrades docker 2>/dev/null || true
timedatectl | grep -E 'Time zone|synchronized'
journalctl --disk-usage 2>/dev/null || true
ls -ld /opt/stacks /srv /data /data/backup 2>/dev/null || true
```

把结果整理成表格：**检查项 | 当前状态 | 是否合规 | 修复建议**，只报告不修改。

### 2. 确认前置条件（向用户逐条确认）

- 当前是用 **root 或带 sudo 的账号 + SSH 密钥** 登录的。
- 目标运维用户（如 `deploy`）已创建，且 `~/.ssh/authorized_keys` 已放入用户公钥。若尚未创建：

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo usermod -aG sudo deploy
sudo mkdir -p /home/deploy/.ssh && sudo chmod 700 /home/deploy/.ssh
# 在本地机器执行：ssh-copy-id -i ~/.ssh/id_ed25519.pub deploy@<服务器IP>
```

- 云安全组 / 机房防火墙已放行 80、443 与 SSH 端口；**保留一个已登录的终端**，另开窗口验证 `ssh deploy@<IP>` 成功后才能关闭旧会话。

### 3. 先 dry-run（L2）

脚本路径：`skills/os-baseline/scripts/harden.sh`（Debian 12+ / Ubuntu 22.04+）。

```bash
# 在仓库根目录（或把 script 路径替换为你的实际路径）
sudo bash skills/os-baseline/scripts/harden.sh --dry-run --user deploy
```

把 dry-run 输出复核一遍：确认要写入的文件（`/etc/ssh/sshd_config.d/99-opc-hardening.conf`、`/etc/sysctl.d/99-opc.conf`、`/etc/systemd/journald.conf.d/99-opc.conf`、`/etc/fail2ban/jail.d/99-opc-sshd.local`、`/etc/apt/apt.conf.d/20auto-upgrades`、`/etc/docker/daemon.json`）、ufw 规则、docker 是否安装。

### 4. 执行并验收（经用户确认后）

```bash
sudo bash skills/os-baseline/scripts/harden.sh --user deploy
# 可选：同时装 Docker 并配置日志限制
sudo bash skills/os-baseline/scripts/harden.sh --user deploy --docker
# 可选：SSH 非 22 端口 / 限定来源
sudo bash skills/os-baseline/scripts/harden.sh --user deploy --ssh-port 2222 --ssh-from 203.0.113.10
```

脚本行为要点：

- 幂等：文件内容一致就跳过；写入前会生成 `*.bak.<时间>` 备份。
- 安全性：改 sshd 后自动执行 `sshd -t`，失败自动回滚并退出。
- 保守：**只有显式传 `--user <已存在且已配置公钥的用户>` 才会写入 `PermitRootLogin no` / `PasswordAuthentication no` / `AllowUsers`**；否则只设置超时与 `MaxAuthTries`。
- 可重复执行；每次有改动会向 `/var/log/opc-changes.log` 追加一行。

验收命令：

```bash
sshd -T | grep -E 'permitrootlogin|passwordauthentication|allowusers|maxauthtries'
sudo ufw status verbose | head -12
systemctl is-active fail2ban unattended-upgrades docker
timedatectl | grep -E 'Time zone|synchronized'
journalctl --disk-usage
cat /etc/docker/daemon.json 2>/dev/null
docker ps --format '{{.Names}}\t{{.Ports}}'   # 确认没有 0.0.0.0 暴露数据库端口
```

### 5. 手工配置（脚本不适用时）

**SSH** `ssh /etc/ssh/sshd_config.d/99-opc-hardening.conf`：

```ini
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
MaxAuthTries 3
LoginGraceTime 20
AllowUsers deploy
ClientAliveInterval 300
ClientAliveCountMax 2
```

```bash
sudo sshd -t && sudo systemctl reload ssh
# 另开终端验证：ssh deploy@<IP> 成功，ssh root@<IP> 失败
```

**防火墙 + fail2ban + 自动更新**（Debian / Ubuntu）：

```bash
sudo apt update
sudo apt install -y ufw fail2ban unattended-upgrades
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw allow from <你的固定IP> to any port 22 proto tcp
sudo ufw --force enable
sudo systemctl enable --now fail2ban
sudo dpkg-reconfigure -plow unattended-upgrades   # 交互选择 Yes
```

**Docker**（官方源；中国大陆网络可改用云厂商镜像源）：

```bash
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo $VERSION_CODENAME) stable" | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

`/etc/docker/daemon.json`：

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" },
  "live-restore": true
}
```

**Rocky / Alma / openEuler 差异**：用 `dnf` + `firewalld` + `fail2ban`（`dnf install epel-release fail2ban`），`/etc/ssh/sshd_config.d/99-opc-hardening.conf` 同样适用，重载用 `systemctl reload sshd`。脚本不支持这些发行版，按本节手工执行。

## 回滚

- **SSH 被锁**：通过云控制台 VNC / 机房 IPMI 登录，删除 `/etc/ssh/sshd_config.d/99-opc-hardening.conf` 或恢复 `.bak.*`，`systemctl reload ssh`。
- **防火墙误封**：通过控制台执行 `ufw disable`，或 `ufw status numbered` 后 `ufw delete <编号>`。
- 任何 L2 改动前，如条件允许先打云主机快照。

## 检查清单

- [ ] 运维用户可密钥登录 + `sudo whoami` 为 root；root 与密码登录均已关闭。
- [ ] `ufw status verbose` 仅 80、443、限定来源的 SSH；Docker 发布端口无 `0.0.0.0` 暴露数据库 / Redis。
- [ ] `fail2ban-client status sshd` 正常；`unattended-upgrades` 运行。
- [ ] 时区 Asia/Shanghai，时钟已同步；journald 持久化且上限 1G。
- [ ] `daemon.json` 生效（`docker info` 显示 Logging Driver json-file、Docker Root Dir 符合预期）。
- [ ] `/opt/stacks`、`/srv`、`/data`、`/data/backup` 就位，属主正确。
- [ ] 变更日志有本次记录；已按要求提示用户另开窗口验证 SSH 后再关闭当前会话。

## 红线

- 不在未确认目标用户公钥可用时写入 `PermitRootLogin no` / `PasswordAuthentication no` / `AllowUsers`。
- 不把密码登录、root 登录当默认操作；但这三项只能在用户明确要求并确认公钥可用后改。
- 不关闭防火墙、不执行 `ufw disable` 来「让服务先通」；要放行就明确 `ufw allow <端口>`。
- 不执行 `chmod -R 777`、不把 SSH 私钥写入仓库或对话。
- 巡检结果只读汇报，不顺手「优化」；修改必须经用户确认。

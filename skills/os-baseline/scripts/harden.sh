#!/usr/bin/env bash
# =============================================================================
# OPC OS 基线加固脚本（Debian 12+ / Ubuntu 22.04+）
#
# 用法：
#   sudo bash harden.sh --dry-run            # 只预览，不写入任何文件
#   sudo bash harden.sh --user deploy        # 创建/校验 deploy 后收紧 SSH
#   sudo bash harden.sh --user deploy --docker
#   sudo bash harden.sh --ssh-port 2222 --ssh-from 203.0.113.10
#
# 设计原则：
#   1) 幂等：重复执行不会破坏已有配置；文件内容相同则跳过。
#   2) 保守：未显式传 --user <已存在且已配置公钥的用户> 时，不关闭 root 登录、
#      不禁用密码认证，只设置超时与登录尝试次数。
#   3) 安全：改 sshd 前校验 `sshd -t`，失败自动回滚到上一版本。
#   4) 留痕：每次有改动的执行会向 /var/log/opc-changes.log 追加一行。
#
# 注意：
#   - 执行前请保留一个已登录的终端；另开窗口验证 ssh <user>@<IP> 成功后再关闭旧会话。
#   - 云安全组 / 机房防火墙需要放行 80、443 与你的 SSH 端口。
#   - 脚本不负责备份策略与监控，完成后请继续配置定时备份（见 service-setup）。
# =============================================================================
set -euo pipefail

DRY_RUN=0
TARGET_USER=""
WITH_DOCKER=0
SSH_PORT="22"
SSH_FROM=""
CHANGED=0
LOG_FILE="/var/log/opc-changes.log"
JOURNAL_MAX_USE="1G"

usage() {
  cat <<'EOF'
用法: sudo bash harden.sh [选项]

  --dry-run            只打印将要做的事，不修改任何文件
  --user <name>        指定普通运维用户（须已存在且 ~/.ssh/authorized_keys 非空）；
                       传入后才会写入 PermitRootLogin no / PasswordAuthentication no / AllowUsers
  --ssh-port <n>       SSH 端口，默认 22（改过端口时同步传入）
  --ssh-from <CIDR>    仅允许该来源访问 SSH，例如 203.0.113.10 或 203.0.113.0/24；
                       不传则对任意来源放行 SSH 端口（建议至少用云安全组限制）
  --docker             同时安装 Docker（官方源）并配置日志上限与 live-restore
  -h, --help           显示帮助

适用系统: Debian 12+ / Ubuntu 22.04+ (apt)。其他发行版请按 SKILL.md 手工配置。
EOF
}

log()  { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[跳过]\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m[错误]\033[0m %s\n' "$*" >&2; exit 1; }

run() {
  if (( DRY_RUN )); then
    printf '  [dry-run] %s\n' "$*"
  else
    "$@"
  fi
}

run_sh() {
  if (( DRY_RUN )); then
    printf '  [dry-run] %s\n' "$1"
  else
    bash -c "$1"
  fi
}

# write_file <path> <content>
# 内容完全一致则跳过；否则先备份（*.bak.<时间>）再写入。
write_file() {
  local path="$1" content="$2"
  if [[ -f "$path" ]] && [[ "$(cat "$path")" == "$content" ]]; then
    printf '  [不变] %s\n' "$path"
    return 0
  fi
  if (( DRY_RUN )); then
    printf '  [dry-run] 写入 %s%s:\n' "$path" "$([[ -f "$path" ]] && echo '（已存在，将先备份为 .bak.*）')"
    printf '%s\n' "$content" | sed 's/^/      /'
    return 0
  fi
  mkdir -p "$(dirname "$path")"
  if [[ -f "$path" ]]; then
    cp -a "$path" "${path}.bak.$(date +%F-%H%M%S)"
  fi
  printf '%s\n' "$content" > "$path"
  printf '  [写入] %s\n' "$path"
  CHANGED=$((CHANGED + 1))
}

# ---------------------------------------------------------------------------
# 参数解析
# ---------------------------------------------------------------------------
while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) DRY_RUN=1; shift ;;
    --docker)  WITH_DOCKER=1; shift ;;
    --user)
      [[ $# -ge 2 ]] || die "--user 需要一个用户名"
      TARGET_USER="$2"; shift 2 ;;
    --ssh-port)
      [[ $# -ge 2 ]] || die "--ssh-port 需要一个端口号"
      SSH_PORT="$2"; shift 2 ;;
    --ssh-from)
      [[ $# -ge 2 ]] || die "--ssh-from 需要一个 IP 或 CIDR"
      SSH_FROM="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; die "未知参数: $1" ;;
  esac
done

[[ "$SSH_PORT" =~ ^[0-9]+$ ]] && (( SSH_PORT >= 1 && SSH_PORT <= 65535 )) || die "SSH 端口不合法: $SSH_PORT"
if [[ -n "$SSH_FROM" ]] && ! [[ "$SSH_FROM" =~ ^[0-9a-fA-F:.]+(/[0-9]{1,3})?$ ]]; then
  die "--ssh-from 不是合法的 IP 或 CIDR: $SSH_FROM"
fi

if (( DRY_RUN == 0 )) && (( EUID != 0 )); then
  die "请使用 root 或 sudo 执行（或先加 --dry-run 预览）"
fi

(( DRY_RUN == 1 )) && log "DRY-RUN 模式：只预览，不修改任何文件"

# ---------------------------------------------------------------------------
# 0. 环境检查
# ---------------------------------------------------------------------------
log "检查操作系统"
if [[ ! -r /etc/os-release ]]; then die "找不到 /etc/os-release，无法识别系统"; fi
# shellcheck disable=SC1091
. /etc/os-release
OS_ID="${ID:-unknown}"
OS_VER="${VERSION_ID:-unknown}"
case "$OS_ID" in
  ubuntu|debian) : ;;
  *) die "本脚本仅支持 Debian 12+ / Ubuntu 22.04+（当前: ${PRETTY_NAME:-unknown}）。其他发行版请按 SKILL.md 手工配置。" ;;
esac
command -v apt-get >/dev/null 2>&1 || die "未找到 apt-get"
printf '  系统: %s（ID=%s VERSION_ID=%s，架构 %s）\n' "${PRETTY_NAME:-$OS_ID}" "$OS_ID" "$OS_VER" "$(uname -m)"

# 校验目标用户与公钥
SSH_HARDEN=1
if [[ -n "$TARGET_USER" ]]; then
  if ! id "$TARGET_USER" >/dev/null 2>&1; then
    warn "用户 $TARGET_USER 不存在 → 跳过 SSH 收紧（先创建用户并配置公钥）"
    SSH_HARDEN=0
  else
    TARGET_HOME="$(getent passwd "$TARGET_USER" | cut -d: -f6)"
    if [[ ! -s "${TARGET_HOME}/.ssh/authorized_keys" ]]; then
      warn "${TARGET_HOME}/.ssh/authorized_keys 不存在或为空 → 跳过 SSH 收紧，避免把自己锁在外面"
      SSH_HARDEN=0
    fi
  fi
fi
if [[ -z "$TARGET_USER" ]]; then
  warn "未指定 --user：SSH 只设置超时与尝试次数，不关闭 root 登录、不禁用密码认证"
fi

# ---------------------------------------------------------------------------
# 1. 安装基础软件包
# ---------------------------------------------------------------------------
log "1/9 安装基础软件包（ufw fail2ban unattended-upgrades）"
PKGS=()
for p in ufw fail2ban unattended-upgrades curl ca-certificates gnupg; do
  dpkg -s "$p" >/dev/null 2>&1 || PKGS+=("$p")
done
if (( ${#PKGS[@]} == 0 )); then
  printf '  [不变] 基础软件包均已安装\n'
else
  run_sh "DEBIAN_FRONTEND=noninteractive apt-get update -qq"
  run_sh "DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ${PKGS[*]}"
fi

# ---------------------------------------------------------------------------
# 2. 时区与时间同步
# ---------------------------------------------------------------------------
log "2/9 时区 Asia/Shanghai 与 NTP 同步"
if command -v timedatectl >/dev/null 2>&1; then
  run timedatectl set-timezone Asia/Shanghai
  run timedatectl set-ntp true
else
  warn "未找到 timedatectl，跳过时区设置"
fi

# ---------------------------------------------------------------------------
# 3. 内核参数（sysctl）
# ---------------------------------------------------------------------------
log "3/9 内核参数 /etc/sysctl.d/99-opc.conf"
write_file /etc/sysctl.d/99-opc.conf "# OPC baseline: 文件句柄、inotify、连接队列
fs.file-max = 200000
fs.inotify.max_user_watches = 524288
net.core.somaxconn = 4096"
if (( DRY_RUN == 0 )); then sysctl --system >/dev/null 2>&1 || warn "sysctl --system 有告警，请手工检查"; fi

# ---------------------------------------------------------------------------
# 4. journald 持久化与体积上限
# ---------------------------------------------------------------------------
log "4/9 journald 持久化与日志上限"
write_file /etc/systemd/journald.conf.d/99-opc.conf "[Journal]
Storage=persistent
SystemMaxUse=${JOURNAL_MAX_USE}
SystemMaxFileSize=100M"
if (( DRY_RUN == 0 )); then
  mkdir -p /var/log/journal
  systemctl restart systemd-journald
fi

# ---------------------------------------------------------------------------
# 5. SSH 加固
# ---------------------------------------------------------------------------
log "5/9 SSH 加固（/etc/ssh/sshd_config.d/99-opc-hardening.conf）"
if (( SSH_HARDEN == 1 )); then
  # shellcheck disable=SC2087
  SSH_CONTENT="$(cat <<EOF
# 由 opc-infra / os-baseline harden.sh 生成
# 仅允许 ${TARGET_USER} 通过 SSH 密钥登录
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
PermitEmptyPasswords no
MaxAuthTries 3
LoginGraceTime 20
ClientAliveInterval 300
ClientAliveCountMax 2
AllowUsers ${TARGET_USER}
Port ${SSH_PORT}
EOF
)"
else
  # shellcheck disable=SC2087
  SSH_CONTENT="$(cat <<EOF
# 由 opc-infra / os-baseline harden.sh 生成（保守模式：未指定 --user）
# 未关闭 root 登录或密码认证；请手工创建运维用户并配置公钥后重新运行 --user <name>
MaxAuthTries 3
LoginGraceTime 20
ClientAliveInterval 300
ClientAliveCountMax 2
Port ${SSH_PORT}
EOF
)"
fi

SSHD_CONF=/etc/ssh/sshd_config.d/99-opc-hardening.conf
if (( DRY_RUN == 1 )); then
  write_file "$SSHD_CONF" "$SSH_CONTENT"
  printf '  [dry-run] sshd -t && systemctl reload ssh\n'
else
  PREV=""
  if [[ -f "$SSHD_CONF" ]]; then
    PREV="${SSHD_CONF}.opc-prev"
    cp -a "$SSHD_CONF" "$PREV"
  fi
  write_file "$SSHD_CONF" "$SSH_CONTENT"
  if ! command -v sshd >/dev/null 2>&1; then
    warn "未找到 sshd 可执行文件，跳过配置校验；请确认 OpenSSH Server 已安装"
  elif sshd -t 2>/tmp/opc-sshd-test.err; then
    rm -f "$PREV"
    if systemctl list-unit-files ssh.service >/dev/null 2>&1 && systemctl is-active --quiet ssh; then
      systemctl reload ssh
    elif systemctl is-active --quiet sshd; then
      systemctl reload sshd
    else
      warn "未找到运行中的 ssh/sshd 服务，请手工 reload"
    fi
    printf '  [完成] sshd 配置校验通过并已重载\n'
  else
    printf '  [回滚] sshd -t 失败，恢复原配置：\n' >&2
    cat /tmp/opc-sshd-test.err >&2 || true
    if [[ -n "$PREV" && -f "$PREV" ]]; then mv -f "$PREV" "$SSHD_CONF"; else rm -f "$SSHD_CONF"; fi
    die "SSH 配置未生效（已回滚）。请检查 /etc/ssh/sshd_config 是否包含 Include /etc/ssh/sshd_config.d/*.conf"
  fi
fi

# ---------------------------------------------------------------------------
# 6. 防火墙 ufw
# ---------------------------------------------------------------------------
log "6/9 防火墙 ufw（默认拒绝入站；放行 80、443 与 SSH ${SSH_PORT}）"
if [[ -n "$SSH_FROM" ]]; then
  SSH_RULE="ufw allow from ${SSH_FROM} to any port ${SSH_PORT} proto tcp comment 'SSH from ${SSH_FROM}'"
else
  SSH_RULE="ufw allow ${SSH_PORT}/tcp comment 'SSH'"
fi
# 先放行 SSH，再启用防火墙，避免中途断连
run ufw default deny incoming
run ufw default allow outgoing
run ufw allow 80/tcp comment 'HTTP'
run ufw allow 443/tcp comment 'HTTPS'
run_sh "$SSH_RULE"
run ufw --force enable
if [[ -z "$SSH_FROM" ]]; then
  warn "SSH ${SSH_PORT} 已对任意来源放行，建议在云安全组限制来源 IP，或下次带 --ssh-from <你的IP> 重跑"
fi

# ---------------------------------------------------------------------------
# 7. fail2ban 与自动安全更新
# ---------------------------------------------------------------------------
log "7/9 fail2ban 与 unattended-upgrades"
write_file /etc/fail2ban/jail.d/99-opc-sshd.local "[sshd]
enabled = true
port = ${SSH_PORT}
maxretry = 5
findtime = 10m
bantime = 1h"
if (( DRY_RUN == 0 )); then
  systemctl enable --now fail2ban >/dev/null 2>&1 || true
  systemctl restart fail2ban || warn "fail2ban 启动失败，请检查 /var/log/fail2ban.log"
fi
write_file /etc/apt/apt.conf.d/20auto-upgrades 'APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";'
run systemctl enable --now unattended-upgrades

# ---------------------------------------------------------------------------
# 8. 目录规范
# ---------------------------------------------------------------------------
log "8/9 目录骨架 /opt/stacks /srv /data/backup"
DIR_OWNER="${TARGET_USER:-${SUDO_USER:-}}"
for d in /opt/stacks /srv /data/backup; do
  if [[ -d "$d" ]]; then
    printf '  [不变] %s 已存在\n' "$d"
  else
    run mkdir -p "$d"
    if [[ -n "$DIR_OWNER" ]] && id "$DIR_OWNER" >/dev/null 2>&1; then
      run chown "${DIR_OWNER}:${DIR_OWNER}" "$d"
    fi
  fi
done

# ---------------------------------------------------------------------------
# 9. Docker（可选）
# ---------------------------------------------------------------------------
DOCKER_JSON='{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" },
  "live-restore": true
}'
if (( WITH_DOCKER == 1 )); then
  log "9/9 安装 Docker 并配置日志上限"
  if command -v docker >/dev/null 2>&1; then
    printf '  [不变] Docker 已安装：%s\n' "$(docker --version 2>/dev/null || echo unknown)"
  else
    if (( DRY_RUN == 1 )); then
      printf '  [dry-run] curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && sh /tmp/get-docker.sh\n'
      printf '  [dry-run] （中国大陆网络较慢时可改用云厂商镜像源，见 SKILL.md）\n'
    else
      log "  下载并执行 Docker 官方安装脚本（get.docker.com）"
      curl -fsSL https://get.docker.com -o /tmp/get-docker.sh || die "无法下载 get.docker.com 安装脚本；请改用云厂商镜像源手工安装"
      sh /tmp/get-docker.sh || die "Docker 安装失败；请检查网络或改用云厂商镜像源"
      rm -f /tmp/get-docker.sh
    fi
  fi
  if [[ -f /etc/docker/daemon.json ]] && [[ "$(cat /etc/docker/daemon.json)" != "$DOCKER_JSON" ]]; then
    warn "/etc/docker/daemon.json 已存在且内容不同，保留现有配置不覆盖。建议手工合并："
    printf '%s\n' "$DOCKER_JSON" | sed 's/^/      /'
  else
    write_file /etc/docker/daemon.json "$DOCKER_JSON"
    run systemctl enable --now docker
    if (( CHANGED > 0 && DRY_RUN == 0 )); then systemctl restart docker; fi
  fi
else
  log "9/9 跳过 Docker（未传 --docker）"
fi

# ---------------------------------------------------------------------------
# 记录与验收提示
# ---------------------------------------------------------------------------
if (( DRY_RUN == 0 && CHANGED > 0 )); then
  mkdir -p "$(dirname "$LOG_FILE")"
  printf '%s | user=%s | os-baseline harden.sh changed=%s ssh_port=%s docker=%s | rollback: 恢复对应 .bak.* 文件并重载服务\n' \
    "$(date '+%F %T')" "${SUDO_USER:-root}" "$CHANGED" "$SSH_PORT" "$WITH_DOCKER" >> "$LOG_FILE" || true
fi

cat <<EOF

=============================================================================
完成（dry-run=$DRY_RUN，改动文件数：$CHANGED）。接下来请人工验收：

  sshd -T | grep -E 'permitrootlogin|passwordauthentication|allowusers|maxauthtries'
  sudo ufw status verbose
  systemctl is-active fail2ban unattended-upgrades
  timedatectl | grep -E 'Time zone|synchronized'
  journalctl --disk-usage
  docker info 2>/dev/null | grep -E 'Logging Driver|Docker Root Dir'

必须做的一步：保持当前终端不要退出，另开一个窗口执行
  ssh ${TARGET_USER:-<你的用户>}@<服务器IP>
确认能登录后，再关闭旧会话。

回滚方法：
  - SSH：删除 /etc/ssh/sshd_config.d/99-opc-hardening.conf（或恢复 .bak.*）后 systemctl reload ssh
  - 若被锁在外面：通过云控制台 VNC / 机房 IPMI 登录处理
  - 防火墙：ufw disable（或按 ufw status numbered 删除对应规则）
EOF

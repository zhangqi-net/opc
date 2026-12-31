#!/usr/bin/env bash
# =============================================================================
# OPC 通用备份脚本模板（宿主机上的目录 / 数据库 / 配置 → /data/backup → 可选对象存储）
#
# 适用：没有用 Docker Compose 栈，或想给「非数据库」内容（站点文件、配置、证书）做备份。
# 数据库（PostgreSQL 容器）备份请用 skills/service-setup/scripts/backup.sh。
#
# 用法：
#   sudo mkdir -p /data/backup
#   sudo install -m 0750 backup.sh /opt/opc/backup.sh
#   sudo /opt/opc/backup.sh
#   # cron：每天 03:10
#   ( sudo crontab -l 2>/dev/null; echo "10 3 * * * RCLONE_REMOTE='oss:opc-backup/host' /opt/opc/backup.sh >> /var/log/opc-backup.log 2>&1" ) | sudo crontab -
#
# 可覆盖的环境变量：
#   SRC_PATHS="/srv/example /etc/nginx /opt/stacks"   # 要备份的路径（空格分隔）
#   BACKUP_DIR=/data/backup   KEEP_DAYS=14   RCLONE_REMOTE=""
# =============================================================================
set -euo pipefail

SRC_PATHS="${SRC_PATHS:-/srv/example /etc/nginx /opt/stacks}"
BACKUP_DIR="${BACKUP_DIR:-/data/backup}"
KEEP_DAYS="${KEEP_DAYS:-14}"
HOST="$(hostname -s 2>/dev/null || echo host)"

mkdir -p "$BACKUP_DIR"

if command -v flock >/dev/null 2>&1; then
  exec 9>"$BACKUP_DIR/.backup.lock"
  flock -n 9 || { echo "已有备份任务在运行，跳过"; exit 0; }
fi

# 只打包存在的路径；排除 .env 里的机密吗？——不排除，备份文件本身要 chmod 600 并异地加密保存
EXISTING=()
for p in $SRC_PATHS; do
  [[ -e "$p" ]] && EXISTING+=("$p")
done
[[ ${#EXISTING[@]} -gt 0 ]] || { echo "备份失败：SRC_PATHS 中没有任何存在的路径" >&2; exit 1; }

STAMP="$(date +%F-%H%M)"
FILE="$BACKUP_DIR/${HOST}-files-${STAMP}.tar.gz"
TMP="${FILE}.part"
cleanup() { [[ -f "$TMP" ]] && rm -f "$TMP" || true; }
trap cleanup EXIT

tar -czf "$TMP" --one-file-system --warning=no-file-changed "${EXISTING[@]}" 2>/dev/null || \
  tar -czf "$TMP" --warning=no-file-changed "${EXISTING[@]}"
mv "$TMP" "$FILE"
chmod 600 "$FILE"

# 校验压缩包完整
gzip -t "$FILE" || { echo "备份失败：gzip 校验不通过" >&2; exit 1; }

find "$BACKUP_DIR" -name "${HOST}-files-*.tar.gz" -mtime +"$KEEP_DAYS" -delete

if [[ -n "${RCLONE_REMOTE:-}" ]] && command -v rclone >/dev/null 2>&1; then
  rclone copy "$FILE" "$RCLONE_REMOTE" --quiet
  echo "已同步到：$RCLONE_REMOTE"
fi

echo "OK: $FILE ($(du -h "$FILE" | cut -f1))"

#!/usr/bin/env bash
# =============================================================================
# OPC 服务栈每日备份脚本（PostgreSQL 自定义格式 dump）
#
# 用法（建议由 cron 以 root 执行）：
#   sudo mkdir -p /data/backup
#   sudo install -m 0750 backup.sh /opt/stacks/app/backup.sh
#   ( sudo crontab -l 2>/dev/null; \
#     echo "20 3 * * * RCLONE_REMOTE='oss:opc-backup/app' /opt/stacks/app/backup.sh >> /var/log/opc-backup.log 2>&1" ) | sudo crontab -
#
# 可覆盖的环境变量：
#   STACK_DIR=/opt/stacks/app   BACKUP_DIR=/data/backup   KEEP_DAYS=14
#   DB_USER=app  DB_NAME=appdb  DB_SERVICE=postgres
#   RCLONE_REMOTE=              # 设置后（且安装了 rclone）会同步到对象存储
#
# 恢复演练（见 service-setup/SKILL.md）：
#   docker compose exec -T postgres createdb -U app appdb_restore
#   docker compose exec -T postgres pg_restore -U app -d appdb_restore --no-owner < /data/backup/appdb-YYYY-MM-DD-HHMM.dump
#   docker compose exec -T postgres psql -U app -d appdb_restore -c "\dt"
#   docker compose exec -T postgres dropdb -U app appdb_restore
# =============================================================================
set -euo pipefail

STACK_DIR="${STACK_DIR:-/opt/stacks/app}"
BACKUP_DIR="${BACKUP_DIR:-/data/backup}"
KEEP_DAYS="${KEEP_DAYS:-14}"
DB_USER="${DB_USER:-app}"
DB_NAME="${DB_NAME:-appdb}"
DB_SERVICE="${DB_SERVICE:-postgres}"
COMPOSE_FILE="${COMPOSE_FILE:-$STACK_DIR/docker-compose.yml}"

[[ -f "$COMPOSE_FILE" ]] || { echo "备份失败：找不到 $COMPOSE_FILE" >&2; exit 1; }
mkdir -p "$BACKUP_DIR"

# 防止 cron 重叠执行
if command -v flock >/dev/null 2>&1; then
  exec 9>"$BACKUP_DIR/.backup.lock"
  flock -n 9 || { echo "已有备份任务在运行，跳过"; exit 0; }
fi

STAMP="$(date +%F-%H%M)"
FILE="$BACKUP_DIR/${DB_NAME}-${STAMP}.dump"
TMP="${FILE}.part"

cleanup() { [[ -f "$TMP" ]] && rm -f "$TMP" || true; }
trap cleanup EXIT

docker compose -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" \
  pg_dump -U "$DB_USER" -Fc "$DB_NAME" > "$TMP"

[[ -s "$TMP" ]] || { echo "备份失败：dump 文件为空" >&2; exit 1; }
mv "$TMP" "$FILE"

# 校验：dump 的目录能读出来，才算一份可恢复的备份
if docker compose -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" pg_restore -l < "$FILE" >/dev/null 2>&1; then
  echo "校验通过：$(basename "$FILE")"
else
  echo "警告：pg_restore -l 无法解析 $FILE，请立即人工检查" >&2
fi

# 本地保留 KEEP_DAYS 天
find "$BACKUP_DIR" -name "${DB_NAME}-*.dump" -mtime +"$KEEP_DAYS" -delete

# 可选：同步到对象存储（需先 rclone config）
if [[ -n "${RCLONE_REMOTE:-}" ]] && command -v rclone >/dev/null 2>&1; then
  rclone copy "$FILE" "$RCLONE_REMOTE" --quiet
  echo "已同步到：$RCLONE_REMOTE"
fi

echo "OK: $FILE ($(du -h "$FILE" | cut -f1))"

---
name: service-setup
description: 用 Docker Compose + Caddy 在单台 Linux 服务器上搭建可复现的服务栈：自动 HTTPS、应用容器、PostgreSQL 16、Redis 7 与 Uptime Kuma 监控，配备份脚本、恢复演练、升级回滚与 systemd 托管模板。当用户要「部署服务」「写 docker-compose」「配 Caddy/Nginx 反向代理和 HTTPS」「定时备份 PostgreSQL」时使用。
---

# 服务搭建（service-setup）

## 何时使用

- 需要在一台机器上跑起「Web 应用 + 数据库 + 缓存 + 监控」。
- 已有 Compose 但想评审端口暴露、密码、持久化、备份。
- 需要给现有服务补 HTTPS、备份脚本、升级与回滚流程。

不适用：机器还没加固 → 先做 `os-baseline`；低资源小站点的 Nginx 静态配置见仓库 `templates/nginx-site.conf`。

## 组件与理由

| 组件 | 选择 | 理由 |
| --- | --- | --- |
| 反向代理 | Caddy 2 | 3 行配置起步，自动申请/续期 HTTPS、自动跳转 |
| 运行时 | Docker Compose | 声明式、可复现、升级即换镜像 |
| 数据库 | PostgreSQL 16 (`16-alpine`) | 功能全、`pg_dump` 备份简单 |
| 缓存 | Redis 7 (`7-alpine`) | 缓存 / 会话 / 限流 / 轻队列 |
| 监控 | Uptime Kuma 1 | 自托管拨测，HTTP / 端口 / 证书到期，多告警渠道 |

模板位于 `templates/`：`docker-compose.yml`、`Caddyfile`、`.env.example`；备份脚本 `scripts/backup.sh`。

## 目录约定

```
/opt/stacks/app/
├── docker-compose.yml      # 进 git
├── Caddyfile               # 进 git
├── .env                    # chmod 600，不进 git
├── .env.example            # 进 git
├── backup.sh               # 进 git（来自 scripts/backup.sh）
└── README.md               # 服务说明、域名、备份与恢复步骤
```

`/opt/stacks` 用 git 管理（`.gitignore` 写 `.env`、`backup.sh` 的日志）；备份放 `/data/backup`，随后同步到对象存储。

## 工作流

### 1. 只读确认现状（L0）

```bash
docker --version && docker compose version
docker ps --format 'table {{.Names}}\t{{.Ports}}\t{{.Status}}'
ls -la /opt/stacks 2>/dev/null || true
docker volume ls
df -h /data 2>/dev/null || df -h /
ss -tulpn | grep -E ':80|:443' || true
sudo ufw status verbose 2>/dev/null | head -12 || true
```

需要向用户确认：域名（解析到本机公网 IP）、应用镜像与固定版本 tag、应用监听端口、是否已有 80/443 被占用、数据盘挂载路径。

### 2. 生成文件（先出方案，等用户确认后写入；L2）

- `docker-compose.yml`：复制 `templates/docker-compose.yml` 到 `/opt/stacks/app/`，替换 `ghcr.io/yourname/app:1.0.0`、端口与数据库名。
  - **只有 Caddy 映射宿主端口**（80/443）；postgres、redis、uptime-kuma 不写 `ports`。
  - 所有服务 `restart: unless-stopped`；数据用命名卷。
  - 镜像必须用固定 tag，不用 `latest`。
- `Caddyfile`：复制 `templates/Caddyfile`，替换域名；管理面板用 `basic_auth` 保护。
- `.env`：**在服务器上生成**随机密码，不让密码出现在对话里：

```bash
cd /opt/stacks/app
cp .env.example .env
sed -i "s|^DB_PASSWORD=.*|DB_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)|" .env
sed -i "s|^REDIS_PASSWORD=.*|REDIS_PASSWORD=$(openssl rand -base64 24 | tr -d '/+=' | cut -c1-24)|" .env
chmod 600 .env
```

生成管理面板登录密码哈希（哈希可出现在 Caddyfile，明文不要）：

```bash
docker run --rm caddy:2-alpine caddy hash-password --plaintext '你的强密码'
```

### 3. 启动与验收（L1）

```bash
cd /opt/stacks/app
docker compose config -q       # 先校验 YAML 与变量
docker compose pull
docker compose up -d
docker compose ps
docker compose logs --tail=50 caddy
```

```bash
curl -sI https://app.example.com | head -12
curl -sI http://app.example.com | head -3        # 应返回 308 跳转 HTTPS
docker ps --format '{{.Names}}\t{{.Ports}}'      # 除 caddy 外不应有 0.0.0.0 映射
docker compose exec -T postgres pg_isready -U app
```

然后访问 `https://status.example.com`，用 `admin` + 密码登录 Uptime Kuma，添加 HTTP 监控、证书到期监控与告警渠道。

### 4. 备份与恢复演练（必须做）

```bash
sudo mkdir -p /data/backup
sudo install -m 0750 backup.sh /opt/stacks/app/backup.sh
# 先手工跑一次
sudo /opt/stacks/app/backup.sh
# 定时任务：每天 03:20，并上传对象存储（先 rclone config）
( sudo crontab -l 2>/dev/null; echo "20 3 * * * RCLONE_REMOTE='oss:opc-backup/app' /opt/stacks/app/backup.sh >> /var/log/opc-backup.log 2>&1" ) | sudo crontab -
```

恢复演练（导入临时库，不动生产库）：

```bash
cd /opt/stacks/app
docker compose exec -T postgres createdb -U app appdb_restore
docker compose exec -T postgres pg_restore -U app -d appdb_restore --no-owner < /data/backup/appdb-YYYY-MM-DD-HHMM.dump
docker compose exec -T postgres psql -U app -d appdb_restore -c "\dt"
docker compose exec -T postgres dropdb -U app appdb_restore
```

备份脚本要点：`pg_dump -Fc` 写入 `.part` 临时文件后原子改名；`pg_restore -l` 校验可读；按 `KEEP_DAYS`（默认 14 天）清理本地旧备份；`flock` 防重叠执行。**注意：`caddy_data` 卷（证书）与上传文件也要单独备份，脚本默认只备数据库。**

### 5. 升级与回滚

```bash
cd /opt/stacks/app
git pull --ff-only                      # 或手工修改 image tag
./backup.sh                             # 先备份
docker compose pull app
docker compose up -d app
docker compose logs --tail=50 app
# 回滚：把 image tag 改回上一版本，再 docker compose up -d app
```

**数据库 schema 迁移不可逆**：回滚镜像不等于回滚数据。涉及迁移时先备份 → 测试环境验证 → 生产执行 → 记录迁移版本；大版本迁移保留升级前完整 dump。

### 6. 非容器应用：systemd 托管

模板见仓库 `templates/myapp.service`（工作示例）：

```ini
[Unit]
Description=My App (standalone)
After=network-online.target
Wants=network-online.target

[Service]
User=deploy
WorkingDirectory=/opt/apps/myapp
EnvironmentFile=/opt/apps/myapp/.env
ExecStart=/opt/apps/myapp/current/myapp
Restart=on-failure
RestartSec=3
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=/data/myapp

[Install]
WantedBy=multi-user.target
```

```bash
sudo install -m 0644 myapp.service /etc/systemd/system/myapp.service
sudo systemctl daemon-reload
sudo systemctl enable --now myapp
systemctl status myapp --no-pager
journalctl -u myapp -n 50 --no-pager
```

### 7. 上线验收

```bash
curl -sI https://app.example.com | head -12
docker ps --format '{{.Names}}\t{{.Ports}}'
ls -l /opt/stacks/app/.env            # 应为 -rw------- 且不在 git 中
cd /opt/stacks/app && git status --short
crontab -l | grep backup
```

## 检查清单

- [ ] HTTPS 正常、HTTP 跳转 308、证书自动续期；`caddy_data` 卷已纳入备份。
- [ ] `docker ps` 中只有 Caddy 映射宿主端口；数据库 / Redis / 监控仅内部网络可达。
- [ ] `.env` 权限 600、不在 git 中；仓库无硬编码密码。
- [ ] cron 已配置、成功跑过一次、完成过一次恢复演练、备份已同步到异地。
- [ ] Uptime Kuma 已添加站点 HTTP 监控、证书到期监控与至少一个告警渠道。
- [ ] 镜像固定 tag；README 写明升级与回滚步骤。
- [ ] 面向中国大陆用户：页脚备案号与公安备案号完整；日志保留 ≥ 6 个月；由用户自行确认是否需办理经营性 ICP 许可、等保或 AI 备案。

## 红线

- 不把 PostgreSQL（5432）、Redis（6379）、Docker socket、Uptime Kuma（3001）直接映射到 `0.0.0.0`。
- 不使用 `latest` 标签、不在 Compose 或仓库里写明文密码、不在对话里让用户粘贴 `.env` 内容。
- 不执行 `docker compose down -v`、`docker volume rm`、`DROP DATABASE` 除非用户明确确认且已有备份。
- 涉及 schema 迁移、数据库主版本升级的变更按 L3 处理：先备份、保留回滚方案、用户逐步确认。
- 不替用户决定域名与备案事项；域名未解析或 80/443 不可达时，Caddy 申请证书会失败——先排查 DNS 与安全组。

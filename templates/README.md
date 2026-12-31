# templates/

可直接复制使用的配置与脚本模板。它们与站点内容一一对应，但**不会自动部署到你的服务器**——请按注释替换域名、路径与密码后再使用。

| 文件 | 用途 | 对应章节 |
| --- | --- | --- |
| `cost-model.csv` | 云资源成本核算表（9 类科目 + MAU/MRR/单用户成本，含 3 个月示例） | [云资源成本核算](https://zhangqi-net.github.io/opc/high-resource/cost-accounting/) |
| `nginx-site.conf` | Nginx 站点配置：静态站点 / 反代应用（与 certbot 配合） | [网站搭建](https://zhangqi-net.github.io/opc/low-resource/website/) |
| `Caddyfile` | Caddy 2 站点配置：自动 HTTPS、静态站点、反代、basic_auth 面板 | [网站搭建](https://zhangqi-net.github.io/opc/low-resource/website/) |
| `myapp.service` | systemd unit 模板（非容器应用托管 + 基础加固） | [服务搭建](https://zhangqi-net.github.io/opc/high-resource/skills/service-setup/) |
| `backup.sh` | 通用目录备份脚本（tar.gz + 校验 + 保留天数 + 可选 rclone 同步） | [备份恢复](https://zhangqi-net.github.io/opc/low-resource/database-cache/) |

## 使用提醒

- `.env` 与含密码的文件不要提交到 git；备份文件默认 `chmod 600`。
- 备份只有恢复过才算数：至少每季度把一份备份恢复到临时目录或临时库验证一次。
- Nginx / Caddy 配置里的域名只是占位示例（`example.com`），使用前必须替换。
- `backup.sh` 与 `harden.sh` 建议 `chmod 750` 并只允许 root 执行。

## 更多模板

Docker Compose 全栈模板、Caddyfile（容器版）与 PostgreSQL 备份脚本在：

- `skills/service-setup/templates/docker-compose.yml`
- `skills/service-setup/templates/Caddyfile`
- `skills/service-setup/scripts/backup.sh`
- `skills/os-baseline/scripts/harden.sh`（幂等加固脚本，支持 `--dry-run`）

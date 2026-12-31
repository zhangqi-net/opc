---
name: os-install
description: 指导 OPC 完成操作系统安装：云主机重装、托管物理机 U 盘或 IPMI 安装、BIOS/UEFI 设置、分区方案（系统盘与数据盘分离）、数据盘挂载、静态网络配置与首次登录验收。当用户要重装系统、装机、分区、挂载新硬盘、装完系统不知道下一步做什么时使用。
---

# 系统安装（os-install）

## 何时使用

- 新购云主机 / 托管物理机首次装机。
- 云主机重装系统（会清空系统盘）。
- 新增数据盘需要格式化并挂载到 `/data`。
- 装完系统后的首次登录验收。

不适用：还没决定装什么系统 → 先走 `os-selection`；系统已能登录，要加固 → `os-baseline`。

## 前置检查（先只读，再动手）

```bash
# 当前系统、磁盘与已有挂载
cat /etc/os-release | head -4
lsblk -o NAME,SIZE,FSTYPE,LABEL,MOUNTPOINT,UUID
df -h
# 是否已有数据盘、是否已分区
sudo parted -l 2>/dev/null
# 云主机：确认实例 ID、地域、公网 IP、安全组、云盘列表（在控制台核对）
```

**在用户确认「知道这是一次清空操作，且已有备份」之前，不给出任何格式化 / 重装命令。**

## 两条路径

| | 云主机重装 | 物理机安装 |
| --- | --- | --- |
| 入口 | 云控制台 → 实例 → 重装系统 | IPMI/BMC 虚拟光驱挂 ISO，或 U 盘启动 |
| 耗时 | 5–15 分钟 | 30–60 分钟 |
| 数据风险 | 清空系统盘；数据盘看厂商选项 | 装错盘 / RAID 配错会清空数据盘 |
| 准备 | 快照 + 备份；记下安全组、数据盘挂载 | 官方 ISO + SHA256 校验；静态 IP/网关/DNS；BMC 密码 |

## 云主机重装步骤

1. 给系统盘打快照；确认数据库与文件已备份到异地（对象存储或另一台机器）。
2. 控制台停止实例。
3. 选择官方镜像（Ubuntu 24.04 LTS / Debian 13 等）；登录方式选**密钥对**，绑定已有公钥。
4. 重装并等待启动，确认实例状态与公网 IP。
5. 恢复安全组：只放行 80、443 和**限定来源**的 SSH 端口。数据盘在控制台确认已挂载，再按下面「挂载数据盘」处理。
6. 首次登录验收（见下），然后进入 `os-baseline`。

> 提醒：**换公网 IP、退订重建实例、迁移地域**可能导致 ICP 备案接入信息不一致，需要办理变更接入；仅重装系统通常不影响备案。面向中国大陆用户时务必提示。

## 物理机安装步骤

1. 从发行版官网下载 ISO，并核对 SHA256：
   ```bash
   sha256sum debian-13.x.x-amd64-netinst.iso
   # 与官网 SHA256SUMS 逐位比对
   ```
2. 制作启动介质：优先用 IPMI/BMC 虚拟光驱挂 ISO；U 盘用 Ventoy / Rufus / balenaEtcher。
3. BIOS/UEFI 设置：

   | 项目 | 建议 |
   | --- | --- |
   | 启动模式 | UEFI（GPT 分区） |
   | Secure Boot | 可关闭，或使用支持签名的发行版 |
   | 虚拟化 | 开启 VT-x / AMD-V / SVM |
   | 存储控制器 | AHCI，或与硬件 RAID 卡一致 |
   | IPMI / BMC | 立即修改默认密码，限制来源 IP |
   | 来电自启 | 开启（Restore on AC Power Loss） |

4. 安装时做对四件事：时区 `Asia/Shanghai`；主机名可读（如 `opc-prod-01`）；按下方分区；勾选安装 OpenSSH Server 并放入公钥。
5. 重启拔掉安装介质；静态 IP 环境按下面「静态网络」配置；保留一个 IPMI/Console 会话直至网络确认可用。

## 分区方案：让重装不丢数据

| 挂载点 | 大小 | 说明 |
| --- | --- | --- |
| `/boot/efi` | 512M–1G | UEFI 必需，FAT32 |
| `/` | 40–80G（ext4 或 xfs） | 系统与软件；不要占满整盘，留给日志和更新 |
| `/var`（可选独立） | 20–40G | 日志与容器镜像增长快 |
| `/data` | 剩余全部（独立数据盘） | 应用数据、数据库、备份、Docker data-root |
| `swap` | 2–4G（内存 ≥ 32G 可 0–2G 或不用） | 应急兜底，不是性能方案 |

**原则：系统盘只放系统，数据盘独立挂载到 `/data`。** 重装时只格式化系统盘，数据盘在 fstab 重新挂上即可。

## 挂载数据盘（含自动挂载）

```bash
# 1) 确认设备名，别写错盘！
lsblk -o NAME,SIZE,FSTYPE,LABEL,MOUNTPOINT,UUID

# 2) 仅首次：格式化（会清空该盘，先确认设备名与备份）
sudo mkfs.ext4 -L data /dev/sdb

# 3) 用 UUID 写入 fstab，避免设备名漂移
sudo mkdir -p /data
UUID=$(sudo blkid -s UUID -o value /dev/sdb)
echo "UUID=$UUID  /data  ext4  defaults,noatime,nofail  0  2" | sudo tee -a /etc/fstab
sudo mount -a
df -h /data
```

`nofail` 防止数据盘故障时系统卡在启动；`noatime` 减少无用写入。挂载后把应用数据、Docker data-root、备份放到 `/data` 下（如 `/data/apps`、`/data/backup`、`/data/docker`）。

## 静态网络（物理机）

Ubuntu（Netplan）：

```yaml
# /etc/netplan/01-static.yaml — 网卡名与 IP 按实际替换
network:
  version: 2
  ethernets:
    eno1:
      addresses: [203.0.113.10/24]
      routes:
        - to: default
          via: 203.0.113.1
      nameservers:
        addresses: [223.5.5.5, 119.29.29.29]
```

```bash
sudo netplan apply
ip -brief addr show && ip route && ping -c 3 223.5.5.5
```

Debian 物理机用 `/etc/network/interfaces` 或 NetworkManager（`nmcli`）；Rocky 用 `nmcli`。

## 首次登录验收

```bash
cat /etc/os-release && uname -m
timedatectl                                   # 时区应为 Asia/Shanghai
ip -brief addr && ip route
df -h && lsblk
free -h
systemctl is-enabled sshd 2>/dev/null || systemctl is-enabled ssh
sudo parted -l 2>/dev/null | head -20
cat /proc/mdstat 2>/dev/null                  # 软件 RAID 是否降级
dmesg -T | grep -iE 'error|fail' | tail -10
```

- [ ] `ssh deploy@<IP>` 密钥登录成功（不是密码），`sudo whoami` 返回 root。
- [ ] 数据盘已自动挂载；重启一次仍正常。
- [ ] 时区为 `Asia/Shanghai`，`timedatectl` 显示时钟同步。
- [ ] 磁盘、RAID 无报错；BMC 默认密码已修改。
- [ ] 安全组 / 防火墙仅放行 80、443 与限定来源的 SSH。

下一步：`os-baseline`（SSH 加固、防火墙、自动更新、fail2ban、日志、Docker）。

## 红线

- 任何 `mkfs`、`fdisk`、`parted`、`wipefs`、`mdadm --create` 命令前，必须让用户确认**设备名**与**该盘上的数据可以丢弃**；设备名不确定时先 `lsblk` 核对，不得猜测。
- 重装 / 装机前必须有快照或备份，「应该没重要数据」不算确认。
- 改网络配置时保留 IPMI/Console 会话；远程改网络不得关闭唯一的登录通道。
- 面向中国大陆的用户：提醒备案主体、接入商与公网 IP 变更的关系，不代替用户判断是否需办变更。

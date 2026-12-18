# 在 Ubuntu ECS 部署摄影博客

以下示例使用 Node.js 22.13+、npm、Git、Nginx、systemd、curl 和 util-linux 中的 flock。源码目录可以自选。生产程序固定放在 `/opt/photo-blog`。已经正常运行的实例直接看[日常更新](#日常更新)，不需要重新初始化。

## 首次安装

### 1. 准备独立的配置和数据

以下安装命令按 root 身份执行。先将可信的仓库克隆到 ECS，切到要发布的分支，确认 `git branch -vv` 显示正确的上游。所有构建命令在仓库根目录执行。用 `node -v`、`/usr/bin/node -v`、`free -h`、`df -h /opt` 核对运行环境。小内存机器建议先准备交换空间，2 GiB 以下内存可从 4 GiB swap 起步。

```bash
id photo-blog >/dev/null 2>&1 || useradd --system --home-dir /opt/photo-blog --shell /usr/sbin/nologin photo-blog
install -d -m 755 /opt/photo-blog
install -d -o photo-blog -g photo-blog -m 750 /var/lib/photo-blog/{data,storage}
test -e /opt/photo-blog/.env || install -m 640 -o root -g photo-blog .env.example /opt/photo-blog/.env
```

编辑 `/opt/photo-blog/.env`，保留已有配置。首次使用可以先选本地存储。设置自己的 `NUXT_PUBLIC_ICP_NUMBER`，该变量会公开显示在首页。已有网站沿用原数据库和媒体路径。

```dotenv
HOST=127.0.0.1
PORT=3000
JOURNAL_DATA_DIR=/var/lib/photo-blog/data
JOURNAL_MEDIA_DIR=/var/lib/photo-blog/storage
JOURNAL_REPOSITORY=sqlite
JOURNAL_SEED=false
JOURNAL_MEDIA_PROVIDER=local
```

### 2. 在目标 Linux 上构建

本节的复制命令只用于空白安装。Node 的部分依赖含原生模块，按服务器架构安装。在源码目录执行。

```bash
npm ci --include=dev
nice -n 10 npm run build
test -s .output/server/index.mjs && test -d .output/public/_nuxt && test -s .output/nitro.json
cp -a .output/{server,public,nitro.json} /opt/photo-blog/
node --env-file=/opt/photo-blog/.env scripts/create-admin.mjs owner
chown -R photo-blog:photo-blog /var/lib/photo-blog/data
```

将 `owner` 换成自己的管理员名。按提示输入密码，无需把密码写入文件。生产网页关闭首次注册。已有账号跳过创建。使用相同的程序用户读写 SQLite，确保数据库所在目录也能写入。

### 3. 托管服务

保存以下内容到 `/etc/systemd/system/photo-blog.service`。如 Node 不在示例位置，按 `command -v node` 调整，并保证服务用户有执行权限。

```ini
[Unit]
Description=Photo Blog
After=network-online.target
Wants=network-online.target

[Service]
User=photo-blog
Group=photo-blog
WorkingDirectory=/opt/photo-blog
Environment=NODE_ENV=production
ExecStart=/usr/bin/node --env-file=.env server/index.mjs
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
systemctl daemon-reload
systemctl enable --now photo-blog
systemctl --no-pager status photo-blog
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/gallery
```

确认返回 200。只启动一个 Node 进程，安全组只对网站开放 80/443，运维端口限制可信来源，无需对外开放 3000。

### 4. 配置 Nginx 和 HTTPS

按[云服务复盘](oss-deployment.md)准备 DNS。先用 `nginx -T` 检查已有站点，避免重复的 server_name。下例适合 Ubuntu 新站，域名换成自己的，只保留已完成解析的名称。将内容保存到 `/etc/nginx/sites-available/photo-blog`。

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
    client_max_body_size 50m;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 180s;
        proxy_send_timeout 180s;
    }
}
```

新站启用后检查语法再重载。若已安装带 Nginx 插件的 Certbot，可用下列命令配置主站和 www 的 HTTPS。图片域名证书单独部署到 CDN。

```bash
ln -s /etc/nginx/sites-available/photo-blog /etc/nginx/sites-enabled/photo-blog
nginx -t && systemctl reload nginx
certbot --nginx -d example.com -d www.example.com
certbot renew --dry-run
```

访问主站、`/gallery` 和 `/admin/login`。生产登录需要 HTTPS。上传上限为每张 40 MiB，Nginx 的 50m 为请求包装留出余量。启用 OSS 时还应完成[上传与私有访问检查](oss-deployment.md)。

## 日常更新

在仓库根目录执行 `bash deploy/update.sh`。也可以在任意位置运行 `bash /你的源码目录/deploy/update.sh`。首次引入脚本时，先在已有克隆中执行 `git pull --ff-only` 获取该文件。需要有权更新源码、写入程序目录和管理该服务。

- **首次核对**　`systemctl show photo-blog -p WorkingDirectory -p ExecStart --no-pager` 应与上述布局一致。脚本从自身定位仓库，默认运行目录为 `/opt/photo-blog`，必要时可用 `PHOTO_BLOG_APP_DIR` 指向同样布局的绝对路径。脚本会核对 systemd 的实际工作目录，不一致时在停服前退出。健康检查固定访问本机 3000 端口。
- **更新过程**　先获取互斥锁并检查工作区、上游和内存，再快进拉取、安装依赖、低优先级构建。校验通过后才短暂停服，切换 `server/`、`public/` 和 `nitro.json`，启动后检查服务状态与 `/gallery` 的 HTTP 200。如果检查失败会尝试恢复原程序。更新不会改动运行目录的 `.env`、数据库、媒体或历史备份。
- **版本命名**　统一使用 UTC 时间加 12 位 Git 提交号，例如 `20261211T093000Z-123456789abc`。当前编号在 `.version` 中，归档放在 `versions/版本号/`。首次接管的旧包缺少提交号，仅它使用文件时间加 `-legacy`。历史遗留的隐藏目录保留原样，不自动清理。定期核对 `du -sh /opt/photo-blog/versions/*`，按磁盘容量决定保留范围。
- **回退范围**　回退只切换程序文件，源码分支、数据及云端对象保持原样。数据库结构变更前先备份并确认版本兼容性。切换期间请暂停上传和发布。若机器断电或遭遇强制终止，先检查运行目录、归档及临时构建目录的完整性，再启动服务。

```bash
bash deploy/update.sh --list
# 从列表选取实际版本号，按需执行
bash deploy/update.sh --rollback 20261211T093000Z-123456789abc
```

更新后检查公网首页、照片和后台。若本机检查成功但公网异常，用 `journalctl -u photo-blog -n 80 --no-pager` 和 `nginx -t` 排查，再检查 DNS、证书和缓存。只在源码目录构建并重启服务无法更新其他工作目录里的程序。

## 动态点赞

更新后，首次访问动态时应用会在原 SQLite 数据库内自动创建 `post_likes` 表。无需手工迁移。浏览器沿用有效期一年的 `journal_visitor` Cookie，每条公开动态可点赞一次，再点一次取消。换设备、清除 Cookie 或 Cookie 过期后，之前的赞会保留，新访客身份可以再次点赞。后台的「本浏览器不计入浏览量」只影响浏览统计。

主站需通过 HTTPS 访问，反向代理应转发 Cookie 并允许 `PUT`。请让 `/about`、`/api/public/posts` 和其子路径保留应用返回的 `private, no-store`，避免缓存其他访客的点赞状态。上线后可在两个独立浏览器里各点一次赞，刷新后台确认共两赞，再用其中一个浏览器取消，确认剩余一赞。

## 备份

在源码目录执行 `node --env-file=/opt/photo-blog/.env scripts/backup.mjs` 生成 SQLite 一致性备份，需确认环境变量指向真实数据目录。另行备份媒体目录、环境配置和两只 OSS 桶，备份保存在程序目录之外并定期验证可恢复性。版本归档只包含程序。

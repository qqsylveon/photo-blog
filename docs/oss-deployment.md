# OSS 接入与上线步骤

后台上传 → ECS 上的 Sharp 处理 → 原图和展示图存入 OSS → 摄影集发布图通过 CDN 展示。

**代码已支持；仍需在 ECS 配置、运行检查并部署。** 本地开发默认使用磁盘，不会自动访问阿里云。

## 1. 确认云端配置

| 项目 | 配置 |
| --- | --- |
| ECS / OSS 地域 | 杭州 |
| 展示 Bucket | `qqsylveon-photo-blog`，私有；CDN 仅回源此 Bucket |
| 私有 Bucket | `qqsylveon-photo-blog-private`，私有，开启阻止公共访问，不绑定 CDN |
| 图片域名 | `https://img.qqsylveon.love`，CNAME、证书和同账号 OSS 私有回源已配置 |
| ECS 角色 | `PhotoBlogEcsRole`，在原有证书自动化权限之外追加 OSS 策略 |

两桶都不能使用公共读写。展示桶也应为私有，已有文件的 ACL 应继承 Bucket 或私有；已显式公共读的对象不会因为修改 Bucket ACL 自动变私有。

给 ECS 角色添加 `PhotoBlogOssAccess`，不要替换已有角色或证书策略：

```json
{
  "Version": "1",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["oss:GetObject", "oss:PutObject", "oss:DeleteObject"],
    "Resource": [
      "acs:oss:*:*:qqsylveon-photo-blog/*",
      "acs:oss:*:*:qqsylveon-photo-blog-private/*"
    ]
  }]
}
```

网站使用 ECS IMDSv2 获取临时凭证，自动刷新，并使用 OSS V4 签名。无需在 `.env` 填 AccessKey。CDN 回源角色和 ECS 实例角色是两种独立授权。

## 2. 配置 ECS 上的项目

在 Linux 服务器安装与构建依赖；不要上传 Windows 的 `node_modules` 或 `.output` 代替 Linux 构建。Node 版本须满足项目要求（至少 22.13，建议使用受支持的较新 Node 22 版本）。

```bash
npm ci --include=dev
test -e .env || cp .env.example .env
```

如果 `.env` 已存在，直接编辑，不执行覆盖。保留已有数据路径，在其中设置：

```dotenv
JOURNAL_DATA_DIR=data
JOURNAL_MEDIA_DIR=storage
JOURNAL_SEED=false
JOURNAL_REPOSITORY=sqlite
JOURNAL_MEDIA_PROVIDER=oss
JOURNAL_OSS_REGION=oss-cn-hangzhou
JOURNAL_OSS_PUBLIC_BUCKET=qqsylveon-photo-blog
JOURNAL_OSS_PRIVATE_BUCKET=qqsylveon-photo-blog-private
JOURNAL_CDN_BASE_URL=https://img.qqsylveon.love
JOURNAL_OSS_ROLE_NAME=PhotoBlogEcsRole
JOURNAL_OSS_INTERNAL=true
```

若实际私有 Bucket 名称不同，修改相应值与 RAM 策略。相对路径基于项目工作目录；生产服务建议使用固定绝对路径。`.env` 不提交 Git。

在 **ECS** 内执行：

```bash
npm run media:check
```

该命令只对两个 Bucket 中随机生成的 `checks/<uuid>.txt` 执行上传、回读、匿名访问保护检查和删除，不修改现有图片。两桶都应通过。若执行中断，可能留下很小的检查文件，可在控制台按 `checks/` 前缀核对清理。不要将这个前缀用于个人文件。

内部 Endpoint 只适用于杭州同地域阿里云网络。开发电脑不具备 ECS 元数据身份，仅设置 `JOURNAL_OSS_INTERNAL=false` 并不会获得上传权限；本地开发保持 `JOURNAL_MEDIA_PROVIDER=local`。

## 3. 调整 Nginx 和 CDN

在网站实际使用的 Nginx `server` 内合并这些配置，保留已有域名和 HTTPS 证书：

```nginx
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
```

然后检查并重载：

```bash
sudo nginx -t && sudo systemctl reload nginx
```

网站每张最大 **40 × 1024 × 1024 字节（界面标为 40MB）**，边界值允许。保留 JPEG/PNG/WebP、静态图、5000 万像素限制；头像仍为 5MB。一次选择多张时逐张上传和处理，不会把 100 张作为一个请求。实际相机照片尺寸较大，上线时应观察内存峰值与处理时间。

在 CDN 为 **目录 `/gallery/` 设置 60 秒缓存**，使其优先级高于现有 `/` 的长缓存规则；优先遵循源站 `Cache-Control`，不要开启忽略源站不缓存标头或用其他规则延长图片缓存。其他页面/API、后台和动态媒体不要通过该图片域名代理。可为 403/404 设置短缓存，避免首次访问的错误结果长时间残留。

每次发布使用新的路径：

```text
gallery/<图片编号>/<本次发布编号>/1280.webp
```

撤回立即从网站列表和媒体入口隐藏，并删除 OSS 中该次发布的展示图；删除失败会在 SQLite 排队，后台每分钟重试。**CDN/浏览器已缓存副本可在源站删除后继续存在至缓存过期；若清理故障一直未恢复，旧 CDN 原链接仍可能读取源站文件。** 后台的撤回不代表已下载内容可被收回。请保证 ECS 的删除权限，并检查待清理任务。

动态配图始终存私有桶，通过 `/media/` 校验当前动态权限并返回 `private, no-store`，改为私密后新的匿名请求立即返回 404。摄影集公开展示流量走 CDN；动态配图和管理员预览流量仍经过 ECS。

## 4. 迁移现有照片

迁移必须使用包含**同一份数据库与整个 `storage/`** 的项目数据。若照片还在 Windows 开发机，先把数据完整复制至 ECS 的持久目录；迁移命令不会替你从开发机传输文件，也不抓取远程示例图片。

停止正在写入这份数据库的应用进程，然后先预览：

```bash
npm run media:migrate -- --dry-run
```

检查报告中 `planned`、`missing`、`failed` 与逐条结果。云端已迁移、删除或外部示例图片会跳过；文件缺失会单独报告，不能忽略。确认原始文件及三个尺寸展示图齐全后执行：

```bash
npm run media:migrate -- --apply
```

实际迁移会：

1. 自动将一致性 SQLite 备份写入 `JOURNAL_DATA_DIR/backups/`；备份失败则不上传、不修改记录。
2. 逐张将原图和展示图上传私有桶，并回读校验。
3. 仅为摄影集中已发布的照片准备 CDN 展示图；动态图片不会进入展示桶。
4. 校验完成后才更新该条存储信息，保留 ID、标题、分类、EXIF、顺序、发布时间和浏览量。

本地文件不会删除。部分失败时，成功记录保留进度，失败记录保持原样；修复后重复执行可续传，已完成记录跳过。不要在网站运行或多个迁移进程同时访问数据库时迁移。

需要回退时，先停止应用，保留当前 OSS 配置，预览并执行反向迁移：

```bash
npm run media:rollback -- --dry-run
npm run media:rollback -- --apply
```

反向迁移先备份当前数据库，再从私有桶恢复所有当前原图和展示图（含上线后新增的照片），核对已有本地文件不冲突；删除并确认旧 CDN 源文件已不可读取后，才在事务中切回本地媒体记录。标题、动态、浏览量等当前数据不被旧备份覆盖；OSS 私有文件仍保留。成功后把 `.env` 的 `JOURNAL_MEDIA_PROVIDER` 改为 `local` 再启动。已有浏览器/CDN 缓存仍遵循前述过期规则。

若回退中断或清理失败，保持网站停止状态，修复网络/权限后重新执行。不要直接恢复任意一次迁移前备份：续传时生成的备份可能已包含部分云端记录，而且直接恢复会丢失新增内容及旧 CDN 源文件的清理信息。备份是事故恢复材料，正常回退优先使用上述反向迁移。

若磁盘写满或进程恰在写文件时中断，可能留下未写完的本地文件。工具会将其视为冲突并停止，避免覆盖个人文件；先把提示路径下的冲突文件单独备份移开，核对 OSS 私有原件仍完整后再重试。不要删除数据库或 OSS 私有文件来解决冲突。

## 5. 构建、启动并验收

```bash
npm run typecheck
npm run build
NODE_ENV=production HOST=127.0.0.1 PORT=3000 node --env-file=.env .output/server/index.mjs
```

将该入口交给系统服务托管，设置正确工作目录、固定 Node 路径与环境变量，**只启动一个应用进程**。生产管理员 Cookie 需要 HTTPS。没有管理员时，使用 `node --env-file=.env scripts/create-admin.mjs admin` 交互创建。

验收：上传一张 30 多 MB 的真实照片，查看原图仅在私有桶、三个 WebP 已生成；发布后检查前台图片域名为 `img.qqsylveon.love`；撤回后网站不可见，清理队列最终清空。发布一条带图私密动态，匿名图片请求应为 404；公开再改私密后仍应返回 404。

数据库/账号/文案/浏览量仍保存在 ECS SQLite 中，OSS 只替代媒体存储。继续备份数据库，定期备份两个 Bucket；云存储模式下 `storage/` 可保留失败重试原图和未迁移文件，因此迁移与回退完成前仍需备份。

排查：

| 现象 | 检查 |
| --- | --- |
| 上传直接 413 | Nginx 上限是否 50m；文件是否超过 40MB |
| 请求结束时 502/504 | 上传/Sharp/OSS 耗时、Nginx 超时、ECS 内存及磁盘空间 |
| OSS 检查失败 | ECS 角色是否绑定、策略是否授权两个实际 Bucket、杭州内网连接是否正常 |
| CDN 图片 403 | 私有回源授权、Referer 白名单、证书与 Bucket/对象权限 |
| 迁移 missing/failed | 源路径、文件是否完整、回读校验和云权限；不要删除本地媒体 |
| 撤回清理未完成 | `media_cleanup` 表中的待删除键、OSS 删除权限和服务器网络 |

参考：[ECS 实例角色](https://help.aliyun.com/zh/ecs/user-guide/attach-an-instance-ram-role-to-an-ecs-instance)、[OSS Node.js SDK](https://help.aliyun.com/zh/oss/developer-reference/nodejs-sdk/)、[CDN 私有回源](https://help.aliyun.com/zh/cdn/user-guide/grant-alibaba-cloud-cdn-access-permissions-on-private-oss-buckets)。

## 代码验证记录

2026-11-22：161 项单元/集成/组件测试、4 项 Chrome 回归（含 32/40MB 上传与超限拒绝）、类型检查和生产构建通过；隔离生产服务的首页、摄影集、关于我以及匿名访问保护检查通过。云端网络边界使用测试存储验证；真实 ECS 凭证、OSS/CDN 配置和个人数据迁移仍须执行本文验收。

Nuxt 已更新到 4.6.4，修复原版本已公开的权限/缓存问题。当前生产依赖审计高危/严重为 0，仍有 8 项中等级提示，来自归档/构建链的 `minimatch` 传递依赖；公开 API 不接受文件匹配模式。后续依赖维护应保留框架安全修复并验证兼容性。

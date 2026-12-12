# PHOTO JOURNAL

用 Nuxt、Vue 和 SQLite 搭建的个人摄影博客。支持分类摄影集、照片查看器、图文动态和单人后台。开发时用本地磁盘，生产环境可接入 OSS 与 CDN。

## 本地运行

使用 Node.js 22.13 或更高版本和 npm。在项目根目录执行以下命令。已有 `.env` 时跳过复制，Windows PowerShell 可用 `Copy-Item .env.example .env`。

```bash
cp .env.example .env
npm ci --include=dev
npm run dev
```

打开 [首页](http://127.0.0.1:3000/) 或 [管理后台](http://127.0.0.1:3000/admin/login)。首次在本机初始化管理员，密码至少 12 位。默认数据和媒体分别存入 `data/`、`storage/`。请勿提交这些目录、环境文件、证书或密钥。

## 构建与部署

```bash
npm test
npm run typecheck
npm run build
HOST=127.0.0.1 PORT=3000 node --env-file=.env .output/server/index.mjs
```

生产环境设置 `JOURNAL_SEED=false`，使用固定的绝对数据路径，单进程运行，通过 HTTPS 提供后台。首次安装请看 [ECS、systemd 和 Nginx](docs/deployment.md)。图片上云请看 [从零接入 OSS、RAM、DNS 和 CDN](docs/oss-deployment.md)。

已按上述布局部署的服务器，在源码仓库执行一次即可拉取并上线当前分支的上游版本。

```bash
bash deploy/update.sh
```

用 `bash deploy/update.sh --list` 查看版本，`bash deploy/update.sh --rollback 版本号` 切回指定程序版本。更新和回退都保留线上配置、数据库与照片。

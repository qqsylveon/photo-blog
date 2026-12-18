# 从零接入 OSS、RAM、DNS 和 CDN

目标是让访客通过图片域名浏览已发布的照片，同时把相机原件和草稿保留在私有空间。下面以同一阿里云账号、杭州地域、ECS 上的单实例应用为例。域名、桶名和角色名都是示例，换成自己的值。主站运行方式见 [ECS 部署手册](deployment.md)。

## 1. 先确定访问路径

| 谁在访问 | 路径 | 用途 |
| --- | --- | --- |
| 访客和管理员 | `example.com` → Nginx → 本机 3000 端口 | 网页、后台上传、动态图片和权限检查 |
| ECS 应用 | 实例 RAM 角色 → OSS 同地域内网 | 保存、读取、删除对象 |
| 访客看摄影集、后台预览已发布照片 | `img.example.com` → CDN → 展示桶 | 复用同一发布版本的 WebP |
| 站点进程 | ECS 本地 SQLite | 照片记录、分类、账号、文案和浏览数 |

后台每次上传一张原图，服务器先处理并生成 640、1280、1920 三档 WebP，再把原件与各档展示图写入原图桶。发布摄影集时，应用把展示图复制到展示桶并回读校验。每次发布都有独立路径。上传草稿无需手动到 OSS 再传一遍，直接在 OSS 上传也不会自动建立网站记录。动态配图由网站鉴权提供，不走摄影集的公开 CDN 路径。

## 2. 建两个私有 Bucket

在 OSS 控制台的 Bucket 列表中创建下列桶。名称需全局唯一。ECS 和两桶选同一地域，使用标准存储。核对试用包支持的地域和冗余类型，再选本地冗余 LRS 或同城冗余 ZRS。

| 用途 | 示例名称 | 应用使用的对象前缀 | 允许回源 |
| --- | --- | --- | --- |
| 原图桶 | `journal-originals-example` | `originals/`、`derivatives/`、`checks/` | 不接入 CDN |
| 展示桶 | `journal-display-example` | `gallery/`、`checks/` | 只作为图片域名的源站 |

两个桶都设为私有，开启阻止公共访问，文件 ACL 继承 Bucket。迁移旧桶时先配置并验证 CDN 私有回源，再收紧公开读，核查既有对象 ACL 和 Bucket Policy。不要将原图、数据库、备份或凭证放在展示桶中。开启私有回源后，知道对象路径的访客仍可能通过 CDN 读取展示桶内的对象。

## 3. 授权 ECS 访问 OSS

1. 进入 RAM 控制台的角色管理，创建可信实体为阿里云服务、受信服务为云服务器 ECS 的普通服务角色。示例名为 `JournalEcsRole`。已有实例角色时，在该角色追加权限，保留原有策略。
2. 新建自定义权限策略，选择脚本编辑，将以下策略中所有示例桶名换成实际桶名。策略仅授权应用使用的对象路径，包含自检的 `checks/`。此应用不需要列举全账号的桶，也不需要 OSS 管理权限。

```json
{
  "Version": "1",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["oss:GetObject", "oss:PutObject", "oss:DeleteObject"],
    "Resource": [
      "acs:oss:*:*:journal-originals-example/originals/*",
      "acs:oss:*:*:journal-originals-example/derivatives/*",
      "acs:oss:*:*:journal-originals-example/checks/*",
      "acs:oss:*:*:journal-display-example/gallery/*",
      "acs:oss:*:*:journal-display-example/checks/*"
    ]
  }]
}
```

3. 将策略授权给角色，并确认使用了正确的默认策略版本。进入 ECS 实例列表，选中实例，在实例设置中选择「授予/收回 RAM 角色」，绑定该角色。允许实例访问元数据服务并使用 IMDSv2。应用自动获取并刷新临时凭证，环境文件无需长期 AccessKey。参见[实例 RAM 角色授权](https://help.aliyun.com/zh/ecs/user-guide/attach-an-instance-ram-role-to-an-ecs-instance)。
4. 获取角色凭证成功只证明角色已绑定。若两个桶的 PutObject 和 DeleteObject 同时返回 403，优先确认授权对象、策略版本、桶名拼写、末尾的 `/*` 和 `checks/`，再查 Bucket Policy 的显式拒绝。不要用公开读写排障。

## 4. 把域名指到正确的入口

在实际托管权威 DNS 的服务商处配置解析。若使用阿里云，在云解析 DNS 的权威域名解析列表进入根域名。先核对 NS，避免在未生效的 DNS 平台修改记录。加速区域包含中国内地时，先确认域名已完成备案。参见[添加加速域名](https://help.aliyun.com/zh/cdn/add-a-domain-name)。

| 主机记录 | 类型 | 记录值 |
| --- | --- | --- |
| `@` | A | ECS 控制台的公网 IPv4 或绑定的弹性公网 IP |
| `www` | CNAME | `example.com`，也可以改用 A 记录指向同一公网 IP |
| CDN 验证页给出的主机记录 | TXT | 逐字复制本次验证值，验证通过后按控制台说明处理 |
| `img` | CNAME | 第 5 步分配的 CDN CNAME，完成回源和 HTTPS 配置后再切换 |

主站和 www 要同时写进 Nginx 的 server_name，并由证书覆盖。DNS 记录值中不写协议、端口或路径。检查 `img` 已有的 A、AAAA 或 CNAME 冲突。不要把图片域名解析到 ECS 或直接指向 OSS。根域名也无需为此切到 ESA。

## 5. 配置图片 CDN

1. 在 **CDN → 域名管理 → 添加域名** 填 `img.example.com`，业务选择图片小文件等静态加速，区域按实际访客和资源包范围选。按页面要求添加 TXT 并验证归属。
2. 在「新增源站信息」选 **OSS 域名**，从列表选择展示桶。示例为 `journal-display-example.oss-cn-hangzhou.aliyuncs.com`。用标准外网域名，主源站、默认权重即可。配置 HTTPS 回源时端口选 443，回源 Host 使用该桶域名。应用访问 OSS 的内网地址留给 ECS 使用。
3. 在该加速域名的「回源配置 → 阿里云 OSS 私有 Bucket 回源」完成首次授权，再开启开关并选择同账号回源。这是 CDN 读取源站的独立授权。仅给 ECS 授权无法完成这一步。参见[私有回源说明](https://help.aliyun.com/zh/cdn/user-guide/grant-alibaba-cloud-cdn-access-permissions-on-private-oss-buckets)。
4. 在 HTTPS 配置中部署覆盖 `img.example.com` 的证书和完整证书链。主站或其他子域名的单域名证书只对其覆盖的域名有效。图片域名可用 DNS-01 验证。使用 Certbot 时，手动 TXT 验证需要自动验证钩子才能无人值守续签，还要用部署钩子将新证书同步到 CDN。只更新 ECS 上的证书文件不会更新边缘证书。
5. 将 CDN 分配的 CNAME 填到第 4 步的 `img` 记录。用 `dig +short CNAME img.example.com` 对照目标。DNS 正确后还需验证一张真实已发布照片。

## 6. 配置应用与自检

先按部署手册准备持久化目录。仅修改运行服务读取的环境文件，保留数据库、媒体目录和已有站点配置。示例加入以下变量，每个键只保留一次。

```dotenv
JOURNAL_MEDIA_PROVIDER=oss
JOURNAL_OSS_REGION=oss-cn-hangzhou
JOURNAL_OSS_PUBLIC_BUCKET=journal-display-example
JOURNAL_OSS_PRIVATE_BUCKET=journal-originals-example
JOURNAL_OSS_ROLE_NAME=JournalEcsRole
JOURNAL_OSS_INTERNAL=true
JOURNAL_CDN_BASE_URL=https://img.example.com
```

`PUBLIC_BUCKET` 表示展示用途，ACL 仍然为私有。角色名填角色名称，CDN 地址仅填 HTTPS 域名。以下命令在已安装开发依赖的 ECS 源码仓库执行，显式读取生产配置，避免误用源码目录的同名文件。

```bash
node --env-file=/opt/photo-blog/.env --import tsx scripts/check-oss.ts
```

两个桶都应通过上传、回读、匿名访问返回 403 和删除测试。测试使用临时 `checks/<随机编号>.txt`，不会覆盖照片。若源码目录的 `.env` 就是待测配置，也可运行 `npm run media:check`。自检成功后新站可通过 `systemctl restart photo-blog` 加载配置。已有本地数据需要迁移时先看文末。

## 7. 用一张照片验收

- 上传草稿，后台应能预览。确认原图桶出现原件和展示图，展示桶没有该草稿的发布路径。
- 发布后打开摄影集，从开发者工具「网络 → 图片」复制真实 WebP 地址。查看路径应为 `/gallery/照片编号/发布编号/尺寸.webp`。对同一 URL 测两次，遇到防盗链时带上允许的来源。

```bash
url='https://img.example.com/gallery/替换为真实路径/640.webp'
curl -sS -D - -o /dev/null -e https://example.com/ "$url" | grep -Ei '^(HTTP/|cache-control:|age:|x-cache:|via:|content-type:)'
```

- 确认返回 200 和图片类型。用同一对象路径直接匿名访问展示桶外网域名，应返回 403。CDN 响应的 `X-Cache`、`Age` 等可辅助判断边缘命中，具体以返回头和控制台命中率为准。
- 撤回后确认网页移除照片、展示桶对象完成清理。动态图片应再验证一次公开改为私密后匿名访问返回 404。私有原图不应出现公开下载链接。

## 8. 缓存、防盗链和费用

| 配置 | 建议做法 |
| --- | --- |
| CDN 节点缓存 | 在「缓存配置 → 缓存过期时间」为 `/gallery/` 配目录规则，例如 30 天。若希望控制台规则生效，关闭优先遵循源站缓存策略并检查更高权重规则。[缓存规则优先级](https://help.aliyun.com/zh/cdn/user-guide/configure-the-cdn-cache-expiration-time) |
| 浏览器缓存 | 源码给展示图写入 `public, max-age=60, must-revalidate`。如允许旧图在用户设备保留更久，可为成功的公开图片响应增加 `Cache-Control: public, max-age=2592000`，设为不允许重复以覆盖同名头。不要给后台、私密动态或错误响应设置公共长缓存。[节点 HTTP 响应头](https://help.aliyun.com/zh/cdn/user-guide/create-a-custom-http-response-header) |
| 浏览器验证 | 首次打开新发布的照片，查响应头确认单个 max-age 值为 2592000 秒。关闭开发者工具的「停用缓存」后正常离开再进入，观察网络面板是否显示内存或磁盘缓存。强制刷新可能绕过缓存。浏览器有权提前淘汰文件。 |
| 下架与预热 | 撤回紧急内容后，必要时按旧 URL 刷新 CDN。无法远程收回已经下载的浏览器副本。预热只提交即将热门的真实展示图 URL，按需使用，会产生回源开销。 |
| 防盗链 | 在「访问控制 → Referer 白名单」按行填 `example.com` 与 `www.example.com`。按需允许空 Referer，关闭时验证隐私浏览器、直接打开和分享。Referer 可伪造，仍需监控流量、带宽和 HTTPS 请求数。封顶可能下线域名，告警与封顶分别配置。 |
| 费用 | 对照账单计费项、地域、资源包生效时间和余额。CDN 下行、静态 HTTPS 请求、OSS 向 CDN 回源、OSS 请求以及 LRS/ZRS 存储可能分别计费。CDN 下行包只覆盖适用范围内的下行量，回源可按量结算。小站先看实际用量再决定是否购包。[CDN 加速 OSS 计费](https://help.aliyun.com/zh/cdn/product-overview/billing-of-oss-content-acceleration)与[OSS 资源包范围](https://help.aliyun.com/zh/oss/resource-plan-overview) |

后台草稿预览和公开动态配图仍走主站。带版本标识的图片允许浏览器私有保存，每次复用前向主站校验权限和 ETag。正常刷新时可看到 `304`，没有重新传输图片正文。私密动态配图、后台页面和管理接口仍使用 `no-store`。

只上传草稿时，先区分账单时间和访问时间。草稿会产生对象请求和存储，测试文件、其他已发布图片、预热和缓存过期都可能产生回源。对照 CDN 日志中的具体 URL 与时间判断原因。

## 已有数据的迁移与回退

空站跳过本节。迁移前确认环境文件中的两个本地目录使用正确的绝对路径，并备份数据库和媒体，停服后在源码目录操作。用能读写实际数据目录的账号运行，避免并行执行。以下先预览，仅在确认路径、缺失项和失败项后才执行写入命令。

```bash
node --env-file=/opt/photo-blog/.env --import tsx scripts/migrate-media.ts --dry-run
node --env-file=/opt/photo-blog/.env --import tsx scripts/migrate-media.ts --apply
```

正式迁移会先做一致性备份，逐张上传、回读、更新记录，保留本地文件与照片编号。已完成的记录可跳过。失败后修复再续传，检查目录所有权和服务用户写权限后启动。

如需改回本地存储，保持 OSS 配置和停服状态，以下命令与程序版本回退相互独立。

```bash
node --env-file=/opt/photo-blog/.env --import tsx scripts/rollback-media.ts --dry-run
node --env-file=/opt/photo-blog/.env --import tsx scripts/rollback-media.ts --apply
```

确认回退完成后才将 `JOURNAL_MEDIA_PROVIDER` 改为 `local` 并启动。若出现文件冲突或清理失败，先备份冲突文件，核对私有原件后再重试。直接覆盖旧数据库可能丢失期间新增的内容和待清理记录。日常备份仍需覆盖 SQLite、两个桶和本地失败重试目录。

# 日新

一份给自己的每日内参：每天一期，两个板块（AI、生活），每篇都是解读过的，读完能上手。手机和电脑都能打开，学习记录同步到你自己的 GitHub 私有仓库。

## 怎么用

**本地预览**

```bash
node tools/serve.mjs
```

然后打开 <http://localhost:4173>。不需要安装任何依赖。

**每天更新内容**

照 `docs/daily-update.md` 做。最省事的方式是把那份文档里的「每日任务提示词」直接发给 AI，它会查信源、写内容、跑校验，等你确认后再发布。

**定时更新（已启用）**

- 每晚 23:00：自动写 4 篇日期为第二天的文章，按 `docs/daily-update.md` 的标准自查自改到校验通过，然后 `node tools/publish.mjs "nightly: …"` 发布（走 Git Data API，不依赖 github.com 网页/git）；GitHub Pages 自动上线。信源国内外都看（清单在 `docs/sources.json`：IEEE Spectrum、Our World in Data、EIA、arXiv、Nature、Simon Willison、Lilian Weng、Chip Huyen、DeepMind、Anthropic、OpenAI、MIT Tech Review 等），选题优先贴读者的专业（电气/新能源）和校园生活。
- 网站只露出「日期已经到了」的内容，所以明天那一期今晚看不到、明天自动出现，不需要早上再发一次。

在 ZCode 自动化页可以查看、暂停、删除这个任务。某晚失败时网站保持前一天内容，不会坏。

**发布（手动）**

网站托管在 GitHub Pages。源码仓库是**公开**的 `<你的用户名>/rixin`；`tools/`、`docs/`、`schema/` 被 `.gitignore` 排除，只留在本地，不上传。

第一次配置（只做一次）：

```bash
winget install GitHub.cli     # 或别的办法装 gh
gh auth login                 # 按提示在浏览器里授权
gh repo create rixin --public --source=. --push
gh repo create rixin-sync --private
gh api -X POST repos/<你的用户名>/rixin/pages -f source[branch]=main -f source[path]=/
```

之后每次更新内容：

```bash
node tools/build.mjs --links
node tools/publish.mjs "content: 更新"
```

`tools/publish.mjs` 走 GitHub 的 Git Data API（`api.github.com`，国内直连通），只上传有变化的文件，不依赖 `github.com` 网页/git 通道（那条在国内不稳）。如果你开着代理、想用标准 git，也可以 `git add -A && git commit && git push`，效果一样。

Pages 几十秒内生效。网址是 `https://<你的用户名>.github.io/rixin/`。`index.html` 里声明了不让搜索引擎收录（noindex），但拿到网址的人仍能直接打开——公开仓库的代价，内容里不要放个人信息。

**发布后怎么验证**：打开网址，看首页和任意一篇文章能不能正常显示，按 F12 打开控制台确认没有红色报错；再在手机上打开一次。

**开同步（每台设备一次）**

学习记录存在私有仓库 `<你的用户名>/rixin-sync` 里的 `progress.json`，不需要任何服务器。

1. 在 GitHub 生成一个 fine-grained 令牌：Settings → Developer settings → Fine-grained tokens → Generate new token；Repository access 只选 `rixin-sync`；Repository permissions 里把 **Contents 设为 Read and write**；有效期按需（最长一年）。
2. 在网站「我的 → 同步」里填你的 GitHub 用户名和这个令牌，点「保存并同步」。
3. 手机和电脑填同一个令牌，记录就互通。令牌只存在各自设备的浏览器里，不写进代码。

令牌过期后同步会报「令牌不对或已过期」，重新生成一个填进去即可。

## 目录

```
index.html              入口页
config.js               同步配置（私有仓库名、文件名；没有令牌）
manifest.webmanifest    添加到主屏幕用的信息
.nojekyll               告诉 Pages 不要走 Jekyll
.gitignore              排除 tools/docs/schema，不上传到公开仓库
assets/
  css/                  样式。tokens.css 是全部设计变量，改风格从这里改
  js/
    app.js              启动入口和路由表
    core/               与界面无关的基础：内容仓库、路由、学习记录、搜索、GitHub 同步
    ui/                 可复用的部件：报头、日期尺、索引搜索、内容块、同步面板
    pages/              五个页面：今日、文章、栏目、往期、我的
  fonts/                自托管字体（思源宋体切片、IBM Plex Mono）
  img/                  图标
data/
  entries/<id>.json     内容，一篇一个文件。只需要动这里
  tracks.json           两个板块、七个栏目
  site.json             站点名、格言、时区
  manifest.json         校验脚本生成的索引，不要手改
  search-index.json     同上
schema/entry.schema.json 内容格式说明（不上传）
tools/build.mjs         校验内容并生成索引：node tools/build.mjs [--links] [--json]（不上传）
tools/serve.mjs         本地预览服务器（不上传）
docs/daily-update.md    每日更新流程（不上传）
docs/sources.json       信源清单（不上传）
```

## 几条约定

- **不打包、不上框架。** 页面是原生 HTML、CSS 和 ES 模块，浏览器直接加载。没有构建步骤，改完刷新就能看。
- **内容就是 JSON。** 页面只通过 `assets/js/core/repo.js` 取内容；它同时负责「只露出日期已到的内容」。
- **发布前必须过校验。** `node tools/build.mjs --links` 不通过就不会生成索引。校验查的是格式和链接，事实要自己对着来源核对。
- **隐私。** 内容里不写姓名、学校、账号。公开仓库只放网站本身；内部文档和工具不上传。学习记录在私有仓库，令牌只存本机。
- **可以公开的东西只有仓库地址。** `config.js` 里只有私有仓库的名字（公开信息），没有任何密钥；真正的令牌由每台设备自己填、自己存。

## 学习记录与同步

已读、收藏、行动项勾选、笔记，每一条都带时间戳。没填令牌时存在浏览器本地；填了之后，拉取、合并、上传按条合并，后改的覆盖先改的，取消的操作会留下记录，避免在另一台设备上又冒出来。两台设备同时改导致冲突时，会自动重新拉取合并再传。模板里填过的内容只存在本机，不同步。

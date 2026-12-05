# venera-configs-wujiajun

给 [Venera](https://github.com/venera-app/venera) 用的漫画源。前 5 个指向**自建 Cloudflare Worker 反代**，
后 3 个是**直连站**（不需要 Worker，图片走公共 CDN，墙内可达）。

> 2026-11-01 复测：**3hentai / imhentai 各有一个可直连的替代域名**，不需要 Worker（见文末「直连替代域」）；
> hentai2read / simply-hentai 仍不可用。

## 用法

Venera → 设置 → 漫画源 → 添加源仓库，填：

```
https://cdn.jsdelivr.net/gh/wnzmb/venera-configs-wujiajun@v1.7.14/index.json
```

> jsDelivr 对 `@main` 有缓存（最长 12 小时），所以用**版本 tag**。更新时会打新 tag。
> `raw.githubusercontent.com` 在国内被 DNS 污染，不要用。
> 如果 jsDelivr 也不通：`https://gh-proxy.com/https://raw.githubusercontent.com/wnzmb/venera-configs-wujiajun/main/index.json`

## 源列表

| 源 | 版本 | 类型 | 说明 |
|---|---|---|---|
| nhentai | 1.1.6 | 反代 | `/api/v2/*`；图片 `/i/…`、缩略图 `/t/…`；**支持账号+密码登录**（gate cookie 过期自动重登）；**数字/nh 前缀/id 直达 + 链接直达（含反代域）**；阅读复用详情页 pages，429 时改走 HTML |
| E-Hentai | 1.2.5 | 反代 | API `/api-host/api.php`；图片 `/hath/…`、静态 `/ehgt/…`；**支持密码门登录**（gate cookie 过期自动重登）；链接直达支持原站/ex 站/反代域（id 带 token，无法纯数字直达） |
| Hitomi | 1.1.8 | 反代 | CDN 走 `/cdn-proxy/<host>/…`；**支持密码门登录**（gate cookie 过期自动重登）；页图统一取 **webp**（avif 大图在部分设备解码失败）；**支持 id 直达**（纯数字 id，或粘贴 `hitomi.la` / 反代域名的详情页链接） |
| Hentaifox | 1.0.7 | 反代 | **搜索走 `/search/?q=`**；**id 为纯数字（复制 ID 得 178980）+ 数字直达 + 链接直达（含反代域）**；详情页含全部页图，页号可推导；**支持密码门登录**（gate cookie 30 天到期后自动用存好的密码重登，源设置里也有「Worker 访问密码」输入框）；图片域名 `hentaifoxcd.com` 也走代理 |
| HentaiRead | 1.2.3 | 反代 | 搜索走站点 `quick_search` AJAX（**GET**）；详情页含全部页图；**支持密码门登录**（gate cookie 过期自动重登，源设置里也有「Worker 访问密码」输入框）；链接直达（id 是英文 slug，无纯数字直达） |
| 漫蛙 | 1.2.2 | 直连 | 首页分区 + 分类筛选；**域名列表自动刷新**（发布页 `fuwbp.cc/mw666` → 内容校验，可手动点刷新/启动刷新）；图床从页面 `current_img_prefix` 自动取，不再手填；正文图 **AES-128-CBC 解密**后播放；**id 为纯数字 + 数字直达 + 链接直达** |
| 3Hentai | 1.0.4 | 直连 | `3hentai.to`；详情页含全部页缩略图，去掉文件名里的 `t` 即全尺寸；**修复章节 key/value 写反**；**id 为纯数字 + 数字直达 + 链接直达** |
| IMHentai | 1.0.3 | 直连 | `imhentai.to`；同上，图片在 `supercdn.site/galleries/<mid>/`；**修复章节 key/value 写反**；**id 为纯数字 + 数字直达 + 链接直达** |

## 登录（前 5 个反代源，一次性）

源详情 → **登录** → 弹出「账号 / 密码」两栏：

- **密码栏**填下表的访问密码，**账号栏留空或随便填**（源取 `pwd || account`）
- 登录成功后 App 的 cookie 罐会存下 `<xx>_gate`，页面和图片请求都自动带上，有效期 30 天
- 密码存在源本地数据里（`gatePwd`），过期后 App 会自动重登；换密码就「登出」再登录
- 登录页底部还有一个 **Login with webview**，是兜底方案（在 Worker 密码页里提交）

| 源 | 密码 |
|---|---|
| nhentai | `nhentai363924@+0` |
| E-Hentai | `ehentai363924@+0` |
| Hitomi | `hitomi363924@+0` |
| Hentaifox | `hentaifox363924@+0` |
| HentaiRead | `hentairead363924@+0` |

## 实现要点 / 踩过的坑

1. **UA**：`cf_clearance` 绑定 UA，抓取必须用 WebView 的真实 UA，否则 CF 403。
2. **密码门**：`/__auth` 只收 urlencoded 表单。源里用 `account.login()` 发 `p=<密码>&next=%2F`，
   成功返回 303 + `Set-Cookie: <xx>_gate=…`；cookie 名各站不同（`nh_gate` / `eh_gate` / `hm_gate` /
   `hf_gate` / `hr_gate`），统一按后缀 `_gate` 匹配。
   > 早期版本只实现了 `loginWithWebview`，网页登录成功后 App 会把 `data["account"]` 写成字符串 `'ok'`，
   > 此时 `isLogged == true`，源详情页**既没有「登录」也没有「重新登录」**（`Re-login` 只对 List 型账号显示），
   > cookie 一过期就彻底卡死。所以五个源现在都实现了 `account.login`，账号数据是 `[账号, 密码]`，
   > 过期能一键重登。
3. **图片也要 Cookie**：Worker 的 `/vd/`、`/cdn-proxy/` 也走密码门，图片请求不带 Cookie 就是 401。
4. **POST body 不会被 Worker 丢**（2026-11-01 已修）：实测 Worker 会把 body 原样转发；之前的 400 是
   hentairead 的 Worker 漏转发 `Content-Type`（WordPress 靠它填 `$_POST`）＋密码门 `formData()` 不认没有
   `Content-Type` 的 body。cf-proxy 已修（`9752a07`）。Venera 自己的 `Network.post` 传不了二进制 body 是
   另一回事，纯 urlencoded 表单现在可以走 POST。
5. **漫蛙的坑**：封面真实地址在 `data-original`（列表）/ `data-r-src`（阅读页），`src` 全是内置占位图；
   相对路径要按**图床域名**解析，站点域 `/static/...` 是 404。
6. **3hentai / imhentai 的通用套路**：详情页把**全部页**的缩略图都渲染在 HTML 里（3hentai 最多试到 251 页也没截断），
   文件名形如 `<page>t.webp`，把 `t` 去掉就是全尺寸图；图片域名要**从缩略图 URL 里取**，不能写死
   （3hentai 有 `3-hentai.xyz` 和 `cdn.3-hentai.xyz` 两种，imhentai 是 `supercdn.site`）。
   两站图片都不校验 Referer。imhentai 的搜索**每页都要带 `q`**，否则第 2 页起会退化成首页列表。
7. **`key` 不能以数字开头**：Venera 解析完源后会执行 `ComicSource.sources.$key = this['temp']`，
   key 写成 `3hentai` 就变成 `ComicSource.sources.3hentai`，QuickJS 直接报
   `SyntaxError: invalid number literal at <eval>:1:1`（添加源时就会失败）。所以 3Hentai 源的 key 是 **`threehentai`**。
8. **`chapters` 的 key 必须是 `loadEp` 能用的路径**：Venera 传回 `loadEp(comicId, epId)` 的是 map 的 **key**，
   不是 value。写成 `{ "全一话": "/d/123/" }` 会让阅读器去请求 `https://3hentai.to全一话`（URL 里直接是中文，
   报 `RhttpConnectionException`）。正确写法是 `{ "/d/123/": "全一话" }`，显示名放 value。
   3hentai / imhentai / hentaifox 三个源此前都写反了，v1.7.5 一起修。
9. **nhentai 的 429 不是你的问题**：API 头上带 `x-ratelimit-limit: 20`，按**上游看到的出口 IP** 每分钟 20 次；
   Cloudflare Worker 的出口 IP 是整段共享的，所以经常一上手就 `remaining: 0`，`retry-after: 60`。
   表现为：详情能开（HTML 兜底），一点「阅读」就 `Invalid Status Code: 429`，过一会儿重试又正常。
   对策：① 阅读时**复用详情页已拿到的 `pages`**（内存缓存 10 分钟），正常情况下点进阅读不再打接口；
   ② 429 时退到 `/g/<id>/` 页面，从内嵌 SvelteKit 数据里抠 `pages`；③ Worker 侧对 429 连试 3 次换出口。
   **图片（`/i/`、`/t/`）不受这个限制**，实测 30 并发全 200。
10. **hitomi 的 `Could not decompress image` 是 avif 的锅（v1.7.8 起改 webp）**：hitomi 同一张图同时提供
    avif（`aN.gold-usergeneratedcontent.net/<gg.b><gg.s>/<hash>.avif`）和 webp（`wN.…/<同路径>.webp`），
    但**大尺寸页的 avif 会被编码成 AV1 level 12**（`av1C` 第二字节 `0c`），部分设备的解码器直接拒绝，
    表现为整页 `Exception: Could not decompress image`；同一本书里 1044x1500 这种小页是 level 8，就能正常显示——
    所以会出现「有的能看有的不能」。整本 2079x2953 的书则整本报错。源里统一改取 webp 可完全避开；
    `onImageLoad` 的 `onLoadFailed` 保留 avif 兜底（极端情况下某本只有 avif）。
    实测 4215964（全 2079x2953，全 level 12）改前整本失败、改后 webp 8/8 页 200；3565274 同理。
11. **改 webp 后仍有个别页报错，先怀疑端上缓存而不是源（v1.7.9 记录）**：4378214（Ayakashi Enishi 2，183 页
    2029x2880）在 1.1.6 下有 126/129/151/169 附近几页报 `Could not decompress image`。服务端把这几页逐页复测：
    `wN.gold-usergeneratedcontent.net/…webp` 全部 200、content-length 与实际字节吻合、连拉 3 次 md5 完全一致、
    ImageMagick 识别为 `WEBP 2029x2880` 正常，且与相邻能看的页尺寸/参数无差别 —— **源和 Worker 侧没有坏数据**。
    Venera 的取图逻辑是「下载完 → 写磁盘缓存 → 再解码」，解码失败删的 key 和写缓存用的 key 不一致，
    所以一旦某次下载不完整（弱网被截断），坏字节会一直留在缓存里，重试反复读同一份 → 表现为个别页永久报错、
    点重试还一直转圈。对策：在 App 设置里清一次图片缓存（或删掉该书缓存重开）再试。
12. **hentaifox 满 30 天后突然全站 401（v1.7.10 修复）**：Worker 的 gate cookie 是 `<过期时间戳>.<HMAC>`，
    `GATE_TTL` 恰好 30 天。源以前只判断「有没有 cookie」，不看它是否过期，所以 Cookie 到期后仍一直带着死 cookie 请求，
    Worker 对接口返回 `401 Unauthorized`（12 字节纯文本），看起来就像站点坏了。实测同一时刻：带旧 cookie → 401，
    `POST /__auth` 拿到新 cookie → 搜索页 200（52 条结果）。现在源会解析 cookie 里的过期时间，
    发现过期就用存着的密码重登；页面请求再兜一层「401 → 重登 → 重试一次」，密码失效才提示去源设置重新登录。
13. **五个反代源统一补上 gate 过期处理（v1.7.11）**：nhentai / ehentai / hitomi / hentairead 与 hentaifox 是同一套门禁模板，
    都存在「cookie 过期后不带密码重登、一路 401」的毛病。现在五个源都会解析 cookie 里的过期时间戳，
    过期即视为未登录并自动重登；hentaifox、hentairead 之前连「Worker 访问密码」设置项都没有，这次一并补上
    （nhentai / ehentai / hitomi 早就有）。设置的密码和「登录」时填的密码是同一份（`gatePwd`），任填一处都生效。
14. **hentaifox 搜索一直返回首页（v1.7.12 修复）**：源里原来拼的是 `/?s=<kw>&page=N`，那是 WordPress 的搜索形式，
    hentaifox 不认，直接吐首页（三个关键词返回的 HTML 全是同一份 46568 字节、52 个画廊，明显没搜索）。
    正确的搜索入口是 `/search/?q=<kw>&page=N`：实测 `naruto` 返回 40 条、分页 `1..N` 正常，`page=2` 结果与第一页不同；
    正确的搜索入口是 `/search/?q=<kw>&page=N`：实测 `naruto` 返回 40 条、分页 `1..N` 正常，`page=2` 结果与第一页不同；
    `搜 不存在的词` 返回 0 条。搜索页 DOM 与首页一致（`.thumb` + `h2.g_title a`），解析函数不用改。
15. **直达能力盘点与补齐（v1.7.13）**：只有 nhentai / hitomi 原本有 `idMatch`，ehentai 只有 `link`。
    这次给 hentaifox（`/gallery/<id>/`）、imhentai（`/g/<id>/`）、3hentai（`/d/<id>/`）、manwa（`/book/<id>`）
    都加了「数字 → 路径」的 `idMatch`（`loadInfo` 里判 `^\d+$` 自动补前缀）+ `link`；
    hentairead 加了 `link`（它是 `/hentai/<slug>/`，没有数字 id，做不了纯数字直达）；
    nhentai / ehentai 的 `link.domains` 补上自建反代域，粘贴自己的反代链接现在也能识别
    （ehentai 的 `linkToId` 正则同时改成不限 host，因为它要带 token，只能靠链接）。
16. **四个源的 `comic.id` 从「路径」改成「纯数字」（v1.7.14）**：Venera 的「Copy ID」是原样复制 `comic.id`
    （`lib/pages/comic_details_page/actions.dart`），而 hentaifox / imhentai / 3hentai / 漫蛙 原本把
    `/gallery/178980/` 这类路径当 id，导致复制出来不是数字，粘回搜索框也匹配不上 `idMatch`。
    现在 `parseCards` 从 href 抽出数字当 id（复制 ID 得 `178980`），`loadInfo` 把数字补回路径，
    同时**兼容旧的路径 id 和完整 URL**——已收藏、已下载、历史记录里的老 id 仍然能打开，不会丢数据。
    章节 key（`/g/<id>/`、`/d/<id>/`）保持路径形态，`loadEp` 不用改。

## 不可用的站

| 站点 | 原因 |
|---|---|
| hentai2read | 直连 TLS 正常但返回 403 `Cf-Mitigated: challenge`；Worker 出口是机房 IP 过不了。替代域 `hentai2read.to` 是停放的广告跳转（`click-v4.plarclck.com`）。唯一可能：手机 WebView 过一次挑战拿 `cf_clearance`，再用同 IP + 同 UA 的 HTTP 请求复用 |
| simply-hentai | 主域 301 → `www.simply-hentai.com`（源站 IP `198.27.x` 直连超时），Worker 端是 CF 挑战；未找到可用替代域 |

## 直连替代域（2026-11-01 实测，不需要 Worker）

验证方式：`curl --noproxy '*'` + DoH 取真实 IP + `--resolve`。同一时刻的对照：`https://www.google.com/` 直连 **000 超时**、
走 `http://127.0.0.1:20808` 代理 **302 成功**，且本机无 TUN 适配器 —— 确认测试流量没有经过代理。

| 站点 | 替代域名 | 实测 | 图片 |
|---|---|---|---|
| 3hentai | `https://3hentai.to` | 首页 200（28KB）；`/d/599242/` **200（87KB）**；`/search?q=test` 200（58KB） | `3-hentai.xyz`：TLS 正常，`/3553190/cover.webp` **200（39KB）**，不带 Referer 也行 |
| imhentai | `https://imhentai.to` | 首页 200（37KB）；`/g/694344/` **200（53KB）**；`/search?q=test` 200（75KB） | `supercdn.site`：`/galleries/4288638/1t.webp` **200（18KB）** |

说明：

- 两个替代域都**直连可达**，图片域也直连；不需要 Worker、不需要密码门。
- `3hentai.to` 的 ID 空间和 `3hentai.net` 不同，但路径形状一样（`/d/<id>/`）；`imhentai.to` 详情页是 `/g/<id>/`。
- `3hentai.net` 本身的间歇性 502 已确认不是 Worker 代码问题：连打 10 次 **5 次 200 / 5 次 502**（CF geo-DNS 对 CF 出口返回 `127.x`，1016 Origin DNS error）。

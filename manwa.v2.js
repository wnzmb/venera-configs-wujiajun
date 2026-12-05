/** @type {import('./_venera_.js')} */
class Manwa extends ComicSource {
  name = "漫蛙"

  key = "manwa"

  version = "1.2.2"

  minAppVersion = "1.4.0"

  url = "https://cdn.jsdelivr.net/gh/wnzmb/venera-configs-wujiajun@v1.7.14/manwa.v2.js"

  // 内置兜底线路：发布页拿不到候选时用它
  static FALLBACK_DOMAINS = ["manwarp.cc", "manwarv.cc", "manwart.cc", "manwaro.cc"]

  // 动态域名池，顺序就是界面里的 1/2/3/4
  static domains = ["manwarp.cc", "manwarv.cc", "manwart.cc", "manwaro.cc"]

  // 官方发布页 / 走失页，用来发现新域名
  static PUBLISH_URL = "https://fuwbp.cc/mw666"
  static MISSING_URL = "https://mwmissing1.cc/"

  static UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

  // 正文图是 AES-128-CBC 加密的 webp，key 与 iv 相同
  static AES_KEY = "my2ecret782ecret"

  // 页面里的图床根（window.current_img_prefix），用来补全相对路径
  imgBase = ""

  settings = {
    refreshDomains: {
      title: "刷新域名列表",
      type: "callback",
      buttonText: "刷新",
      callback: () => this.refreshDomains(true),
    },
    refreshDomainsOnStart: {
      title: "启动时自动刷新域名",
      type: "switch",
      default: true,
    },
    domain: {
      title: "线路（1 优先，连不上换下一个）",
      type: "select",
      options: [{ value: "1" }, { value: "2" }, { value: "3" }, { value: "4" }],
      default: "1",
    },
  }

  async init() {
    const cached = this.loadData("domains")
    if (cached && cached.length) Manwa.domains = cached
    if (this.loadSetting("refreshDomainsOnStart")) {
      try {
        await this.refreshDomains(false)
      } catch (e) {}
    }
  }

  get baseUrl() {
    const index = parseInt(this.loadSetting("domain") || "1") - 1
    const host =
      Manwa.domains[index] || Manwa.domains[0] || Manwa.FALLBACK_DOMAINS[0]
    return "https://" + host
  }

  // ---------------- 域名自动刷新 ----------------

  /** 发布页把候选域名 base64 塞在 atob('...') 里，解出来是 URL 数组 */
  static b64decode(input) {
    const chars =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
    const text = String(input).replace(/=+$/, "")
    let out = ""
    let acc = 0
    let bits = 0
    for (let i = 0; i < text.length; i++) {
      const v = chars.indexOf(text[i])
      if (v < 0) continue
      acc = (acc << 6) | v
      bits += 6
      if (bits >= 8) {
        bits -= 8
        out += String.fromCharCode((acc >> bits) & 0xff)
      }
    }
    return out
  }

  static hostOf(url) {
    const m = /^https?:\/\/([^/]+)/i.exec(String(url))
    if (!m) return ""
    return m[1].toLowerCase().replace(/^www\./, "")
  }

  /**
   * 发布页 → 候选 → 逐个做内容校验 → 只留真站点。
   * 不校验会被“域名停放”骗到：老域名 302 到 google 也返回 200。
   */
  async refreshDomains(showDialog) {
    const headers = { "User-Agent": Manwa.UA }
    const found = []
    const notes = []

    try {
      const res = await Network.get(Manwa.PUBLISH_URL, headers)
      if (res.status === 200) {
        const reg = /atob\('([A-Za-z0-9+/=]+)'\)/g
        let m
        while ((m = reg.exec(res.body)) !== null) {
          let list = null
          try {
            list = JSON.parse(Manwa.b64decode(m[1]))
          } catch (e) {
            continue
          }
          if (Array.isArray(list)) {
            for (const item of list) {
              const host = Manwa.hostOf(item)
              if (host) found.push(host)
            }
          }
        }
        notes.push("发布页候选 " + found.length + " 个")
      }
    } catch (e) {
      notes.push("发布页读取失败")
    }

    if (!found.length) {
      try {
        const res = await Network.get(Manwa.MISSING_URL, headers)
        if (res.status === 200) {
          const reg = /https?:\/\/([^/"'\s]+)/g
          let m
          while ((m = reg.exec(res.body)) !== null) {
            const host = m[1].toLowerCase()
            if (
              host.indexOf("manwa") >= 0 ||
              host.endsWith(".me") ||
              host.endsWith(".cc")
            ) {
              found.push(host)
            }
          }
          notes.push("走失页候选 " + found.length + " 个")
        }
      } catch (e) {
        notes.push("走失页读取失败")
      }
    }

    const candidates = []
    for (const host of found) {
      if (!host) continue
      if (host.indexOf("fuwbp") >= 0 || host.indexOf("mwmissing") >= 0) continue
      if (host.indexOf("cloudfront") >= 0 || host.indexOf("gmail") >= 0) continue
      if (candidates.indexOf(host) < 0) candidates.push(host)
    }

    const valid = []
    for (const host of candidates.slice(0, 8)) {
      if (await this.pingHost(host)) valid.push(host)
    }

    let title = "域名列表已更新"
    if (!valid.length) {
      title = "没找到可用域名"
      notes.push("全部候选不可用，保留内置线路")
      if (showDialog) {
        UI.showDialog(title, notes.join("\n"), [
          { text: "知道了", callback: () => {} },
        ])
      }
      return Manwa.domains
    }

    Manwa.domains = valid.slice(0, 4)
    this.saveData("domains", Manwa.domains)

    const lines = Manwa.domains.map((host, i) => i + 1 + ". " + host)
    if (showDialog) {
      UI.showDialog(title, lines.join("\n") + "\n\n" + notes.join("\n"), [
        { text: "知道了", callback: () => {} },
      ])
    }
    return Manwa.domains
  }

  /** 真站点校验：最终主机没跑偏、页面里有漫蛙标记，排除 google 停放页 */
  async pingHost(host) {
    try {
      const res = await Network.get("https://" + host + "/", {
        "User-Agent": Manwa.UA,
      })
      if (res.status !== 200) return false
      const body = res.body || ""
      if (body.length < 5000) return false
      if (body.indexOf("<title>Google</title>") >= 0) return false
      return body.indexOf("漫蛙") >= 0 || body.indexOf("/book/") >= 0
    } catch (e) {
      return false
    }
  }

  // ---------------- 图片解密 ----------------

  /**
   * 正文图是 AES-128-CBC(webp)，key/iv 都是 my2ecret782ecret，带 PKCS7 填充。
   * 已经是 RIFF 的直接放过（站点以后不加密也不会坏）。
   */
  decryptImage(buffer) {
    try {
      const view = new Uint8Array(buffer)
      if (view.length < 16) return buffer
      if (
        view[0] === 0x52 &&
        view[1] === 0x49 &&
        view[2] === 0x46 &&
        view[3] === 0x46
      ) {
        return buffer
      }
      const key = Convert.encodeUtf8(Manwa.AES_KEY)
      const out = Convert.decryptAesCbc(buffer, key, key)
      if (!out) return buffer
      const plain = new Uint8Array(out)
      if (plain.length < 12 || plain[0] !== 0x52) return buffer
      // RIFF 头里写了真实长度，用它把可能的填充字节裁掉
      const declared =
        plain[4] | (plain[5] << 8) | (plain[6] << 16) | (plain[7] << 24)
      const size = declared + 8
      if (size > 0 && size <= plain.length && plain.length - size <= 16) {
        return out.slice(0, size)
      }
      return out
    } catch (e) {
      return buffer
    }
  }

  /** 记住页面里的图床根，供相对路径补全 */
  rememberImgBase(html) {
    const m = /window\.current_img_prefix\s*=\s*'([^']+)'/.exec(html)
    if (m) {
      this.imgBase = m[1].replace(/\/+$/, "")
      return
    }
    const m2 = /https?:\/\/[^"'\s]*\/static\/upload[^"'\s]*/.exec(html)
    if (m2) {
      const origin = /^(https?:\/\/[^/]+)/.exec(m2[0])
      if (origin) this.imgBase = origin[1]
    }
  }

  // 分类标签 -> 站点 tag 参数（已实测有内容的标签）
  tagParams = [
    "",
    "热血",
    "玄幻",
    "恋爱",
    "冒险",
    "古风",
    "都市",
    "穿越",
    "奇幻",
    "搞笑",
    "少年",
    "战斗",
    "重生",
    "逆袭",
    "后宫",
    "系统",
    "耽美",
    "韩漫",
    "完整版",
    "大女主",
    "悬疑",
    "纯爱",
    "百合",
    "校园",
    "职场",
    "御姐",
    "人妻",
    "NTR",
    "治愈",
    "美食",
    "科幻",
  ]

  // 列表卡片：li > .manga-list-2-cover > a[href=/book/<id>] > img
  // 相对路径 / 协议相对 -> 绝对；占位图一律过滤
  absUrl(u) {
    if (!u) return ""
    u = u.trim()
    if (u.startsWith("//")) return "https:" + u
    if (u.startsWith("http")) return u
    // 相对路径是相对「图床」的：站点域 /static/... 是 404，图床域才有图
    const host = this.imgBase || this.baseUrl
    return host.replace(/\/+$/, "") + "/" + u.replace(/^\/+/, "")
  }

  // 依次尝试几个属性，取第一个不是占位图的
  pickImg(...candidates) {
    for (const c of candidates) {
      if (!c) continue
      const abs = this.absUrl(c)
      if (!abs) continue
      if (this.isPlaceholder(abs)) continue
      return abs
    }
    return ""
  }

  isPlaceholder(u) {
    if (!u) return true
    return (
      u.includes("/static/images/") ||
      u.includes("imagecover") ||
      u.includes("static/img/")
    )
  }

  async getDoc(url) {
    const res = await Network.get(url, {})
    if (res.status !== 200) throw `Invalid status code: ${res.status}`
    // 图床域名会随线路换，直接从页面里读，不再让用户手填
    this.rememberImgBase(res.body || "")
    return new HtmlDocument(res.body)
  }

  parseComics(root) {
    const result = []
    const seen = {}
    for (const a of root.querySelectorAll("a[href^='/book/']")) {
      const href = a.attributes["href"] || ""
      if (!/^\/book\/\d+$/.test(href)) continue
      if (seen[href]) continue
      const img = a.querySelector("img")
      if (!img) continue
      seen[href] = true
      const titleAttr = a.attributes["title"] || ""
      const imgAlt = img.attributes["alt"] || ""
      const bm = /\/book\/(\d+)/.exec(href)
      result.push(
        new Comic({
          // id 统一用纯数字（复制 ID 得到 326968，而不是 /book/326968）
          id: bm ? bm[1] : href,
          title: titleAttr.trim() || imgAlt.trim() || href,
          cover: this.pickImg(
            img.attributes["data-home-src"],
            img.attributes["data-r-src"],
            img.attributes["data-original"],
            img.attributes["data-src"],
            img.attributes["src"]
          ),
          tags: [],
        })
      )
    }
    return result
  }

  // 首页：div.manga-list-title.index 标题 + 紧随其后的 ul 列表
  explore = [
    {
      title: this.name,
      type: "multiPartPage",
      load: async (page) => {
        const doc = await this.getDoc(`${this.baseUrl}/`)
        const parts = []
        for (const head of doc.querySelectorAll("div.manga-list-title.index")) {
          let name = head.text.trim()
          name = name.replace(/\s*更多\s*$/, "").trim()
          if (!name) continue
          const list = head.nextElementSibling
          if (!list) continue
          const comics = this.parseComics(list)
          if (!comics.length) continue

          let target = "全部"
          const more = head.querySelector("a")
          if (more) {
            const href = more.attributes["href"] || ""
            const m = href.match(/[?&]tag=([^&]+)/)
            if (m) {
              const tag = decodeURIComponent(m[1]).split(",")[0].trim()
              if (this.tagParams.indexOf(tag) >= 0) target = tag
            }
          }
          parts.push({
            title: name,
            comics: comics,
            viewMore: { page: "category", attributes: { category: target } },
          })
        }
        if (!parts.length) throw "no sections found"
        return parts
      },
    },
  ]

  // 分类页：站点用 /booklist?tag=&gender=&area=&end=&sort=&page= 服务端渲染
  category = {
    title: this.name,
    parts: [
      {
        name: "类型",
        type: "fixed",
        itemType: "category",
        categories: [
          "全部",
          "热血",
          "玄幻",
          "恋爱",
          "冒险",
          "古风",
          "都市",
          "穿越",
          "奇幻",
          "搞笑",
          "少年",
          "战斗",
          "重生",
          "逆袭",
          "后宫",
          "系统",
          "耽美",
          "韩漫",
          "完整版",
          "大女主",
          "悬疑",
          "纯爱",
          "百合",
          "校园",
          "职场",
          "御姐",
          "人妻",
          "NTR",
          "治愈",
          "美食",
          "科幻",
        ],
        categoryParams: [
          "",
          "热血",
          "玄幻",
          "恋爱",
          "冒险",
          "古风",
          "都市",
          "穿越",
          "奇幻",
          "搞笑",
          "少年",
          "战斗",
          "重生",
          "逆袭",
          "后宫",
          "系统",
          "耽美",
          "韩漫",
          "完整版",
          "大女主",
          "悬疑",
          "纯爱",
          "百合",
          "校园",
          "职场",
          "御姐",
          "人妻",
          "NTR",
          "治愈",
          "美食",
          "科幻",
        ],
      },
    ],
    enableRankingPage: false,
  }

  // 选项取值表：下标 = 选项编号 - 1
  genderValues = ["-1", "2", "0", "1", "3", "4"]
  areaValues = ["", "3", "4", "2", "5", "6", "1"]
  endValues = ["", "2", "1"]
  sortValues = ["-1", "0", "1", "2"]

  pickValue(list, opt) {
    if (!opt) return list[0]
    const n = parseInt(opt)
    if (!n || n < 1 || n > list.length) return list[0]
    return list[n - 1]
  }

  categoryComics = {
    load: async (category, param, options, page) => {
      const g = this.pickValue(this.genderValues, options ? options[0] : "")
      const a = this.pickValue(this.areaValues, options ? options[1] : "")
      const e = this.pickValue(this.endValues, options ? options[2] : "")
      const s = this.pickValue(this.sortValues, options ? options[3] : "")
      const tag = param || ""
      const url =
        `${this.baseUrl}/booklist?tag=${encodeURIComponent(tag)}` +
        `&gender=${g}&area=${a}&end=${e}&sort=${s}&page=${page}`
      const doc = await this.getDoc(url)
      return { comics: this.parseComics(doc), maxPage: null }
    },
    optionList: [
      {
        options: ["1-全部", "2-一般向", "3-BL向", "4-禁漫", "5-TL向", "6-GL向"],
      },
      {
        options: [
          "1-全部",
          "2-日漫",
          "3-国漫",
          "4-韩漫",
          "5-台漫",
          "6-其他",
          "7-未分类",
        ],
      },
      {
        options: ["1-全部", "2-连载中", "3-完结"],
      },
      {
        options: ["1-最新", "2-最旧", "3-收藏", "4-新漫"],
      },
    ],
  }

  search = {
    load: async (keyword, options, page) => {
      const url = `${this.baseUrl}/search?keyword=${encodeURIComponent(
        keyword
      )}&page=${page}`
      const doc = await this.getDoc(url)
      return { comics: this.parseComics(doc), maxPage: null }
    },
    enableTagsSuggestions: false,
  }

  comic = {
    loadInfo: async (id) => {
      // id 现在是纯数字；也兼容旧记录里的 /book/<id> 路径和完整 URL
      const raw = String(id)
      const bid = (/\/book\/(\d+)/.exec(raw) || /^(\d+)$/.exec(raw) || [])[1] || ""
      if (bid) id = `/book/${bid}`
      const url = id.startsWith("http") ? id : this.baseUrl + id
      const doc = await this.getDoc(url)

      const h1 = doc.querySelector("h1.detail-main-info-title")
      const title = h1 ? h1.text.trim() : ""

      let cover = ""
      const coverImg = doc.querySelector(".detail-main-cover img")
      if (coverImg) {
        cover = this.pickImg(
          coverImg.attributes["data-original"],
          coverImg.attributes["data-r-src"],
          coverImg.attributes["data-home-src"],
          coverImg.attributes["src"]
        )
      }
      if (!cover) {
        for (const img of doc.querySelectorAll("img")) {
          const abs = this.pickImg(
            img.attributes["data-original"],
            img.attributes["data-r-src"],
            img.attributes["data-home-src"]
          )
          if (abs && abs.includes("/upload")) {
            cover = abs
            break
          }
        }
      }

      let author = ""
      let status = ""
      let region = ""
      let kind = ""
      for (const p of doc.querySelectorAll("p.detail-main-info-author")) {
        const fieldEl = p.querySelector("span.detail-main-info-author-field")
        const valEl = p.querySelector("span.detail-main-info-value")
        if (!fieldEl || !valEl) continue
        const field = fieldEl.text.replace(/[:：\s]/g, "")
        const val = valEl.text.replace(/\s+/g, " ").trim()
        if (field === "作者") author = val
        else if (field.indexOf("状态") >= 0) status = val
        else if (field.indexOf("地区") >= 0) region = val
        else if (field === "类别") kind = val
      }

      let desc = ""
      const descEl = doc.querySelector("p.detail-desc")
      if (descEl) desc = descEl.text.trim()

      let updateTime = ""
      const timeEl = doc.querySelector(".detail-list-title-3")
      if (timeEl) updateTime = timeEl.text.replace("更新", "").trim()

      // 标签：详情页是 /booklist/?tag=a,b,c 一条链接里逗号分隔
      const tagList = []
      for (const link of doc.querySelectorAll("a[href*='tag=']")) {
        const href = link.attributes["href"] || ""
        const m = href.match(/[?&]tag=([^&]*)/)
        if (!m) continue
        for (const t of decodeURIComponent(m[1]).split(",")) {
          const s = t.trim()
          if (s && tagList.indexOf(s) < 0) tagList.push(s)
        }
      }
      const tags = {}
      if (tagList.length) tags["标签"] = tagList
      if (region) tags["地区"] = [region]
      if (kind) tags["类别"] = [kind]
      if (status) tags["状态"] = [status]

      // 章节：用章节 id 作 key，避免同名章节被覆盖
      const chapters = {}
      for (const link of doc.querySelectorAll("a[href^='/chapter/']")) {
        const href = link.attributes["href"] || ""
        const m = href.match(/^\/chapter\/(\d+)$/)
        if (!m) continue
        const cid = m[1]
        if (chapters[cid]) continue
        const name =
          link.text.trim() || link.attributes["title"] || "第 " + cid + " 话"
        chapters[cid] = name
      }

      return new ComicDetails({
        title: title,
        subTitle: author,
        cover: cover,
        tags: tags,
        chapters: chapters,
        description: desc,
        updateTime: updateTime,
        recommend: [],
      })
    },

    loadEp: async (comicId, epId) => {
      // Venera 传给 loadEp 的是 chapters 的 key，v2 里 key 已经是纯章节 id（如 31157321），
      // 所以这里必须补回 /chapter/ 前缀，不能直接接在域名后面。
      let url
      if (epId.startsWith("http")) url = epId
      else if (epId.startsWith("/chapter/")) url = this.baseUrl + epId
      else url = this.baseUrl + "/chapter/" + epId
      const doc = await this.getDoc(url)

      // 正文图片：<img class="content-img lazy_img" src="占位图"
      //   data-r-src="真实地址" data-sort="1">
      const picked = []
      for (const img of doc.querySelectorAll(
        "img.content-img, .content-img img, img.lazy_img"
      )) {
        const real =
          img.attributes["data-r-src"] ||
          img.attributes["data-src"] ||
          img.attributes["data-original"] ||
          img.attributes["src"] ||
          ""
        if (!real) continue
        if (real.includes("/static/images/") || real.includes("imagecover")) continue
        const abs = this.absUrl(real)
        if (!abs) continue
        const sort = parseInt(img.attributes["data-sort"] || "0") || 0
        picked.push({ sort: sort, url: abs })
      }

      picked.sort((a, b) => a.sort - b.sort)
      const images = []
      for (const it of picked) {
        if (!images.includes(it.url)) images.push(it.url)
      }
      if (!images.length) throw "no images found"
      return { images }
    },

    // 纯数字当漫画 id 直接跳详情
    idMatch: "^(\\d{3,9})$",

    link: {
      // 域名会轮换，这里把内置备用域全列上（新增域名需同步）
      domains: ["manwarp.cc", "manwarv.cc", "manwart.cc", "manwaro.cc"],
      linkToId: (url) => {
        const m = /\/book\/(\d+)/.exec(url)
        if (m) return m[1]
        return null
      },
    },

    enableTagsTranslate: false,

    // 正文图是密文，下载后先过 AES 再交给解码器
    onImageLoad: (url, comicId, epId) => ({
      url,
      headers: {
        Referer: this.baseUrl + "/",
      },
      onResponse: (buffer) => this.decryptImage(buffer),
    }),
  }
}

/** @type {import('./_venera_.js')} */
class Manwa extends ComicSource {
  name = "漫蛙"

  key = "manwa"

  version = "1.1.1"

  minAppVersion = "1.4.0"

  url = "https://cdn.jsdelivr.net/gh/wnzmb/venera-configs-wujiajun@v1.7.3/manwa.v2.js"

  settings = {
    domain: {
      title: "域名（连不上就换一个）",
      type: "select",
      options: [
        { value: "manwarp.cc" },
        { value: "manwarv.cc" },
        { value: "manwart.cc" },
        { value: "manwaro.cc" },
      ],
      default: "manwarp.cc",
    },
    imgHost: {
      title: "图床域名（封面/正文图）",
      type: "input",
      default: "mmwwccffiimmgg4.cc",
    },
  }

  get baseUrl() {
    return "https://" + this.loadSetting("domain")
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
    const host =
      (this.loadSetting && this.loadSetting("imgHost")) || "mmwwccffiimmgg4.cc"
    return "https://" + host + "/" + u.replace(/^\/+/, "")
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
      result.push(
        new Comic({
          id: href,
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
        if (real.includes("/static/images/")) continue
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

    enableTagsTranslate: false,
  }
}

/** @type {import('./_venera_.js')} */
class HentaiRead extends ComicSource {
  name = "HentaiRead"

  key = "hentairead"

  version = "1.2.1"

  minAppVersion = "1.4.0"

  url = "https://cdn.jsdelivr.net/gh/wnzmb/venera-configs-wujiajun@v1.7.6/hentairead.js"

  baseUrl = "https://hentairead.wujiajun.ccwu.cc"

  // 站点自己的快搜接口（从 header.min.js 里逆出来的）
  // 注意：必须用 GET —— Worker 会把 POST 的 body 吃掉，POST 会得到 400
  ajaxUrl = "https://hentairead.wujiajun.ccwu.cc/wp-admin/admin-ajax.php"

  // ===== 自建 Worker 密码门 =====
  // 登录：源详情 → 登录 → 「密码」栏填访问密码（账号栏留空或随便填）
  // 成功后 gate cookie 进 App 的 cookie 罐，页面和图片请求都自动带上
  gateCookie = ""

  async syncGateFromJar() {
    try {
      const cookies = await Network.getCookies(this.baseUrl)
      for (const c of cookies || []) {
        if (c && c.name && c.name.endsWith("_gate") && c.value) {
          this.gateCookie = c.name + "=" + c.value
          return this.gateCookie
        }
      }
    } catch (e) {}
    return this.gateCookie
  }

  // POST /__auth：成功是 303 + Set-Cookie: <xx>_gate=…（App 的 cookie 罐会自己存一份）
  async loginGate(password) {
    const text = "p=" + encodeURIComponent(password) + "&next=%2F"
    const headers = { "Content-Type": "application/x-www-form-urlencoded" }
    const res = await Network.post(this.baseUrl + "/__auth", headers, text)
    if (res.status === 401) throw "访问密码不对"
    const h = res.headers || {}
    let sc = h["set-cookie"] || h["Set-Cookie"] || ""
    if (Array.isArray(sc)) sc = sc.join("\n")
    const m = String(sc).match(/([A-Za-z0-9_]+_gate=[^;]+)/)
    if (m) {
      this.gateCookie = m[1]
    } else {
      await this.syncGateFromJar()
    }
    if (!this.gateCookie) throw "登录失败：没拿到 gate cookie"
    return this.gateCookie
  }

  async ensureGate() {
    if (this.gateCookie) return
    await this.syncGateFromJar()
    if (this.gateCookie) return
    const pwd = this.loadData("gatePwd")
    if (pwd) {
      try {
        await this.loginGate(pwd)
      } catch (e) {}
    }
  }

  async syncCookie() {
    await this.ensureGate()
  }

  imgHeaders() {
    return this.gateCookie ? { "Cookie": this.gateCookie } : {}
  }

  account = {
    // 密码门登录：Venera 只显示「账号 / 密码」两栏，密码填哪一栏都行
    login: async (account, pwd) => {
      const password = String(pwd || account || "").trim()
      if (!password) throw "把访问密码填到「密码」栏"
      await this.loginGate(password)
      this.saveData("gatePwd", password)
      return "ok"
    },
    // 兜底：网页登录（密码页直接 POST，绕过 Network.post）
    loginWithWebview: {
      url: "https://hentairead.wujiajun.ccwu.cc/__auth",
      checkStatus: (url, title) => !url.includes("__auth"),
      onLoginSuccess: async () => {
        await this.syncGateFromJar()
      },
    },
    logout: () => {
      this.gateCookie = ""
      this.deleteData("gatePwd")
      Network.deleteCookies(this.baseUrl)
    },
  }

  // 卡片：div.manga-item > a[href*=/hentai/] + img(alt=标题, src=封面)
  parseCards(doc) {
    const result = []
    const seen = {}
    for (const item of doc.querySelectorAll(".manga-item")) {
      const a = item.querySelector("a[href*='/hentai/']")
      const img = item.querySelector("img")
      if (!a || !img) continue
      const href = a.attributes["href"]
      if (!href || seen[href]) continue
      seen[href] = true
      result.push(new Comic({
        id: href,
        title: (img.attributes["alt"] || "").trim(),
        cover: img.attributes["src"] || "",
        tags: [],
      }))
    }
    return result
  }

  // 老版本兜底：列表页若没有卡片容器，就从链接 slug 还原标题
  parseFallback(doc) {
    const result = []
    const seen = {}
    for (const a of doc.querySelectorAll("a[href*='/hentai/']")) {
      const href = a.attributes["href"] || ""
      const m = href.match(/\/hentai\/([^/?#]+)\/?$/)
      if (!m || seen[href]) continue
      const cls = a.attributes["class"] || ""
      if (cls.includes("menu-item")) continue
      seen[href] = true
      const img = a.querySelector("img")
      result.push(new Comic({
        id: href,
        title: m[1].split("-").map((w) => (w.length ? w[0].toUpperCase() + w.slice(1) : w)).join(" "),
        cover: img ? (img.attributes["src"] || "") : "",
        tags: [],
      }))
    }
    return result
  }

  explore = [
    {
      title: this.name,
      type: "multiPartPage",
      load: async () => {
        await this.syncCookie()
        const res = await Network.get(this.baseUrl + "/", {})
        if (res.status !== 200) throw `Invalid status code: ${res.status}`
        const doc = new HtmlDocument(res.body)
        let comics = this.parseCards(doc)
        if (!comics.length) comics = this.parseFallback(doc)
        return [{ title: "最新更新", comics: comics, viewMore: null }]
      },
    },
  ]

  search = {
    load: async (keyword, options, page) => {
      await this.syncCookie()
      const url = `${this.ajaxUrl}?action=quick_search&keyword=${encodeURIComponent(keyword)}`
      const res = await Network.get(url, { "X-Requested-With": "XMLHttpRequest" })
      if (res.status !== 200) throw `Invalid status code: ${res.status}`
      const json = JSON.parse(res.body)
      const html = (json && json.data && json.data.searchMangaResults) || ""
      const doc = new HtmlDocument(html)
      return {
        comics: this.parseCards(doc),
        maxPage: null,
      }
    },
    enableTagsSuggestions: false,
  }

  comic = {
    onThumbnailLoad: (url) => {
      return { url: url, headers: this.imgHeaders() }
    },
    onImageLoad: (url, comicId, epId) => {
      return { url: url, headers: this.imgHeaders() }
    },

    loadInfo: async (id) => {
      await this.syncCookie()
      let url = id
      if (!url.startsWith("http")) url = this.baseUrl + url
      const res = await Network.get(url, {})
      if (res.status !== 200) throw `Invalid status code: ${res.status}`
      const doc = new HtmlDocument(res.body)

      const h1 = doc.querySelector("h1")
      const title = h1 ? h1.text.trim() : ""

      let cover = ""
      for (const img of doc.querySelectorAll("img")) {
        const src = img.attributes["src"] || ""
        if (src.includes("/cv/cover/") && !src.includes("Favicon")) {
          cover = src
          break
        }
      }

      const tags = {}
      const tagList = []
      for (const a of doc.querySelectorAll("a[href*='/genre/']")) {
        const t = a.text.trim()
        if (t) tagList.push(t)
      }
      if (tagList.length) tags["类型"] = tagList

      return new ComicDetails({
        title: title,
        cover: cover,
        tags: tags,
        chapters: { "全一话": "chapter" },
        recommend: [],
      })
    },

    loadEp: async (comicId, epId) => {
      await this.syncCookie()
      let url = comicId
      if (!url.startsWith("http")) url = this.baseUrl + url
      const res = await Network.get(url, {})
      if (res.status !== 200) throw `Invalid status code: ${res.status}`
      const doc = new HtmlDocument(res.body)

      // 详情页里每个页面都有一张预览图：<img alt="Page N" src=".../cv/preview/.../hr_000N.jpg">
      const images = []
      for (const img of doc.querySelectorAll("img")) {
        const alt = img.attributes["alt"] || ""
        if (!/^Page\s+\d+/i.test(alt)) continue
        const src = img.attributes["src"] || ""
        if (src.includes("/cv/preview/")) images.push(src)
      }
      if (!images.length) throw "no images found"
      return { images }
    },

    enableTagsTranslate: false,
  }
}

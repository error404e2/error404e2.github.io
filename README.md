# 安予的博客 (`error404e2.github.io`)

基于 **Astro** 重构的个人博客：以长文阅读为主、项目工具为辅，内置亮暗主题切换、目录导航、代码复制、图片灯箱、RSS 订阅与离线站内搜索。

## 目录结构

- `src/content/posts/`：Markdown 文章目录（新增 `.md` 文件即可发布）
- `src/data/site.ts`：站点配置、项目列表与相册数据
- `japan-2027/` & `hokkaido-weather/`：独立保留的静态 Web 工具与定时数据目录，构建时由 GitHub Actions 自动复制到最终发布产物中

## 本地开发

```bash
npm install
npm run dev
```

## 新增文章模板

在 `src/content/posts/` 下新建 `YYYY-MM-DD-your-slug.md`：

```markdown
---
title: "文章标题"
description: "一句话摘要"
pubDate: 2027-01-01
category: "技术"
tags: ["Astro", "笔记"]
---

正文内容...
```

## 部署说明

合并到 `main` 分支后，将仓库根目录的 `deploy-blog.yml.example` 移动到 `.github/workflows/deploy-blog.yml`（或直接在 GitHub 网页端创建），并在 **Settings → Pages → Build and deployment → Source** 中切换为 **GitHub Actions** 即可启用自动构建部署。

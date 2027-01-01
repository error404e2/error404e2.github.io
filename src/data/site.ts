export const SITE = {
  title: '安予的博客',
  subtitle: '长文笔记、系统折腾与生活记录',
  description: '我们终将在没有黑暗的地方重逢 —— 安予的个人博客，记录技术长文、工程实践与日常。',
  author: '安予',
  url: 'https://error404e2.github.io',
  lang: 'zh-CN',
  quote: '我们终将在没有黑暗的地方重逢 —— 1984',
  socials: [
    { name: 'GitHub', href: 'https://github.com/error404e2' },
    { name: 'Telegram', href: 'https://t.me/Error_520E2' },
    { name: 'X / Twitter', href: 'https://twitter.com/Error_520suki' },
    { name: 'Bilibili', href: 'https://space.bilibili.com/483491232' },
    { name: 'Email', href: 'mailto:2083077314@gmail.com' },
  ],
};

export interface ProjectItem {
  title: string;
  summary: string;
  href: string;
  repo?: string;
  tags: string[];
  kind: 'Web 工具' | '开源项目';
  featured?: boolean;
}

export const PROJECTS: ProjectItem[] = [
  {
    title: '北海道四级天气与交通态势看板',
    summary: '集成四级天气聚合、JR 北海道运行状态与机场航班延误监控的实时 Web 看板，由 GitHub Actions 定时抓取更新。',
    href: '/hokkaido-weather/',
    tags: ['GitHub Actions', 'Python', 'Static Web'],
    kind: 'Web 工具',
    featured: true,
  },
  {
    title: '2027 日本关东 × 北海道行程页',
    summary: '12 天冬季日本行程的静态伴侣页面，含出发倒计时进度、路线节点与实用速查。',
    href: '/japan-2027/',
    tags: ['HTML/CSS', 'Travel Tool'],
    kind: 'Web 工具',
    featured: true,
  },
  {
    title: 'mi-health-worker',
    summary: '基于 Cloudflare Workers 免费额度的零服务器小米运动健康（国服）MCP 与 REST 桥接服务（GPL-3.0）。',
    href: 'https://github.com/error404e2/mi-health-worker',
    repo: 'error404e2/mi-health-worker',
    tags: ['Cloudflare Workers', 'MCP', 'JavaScript'],
    kind: '开源项目',
    featured: true,
  },
  {
    title: 'hokkaido-2027-android',
    summary: '2027 年 1 月日本关东 × 北海道 12 天原生 Android 行程与天气看板 App，使用 Kotlin 与 Jetpack Compose 构建。',
    href: 'https://github.com/error404e2/hokkaido-2027-android',
    repo: 'error404e2/hokkaido-2027-android',
    tags: ['Kotlin', 'Jetpack Compose', 'Android'],
    kind: '开源项目',
    featured: true,
  },
  {
    title: 'C 语言学习代码归档',
    summary: '早期系统学习 C 语言阶段整理的练习题与基础代码实现。',
    href: 'https://github.com/error404e2/c-',
    repo: 'error404e2/c-',
    tags: ['C', 'Archive'],
    kind: '开源项目',
    featured: false,
  },
];

export interface PhotoGroup {
  title: string;
  date: string;
  location: string;
  images: string[];
}

export const PHOTO_GROUPS: PhotoGroup[] = [
  {
    title: '和笨猫日常',
    date: '2023.10.23',
    location: '深圳湾',
    images: [
      'https://img.picgo.net/2023/10/29/DmNGvfSn14VlFqX675bea2b83aabe3b.jpeg',
      'https://img.picgo.net/2023/10/29/Ic6k7oVA1uWPSbj3d184e72cae15045.jpeg',
    ],
  },
  {
    title: '和笨猫日常',
    date: '2023.10.24',
    location: '悦方广场',
    images: [
      'https://img.picgo.net/2023/10/29/_2023102919125719281ddf11ba7a68.jpeg',
    ],
  },
  {
    title: '安予的日常',
    date: '2023.10.25',
    location: '海上世界',
    images: [
      'https://img.picgo.net/2023/10/29/ClzQfItYTb6J9jD33547254e122da0b.jpeg',
      'https://img.picgo.net/2023/10/29/rpehcAu8Zq35DaH59fc4577cbb12092.jpeg',
    ],
  },
  {
    title: '校园',
    date: '2023.10.30',
    location: '深职大',
    images: [
      'https://img.picgo.net/2023/10/30/165b49fce3be99e12e43c054b41172357646811a5bf26658.jpeg',
      'https://img.picgo.net/2023/10/30/a5d58cd64badc3e8a5fd6fbc14053f1f15d7331869a40af4.jpeg',
      'https://img.picgo.net/2023/10/30/ae7142a1a4a6444325397882e1bfde24a218f78a28963100.jpeg',
    ],
  },
  {
    title: '校园',
    date: '2023.11.05',
    location: '深职大西丽湖校区',
    images: [
      'https://img.picgo.net/2023/11/08/_202311082253431c81ccf9e900b7d02.jpeg',
    ],
  },
  {
    title: '校园',
    date: '2023.11.08',
    location: '深职大留仙洞校区',
    images: [
      'https://img.picgo.net/2023/11/08/_20231108225330f0f2c2a6755ccff9.jpeg',
      'https://img.picgo.net/2023/11/08/_202311082253438545e329b1bfb710.jpeg',
    ],
  },
];

export function calcReadingStats(markdown: string) {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]\([^)]*\)/g, '$1')
    .replace(/[#>*_\-\n]/g, ' ');
  const cjk = (plain.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (plain.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  const words = cjk + latin;
  const minutes = Math.max(1, Math.ceil(cjk / 350 + latin / 200));
  return { words, minutes };
}

export function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

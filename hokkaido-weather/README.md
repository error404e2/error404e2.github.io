# 北海道五城 冬季气温与积雪实时看板（v2 四层数据源架构）

## 目录结构（解压覆盖到 `error404e2.github.io` 仓库根目录）

```text
.github/
  workflows/
    update-hokkaido-weather.yml      # 每 4 小时自动聚合最新数据并提交
hokkaido-weather/
  index.html                         # 零计算前端页面（仅读静态 JSON）
  data/
    baseline.json                    # JMA ETRN 历史基准（运行一次固化，整个雪季不动）
    latest.json                      # GitHub Actions 定时产出的最新聚合数据（< 50 KB）
  scripts/
    stations.py                      # 五城 JMA 官方地面站 ID 与海拔配置
    build_baselines.py               # 一次性抓取 JMA ETRN 历史基准脚本（零第三方依赖）
    update_weather.py                # 定时聚合脚本（JMA AMeDAS/ETRN + ECMWF + JMA P1M + ONI）
```

## 五城 JMA 官方站点对照

| 城市 | ETRN 表单 | `prec_no` | `block_no` | AMeDAS `stnid` | 备注 |
| :--- | :--- | :---: | :---: | :---: | :--- |
| 札幌 | `daily_s1.php` | 14 | 47412 | 14163 | 海拔 17m |
| 函馆 | `daily_s1.php` | 23 | 47430 | 23232 | 海拔 35m |
| 稚内 | `daily_s1.php` | 11 | 47401 | 11016 | 海拔 3m |
| 旭川 | `daily_s1.php` | 12 | 47407 | 12442 | 海拔 120m |
| 登别 | `daily_a1.php` | 21 | 0134 | 21312 | **海拔 197m（温泉侧）** |

## 首次部署步骤

1. **覆盖文件**：将压缩包解压到 `error404e2.github.io` 仓库根目录（保留原有 `hokkaido-weather/baselines.json` 作为过渡兼容也没关系）。
2. **本地生成一次历史基准（可选，建议执行）**：
   ```bash
   python3 hokkaido-weather/scripts/build_baselines.py
   ```
   脚本仅使用 Python 标准库（无需 `pip install`），跑完后会生成 `hokkaido-weather/data/baseline.json`；若暂未运行，前端会自动回退读取旧版 `baselines.json`。
3. **推送并触发首次聚合**：
   - 将代码 `git push` 到 `main` 分支。
   - 在 GitHub 仓库的 **Settings → Actions → General → Workflow permissions** 确认勾选了 **Read and write permissions**（工作流 YAML 也已声明 `permissions: contents: write`）。
   - 进入仓库 **Actions → Update Hokkaido Weather Data → Run workflow** 手动触发一次，约 15 秒即可生成最新 `hokkaido-weather/data/latest.json` 并自动生效。

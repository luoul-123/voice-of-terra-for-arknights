# Voice of Terra · 运行与发布

## 在线结构

读者只使用 [Voice of Terra 主网页](https://luoul-123.github.io/voice-of-terra-for-arknights/)。主仓库的 GitHub Pages 发布 React/Vite 静态网页、剧情目录和音频索引，不运行语音后端。构建时，`scripts/pages-resources.mjs` 按完整章节 ID 索引 `pages/public/sample/` 和 `pages/public/story/` 里的文本。阅读器优先加载站内副本。站内副本不可用时，支持 Web Crypto 的浏览器只接受与构建版本一致的外部文本。未随站点发布的章节仍按需从 ArknightsGamedata 读取。立绘、CG 与音乐按需从公开素材源读取。

凯尔希台词先在维护者电脑上用 GPT-SoVITS 合成，再转为 MP3。音频按剧情首次实装日期命名的独立 Pages 分站存放，例如《时间啊，向前！》使用 [vot-audio-20261101](https://github.com/luoul-123/vot-audio-20261101)。主线 0～4 章同日实装，共用 `vot-audio-20190430`；第 5、6、7、8 章分别使用 `vot-audio-20190709`、`vot-audio-20191224`、`vot-audio-20200501`、`vot-audio-20201101`。`pages/audio-manifest.json` 记录哪些台词已有配音，`pages/audio-sites.json` 把章节路径映射到音频分站。播放器读取映射后直接加载 MP3，浏览器地址仍停留在主站。以后增加分站时，在映射中配置章节或路径前缀即可；每个 Pages 站点不得超过 [1 GB](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)。

## 剧情目录与存档

剧情目录来自 `pages/catalog.json`。网页内可按剧情分类和国服首次实装时间浏览。README 只记录整部故事的有声上线情况。`?group=故事组ID` 可直达对应章节目录，选择章节后继续留在主站。

阅读设置、自动进度和手动存档保存在浏览器 `localStorage`。入口优先读取有效的手动档。删除当前手动档时，入口同时切换到自动进度。若没有自动进度，则选择剩余槽位中最新的一份。阅读中删除存档不会跳转。继续阅读遇到加载错误时，「重新加载」会重试同一章节和位置。换设备、换浏览器或清除站点数据后，存档不会自动同步。

阅读器用 `stepId` 定位进度。补回的 `multiline` 文本采用独立的 `:multiline:` 编号，保持原有数字配音编号和旧存档位置不变。随身听会给这些没有配音的台词留出阅读时间。旧档在合流处出现分支冲突时，只有保存的路线和子选项都能明确指向另一条路径，才会修正父选项。

音频预取和播放按包含版本号的完整地址共用请求。播放器记录最近 24 个失败地址，下次获取同一地址时绕过浏览器缓存，成功后移除标记。普通自动播放遇到配音错误时会关闭，单击「自动」可重试。随身听仍可用「重试」按钮，按钮获得键盘焦点后可用空格或 Enter 激活。

TL-1 战士的原 `$1` 姿势已从 PRTS 图片索引找到，已取消此前使用 `$2` 姿势的替代映射。`backend/media-index/resource-sources.json` 记录精确原图及封面的下载来源。

## 本地开发

本机只负责修改网页、维护目录、生成并发布凯尔希音频。无需启动旧版 `.bat` 网页或对外提供 GPU 服务。保留 `web/pages/`、`web/lib/`、`web/scripts/`、`web/backend/`，以及本地 GPT-SoVITS 引擎、基础模型与凯尔希音色。`web/app/globals.css` 和 `web/app/theme-selector.tsx` 仍供 Pages 界面使用；其余 `web/app/` 属早期本地网页代码。

在 `web` 目录运行以下检查。

~~~powershell
npm ci
node --test tests/*.test.mjs
node scripts/verify-pages.mjs
npx tsc --noEmit
npm run build:pages
~~~

构建后运行 `node tests/browser-reader-playback.mjs`，可以复测触屏间隙、竖屏进度拖动、跨区域双指手势、暂停倒计时、恢复播放、键盘重试和异步切章。测试使用独立的临时浏览器配置、本地构建和静音样本。若未检测到 Chrome 或 Edge，可用环境变量 `CHROME_BIN` 指定 Chromium 可执行文件。

主站由 `.github/workflows/pages.yml` 在推送 `main` 后构建。音频分站从其仓库 `main` 分支发布静态文件。发布顺序是：**先推送音频分站并确认 MP3 可访问，再更新主站音频清单**，避免网页指向尚未上线的声音。

逐节发布脚本是 `scripts/publish-audio-sections.py`。本地工作目录 `work/` 与 `web/` 并列，不提交到 Git。脚本读取 `../work/pages-lines-故事组ID.json`，从 `../work/分站名/` 的独立 Git 检出中续传。`scripts/generate-pages-audio.py` 跳过已经生成的 MP3，并在完成一节后清理临时 WAV 缓存。首次在新电脑维护时，要先恢复凯尔希模型、准备 GPT-SoVITS 环境、检出音频仓库；用 `python scripts/fetch-pages-story.py main_8` 等命令缓存剧情文本，再用 `node scripts/export-pages-lines.mjs main_8` 导出台词清单。主线 0～8 章的分站配置由 `node scripts/configure-main-audio.mjs` 生成。读者无需这些文件。

模型、生成缓存、令牌和工作目录均不提交到主仓库。素材来源与许可见 [项目 README](../README.md#来源与许可)。

## 剧情资源分站

主线与 SideStory 的分站统一使用 `vot-audio-首次实装日期` 命名。主线 0～4 章共用 `vot-audio-20190430`，其余各部单独存放。分站同时托管剧情文本、背景、CG、立绘和已发布配音。故事集与干员密录保持视觉小说阅读，不纳入配音发布范围。BGM 与过场视频继续使用原外部地址。

`pages/resource-shards.json` 只登记已验证的分站。已迁移剧情读取分站文本并校验版本，图片通过同一分站加载，失败时不转向上游图片或文本站。原素材 URL 在索引中仅用作查找键。未完成迁移的剧情保留原读取方式，避免不完整资源影响阅读。

运行 `node scripts/collect-shard-resources.mjs` 生成资源清单，再运行 `python scripts/migrate-shard-resources.py all 3` 上传。缓存、下载记录和分站检出均位于仓库根目录的 `work/`。上传脚本检查体积、线上文本及图片摘要，通过后写入验证记录；运行 `python scripts/register-shard-resources.py` 更新主站映射，再测试并发布主站。缺失图片会阻止该部迁移。没有剧情回顾封面的三部剧情使用对应官方活动宣传图作为目录封面，同样存入分站。容量不足时采用无损 WebP 并逐像素校验。默认表情和姿势遵循原阅读器的索引 1 规则，不拿其他表情代替缺图。

# 映帧 2.5 开发与验收

该项目使用 Go 本机服务和打包到可执行文件中的浏览器前端。依赖版本见 go.mod、package-lock.json 及 licenses。开发环境使用 Go 1.25.5 或兼容的新版本、Node.js 22.13 或兼容的较新版本及 npm。首次安装依赖需要联网。直接使用成品包不需要 Go、Node 或系统 FFmpeg。

## 本地开发

在项目根目录执行以下命令。

```sh
npm ci
npm run build
go test ./...
npm test
go vet ./...
go run .
```

修改前端后需要重新执行 npm run build 并重新启动 Go 服务。ui/app.js 和 ui/pdfjs/ 在构建时生成，源码包不含这些产物。不要直接双击 index.html。Go 通过 embed 打包 ui 目录中的静态文件，禁止将密钥、用户作品和测试记录放进该目录。打包前确认没有额外文件。

| 文件 | 职责 |
| --- | --- |
| main.go、server.go | 本机端口、请求校验、系统凭据、结果落盘和任务状态 |
| ark.go | 方舟模型白名单、图片尺寸、视频权限、订阅地址与任务查询 |
| board.go、board_media.go | 项目读写、修订版本、首图参考、镜头请求记录、PNG 导入和 MP4 与 SRT 保存 |
| bgm.go | 校验并保存本地音乐，列出可复用的曲目和旧项目配乐 |
| src/app.js | 模式切换、历史、独立生图和图片成片 |
| codexpath.go、codexwriter.go、cli_*.go | 发现原生 Codex CLI、检查 ChatGPT 登录、写稿进程和结构校验 |
| src/library.js、src/literature.js | 书名与选篇对话框、独立项目、画面与重点词匹配 |
| src/classics.js、src/plates.js、src/print.js | 内置书评与情节来源、按画幅绘制景物、缩略图缓存 |
| src/pdf.js、src/chapters.js、scripts/pdf.mjs | 惰性加载本机 PDF.js、文字提取、按标题分篇、静态资源复制 |
| src/editor.js | 可编辑分镜、自动保存、预检、按需补图、导出和恢复 |
| src/filmsettings.js | 在弹窗内暂存分镜、字幕、生图和导出参数，按「应用设置」后统一更新项目 |
| src/script.js | 按标点和长度分段、换镜规则、帧时间轴和 SRT |
| src/extract.js | 本机摘句、转折与事件加权、去重复、保留原文顺序 |
| src/captions.js、src/preview.js | 字体加载、重点词、断行、动画及预览播放器 |
| src/music.js | 生成本地曲目，按书名和分镜关键词推荐配乐 |
| src/musiclibrary.js、ui/music.css | 两种编辑器共用的配乐库、试听、波形和选段 |
| src/story.js | 按帧计算构图、片名、风格和淡化 |
| src/movie.js | 浏览器内编码、配乐、音频混合和 MP4 封装 |

## 后续变更与 OpenSpec

仓库使用 OpenSpec 记录功能行为和验收场景，现有基线见 `openspec/specs/story-editor/spec.md`。`openspec/config.yaml` 提供项目背景。开发时可使用 OpenSpec CLI（初始化版本 1.8.0）和 `.agents/skills/` 下的 Codex 项目技能。运行映帧或编译发行包都不依赖 OpenSpec。

1. 对需要梳理的功能用 `$openspec-explore` 明确范围。目标清楚后用 `$openspec-propose` 生成变更提案、设计、需求和任务。
2. 确认范围后用 `$openspec-apply-change` 实现。运行 `openspec validate --all --strict --no-interactive` 检查规范结构，再按下文执行与改动相关的测试和成片验收。
3. 验收完成后用 `$openspec-archive-change` 同步规范并归档变更。后续小修可直接更新代码和测试。

## 文案编辑器

- `blank()` 定义默认参数。「试用示例」单独调用 `sample()`。启动时 `isUneditedSample()` 核对原样示例的文案、分镜、选图和参数，命中时仅跳过自动载入。编辑过的项目正常恢复，手动打开不受影响。
- 主界面的画幅、字幕样式和背景音乐即时生效。「更多设置」中的修改先留在弹窗内，提交后沿用原来的项目字段。镜头上限变动时只有可以安全自动分镜的草稿会重排。每镜有图时收起生图描述，缺图时直接显示，成片仍使用同一套时间轴、字幕与编码逻辑。
- `tests/director.mjs` 覆盖空白启动、新建、按需示例、恢复旧项目、设置分组与取消、已有图片和缺图镜头的差别。`tests/workflow.mjs` 通过本机模拟服务核对云端生图请求和中断恢复。

## 配乐库与选段

- 在两种编辑器里用相同的 `musicOptions` 和 `soundtrack`。新建文学项目才写入自动推荐结果。曲名兼作已保存的选项值，改名须兼容旧工程。配乐库不读取登录信息，外链仅在点击后打开。没有外部音频代理或付费转发接口。
- `POST /api/music?name=…&duration=…` 接收音频文件体和供显示的元数据。原始音频和曲目信息使用同一随机编号，在 `.studio` 内分别存为 `music-<id>.audio` 与 `music-<id>.json`。`POST /api/music-list` 只列本机曲目，旧数据缺少曲目信息时从仍存在的文案项目读取文件名。`POST /api/music-read` 只接受编号。各请求均验证当前会话，音频限制为单首小于 40 MB。
- `musicStart` 为文案项目的配乐起点秒数，默认 0。导入音频的试听、成片预览和编码共用起点与音量。短曲在循环边界混合最长 45 毫秒的首尾，跳过前奏。选「无配乐」时跳过 AAC 编码。图片成片从历史恢复时，仍需在曲库中选曲和起点。

## 文学与 PDF

- 用 `npm run build` 打包 PDF.js、worker、CMap 和标准字体。打开 PDF 时才从同源读取这些资源。PDF 内容按页提取，识别标题和字号，在内存中保留篇目和修订稿。文件中的文字一律作为内容，禁用 XFA，不执行 PDF 脚本。OCR、页内阅读顺序推理和在线原文检索均未集成。
- 选中一篇后创建新项目，不传入现有项目编号。服务端只接收正常项目字段。文学项目用 `literary` 标识，原作者、解读角度及Codex 写稿依据分别保存在 `author`、`angle`、`excerpt`。文学项目的生图请求不追加字幕原稿。本地版画只保存场景与序号，浏览器预览和每种画幅的导出会依此重绘。版画按长边 1,920 像素绘制后编码为所选输出尺寸。
- `POST /api/writer` 复用 Host、Origin、会话令牌和输入上限校验。操作 `status` 返回 ready 与 message，操作 `write` 接收 title、text，返回 draft。服务端在每次写稿前执行 `codex login status`，仅接受已确认的 [ChatGPT 登录](https://developers.openai.com/codex/auth/)。不从浏览器接收命令、路径、模型或配置。一个映帧服务进程同时只写一份稿。
- 使用 [Codex 非交互执行](https://developers.openai.com/codex/noninteractive/)。应用从常用安装目录和 PATH 查找本地原生二进制，跳过脚本包装器。文件头检查不证明发布者，请使用可信安装。子进程使用环境变量白名单，剔除外部 Key、提供商地址、会话变量。在临时目录中运行，使用只读沙盒、临时会话、禁用搜索与命令工具，忽略用户配置。宿主的组织策略仍可能生效。用户材料作为 JSON 通过 stdin 传入，输出按 JSON Schema 和本地规则复核，临时文件在请求结束时清除。服务端不向浏览器回传 CLI 原始日志。
- 审阅和直接成片共用同一套 6 至 9 镜输出。仅保留作者、角度、字幕、重点词、场景和画面描述。书目不明时要求返回空分镜并提示补充资料。结构校验无法保证事实准确。前端不接纳模型返回的项目 ID、图片 ID、路径或动作指令。
- 登录检测限 15 秒，写稿限 5 分钟。浏览器终止请求时取消子进程。用量或频率错误停止本次写稿，不在应用层追加请求，也不切换到 API Key。[Codex 积分规则](https://developers.openai.com/codex/pricing/)独立于方舟订阅。
- 添加内置书目时，在 `src/classics.js` 提供唯一书名、别名、作者、可靠情节来源、核心问题和 6 至 9 镜原创短评。重点词从本镜原句中摘，画面使用原创无人风景或静物。

## 文案成片流程

1. 分镜和镜头描述模板均在前端运行。使用换行、标点与长度选择切点，尽量保护时刻和小数。修改分镜不回写原始文案。项目自动保存在作品目录下的 `.studio/board-*.json`，版本不匹配时要求重新打开。
2. 全文按顺序保留，提炼模式先选原文片段，再分镜。前端按短句、标点与阅读速度创建 24 fps 时间轴，画面和 SRT 共用起止帧。预览与导出使用相同的 Canvas 渲染器。试听和本机预览都不请求方舟。内置音乐在本机合成，外部音频先验证可解码，再保存到 `.studio/music-<id>.audio`。旧项目恢复时使用默认阅读速度，系统语音字段不再使用。
3. 检查已选素材、字体、配乐、时长、画幅与编码能力。仅缺图时需在用户确认后按顺序请求订阅图片接口。每镜先将 pending 记录写入磁盘，再请求一次。出现中断或 HTTP 错误时停止，保持待核对状态。已有成功任务和本地原图时可恢复关联。所有版本共用图片与音频。
4. 由浏览器 Canvas 绘制镜头、片名和字幕，使用 H.264 视频和可选的 AAC 音频。若浏览器缺少原生 AAC 编码，使用随包提供的编码器。MP4 和字幕通过本机 multipart 请求保存，网页仅引用带会话校验的媒体地址。

接入规则见[订阅说明](https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh)和[视觉模型规则](https://docs.volcengine.com/docs/ark/agent-plan-personal-visual-models?lang=zh)。个人订阅的文本与向量模型有 API 限制。不调用方舟文本、向量或语音 API。可选的 Codex 写稿由独立的命令行客户端处理。更新模型时需同时核对订阅路径、估算值、输入图片限制、官方超额计费规则和测试。

## 构建

- Mac 安装 Xcode Command Line Tools 后，运行 `bash scripts/mac.sh`。产物含 arm64 和 x86_64，使用本地临时签名。
- Windows x64 在 PowerShell 运行 `./scripts/windows.ps1`。产物为无控制台子系统的 GUI 可执行文件。
- 两者均需先安装依赖。压缩包在 dist 下。Mac 运行包未经过 Apple 公证，Windows 可执行文件没有 Authenticode 签名。
- 源码解压后将项目根目录内容提交至自己的 GitHub 仓库，保留 .github 与 .gitignore。仓库不需要方舟密钥。在 Actions 里手动运行 Desktop builds，或推送 v 开头的标签。工作流在两种系统中运行单测与构建并上传 ZIP 到工作流产物区，不会发布 Release。不要把整个工作区、密钥、成片或个人数据放进仓库。
- 项目未指定自有代码的开源许可证。公开分发前请决定授权方式，保留依赖许可说明并检查签名及分发要求。

## 验证路径

1. Go 测试替换外部 HTTP 传输层，验证订阅路径、Medium 拦截、图像与视频响应、恢复时不重复创建、下载文件不带密钥、同源校验和历史隐私。不会向真实账户发请求。
2. Node 测试覆盖分镜与字幕、可变时长时间轴、4K 输出尺寸、带淡化的视频总帧数和完整画面几何边界。
3. 安装 Chrome 后，先运行 `go build -o studio-test .`，再运行 `APP=./studio-test node tests/browser.mjs`。Windows 先构建为 studio-test.exe，PowerShell 设置 `$env:APP='./studio-test.exe'` 后执行同一 Node 测试。测试启动独立目录，检查本地设置、套餐限制、配乐预览、三版导出和历史恢复。结束后按输出路径清理临时文件即可。开发测试环境变量 YINGZHEN_TEST_DIR 只应指向空测试目录。
4. 两端分别在桌面双击，验证浏览器启动、照片导入、凭据的保存与清除、作品目录、文件名、播放和退出。Windows 版尤其要确认默认浏览器的 H.264 支持。可使用 ffprobe 检查视频帧数和音轨。
5. 只有在持有有效套餐且愿意消耗额度时才进行真实接口验收。先试一张图，核对订阅消耗。视频仅在 Large 或 Max 账户上进行，确认可用同一任务 ID 恢复查询。

### 端到端自动化

安装 Chrome，按本地开发步骤生成前端包。以下命令以 macOS 为例。

```sh
go build -o studio-test .
TEST_BROWSER=1 go test -v -count=1 -run TestDirectorWeb -timeout 210s
APP=./studio-test node tests/literature.mjs
APP=./studio-test FILM=book node tests/literature.mjs
APP=./studio-test FILM=pdf node tests/literature.mjs
APP=./studio-test node tests/reading.mjs
APP=./studio-test node tests/soundtrack.mjs
APP=./studio-test EXTENDED=1 node tests/director.mjs
APP=./studio-test MODE=4k node tests/director.mjs
APP=./studio-test MODE=4k RATIO=9:16 node tests/director.mjs
APP=./studio-test MODE=4k node tests/browser.mjs
```

literature.mjs 覆盖同页三篇、跨页续篇、单篇保存、纠正分界、原稿隔离、模拟模型写稿与取消。FILM=book 导出《飘》横版，FILM=pdf 从 docs/stories.pdf 只导出第三篇竖版，并检查 SRT 与分镜一致。两条导出均使用本地版画。自动化使用模拟 Codex 登录和写稿，运行测试不需要真实 Key 或 Codex 订阅。真实验收可用公开书名在界面选择「写稿后审阅」，会消耗 Codex 用量。

soundtrack.mjs 使用本机测试波形，检查两端选曲、批量导入、选段、重开、音轨数量和两版字幕一致性，确认选曲时没有外部请求。

TestDirectorWeb 在测试进程内替换 HTTP 传输层，检查请求的画风、首图参考和水印。模拟第二张图返回 429，刷新后保留进度、核对重试，最后验证再次导出不重复生图。reading.mjs 用重复段落验证提炼、占位预览、本地音乐重开与 SRT 正文。director.mjs 验证配乐、视频解码、字幕、项目保存和用量估算。EXTENDED 另测本地导入和无声三版。4K 测试需要本机支持对应尺寸的 H.264 编码。Windows 请用 PowerShell 设置相同环境变量，测试版用普通 go build 保留标准输出。

方舟模型请求仅走订阅 API，云端下载使用单独的不带鉴权头的请求。本机服务只接受匹配的 Origin、Host 和本次会话标识。运行日志、截图和问题报告不得包含密钥、本地会话地址或带签名的下载链接。


## 内置字体

- [Adobe 思源宋体](https://github.com/adobe-fonts/source-han-serif) 使用发行分支 SubsetOTF/CN 的 Heavy OTF 文件。
- [霞鹜文楷屏幕阅读版](https://github.com/lxgw/LxgwWenKai-Screen) 使用发布的 LXGWWenKaiScreen.ttf，以 fontTools 转为网页渲染用 WOFF2。未更换字形和字体名称。
- 来源和授权文件随代码及可执行包一起保留。两套字体均从本机提供。使用特定字体时，预览和导出前等待字体加载。

# danbo 官网改版交接 · 2026-12-30

基线为 `f590e0c`，工作分支为 `redesign/cinematic-ui`。站点仍可直接静态托管，无构建或新增依赖。未推送、未部署。

## 界面

- `index.html` 保留标题、描述、主题、安装指南、常见问题、台词和下载卡片钩子。主按钮跳转至下载区。首屏展示三张手机界面，产品区按屏宽提供手机或桌面大图预览。
- `styles.css` 用本地 WebP 取景拼出倾斜海报墙，叠加暗色渐变与手机画框。下载卡片在手机上排两列，宽屏排三列。保留浅色切换，减少动态效果时关闭过渡、动画和平滑滚动。
- `site.js` 追加手动切屏、触摸横滑、滚动视差和吸附条。手机主按钮上滑离开且下载区不在视口时显示吸附条。原下载逻辑未改。

## 链接核对

将 `git archive f590e0c` 解到临时目录，用两个本地 HTTP 服务分别加载旧版和工作区。Playwright 驱动 Chrome，等待版本信息显示后，按 DOM 顺序对每个 `.download-link` 的按钮文字、data-release、data-skip-resolve 和原始 href 做深相等断言。下表为新旧两版共同结果，9 项逐一相同。

| 入口 | 最终 href |
| --- | --- |
| iOS TestFlight | `https://testflight.apple.com/join/rwEncmX3` |
| iOS IPA | `https://www.senluopan.com/f/z8bXQc1/danbo_ios.ipa.zip?v=26122902` |
| Android | `https://www.senluopan.com/f/WmoaEtO/danbo_android.apk?v=26122902` |
| Android TV | `https://www.senluopan.com/f/eMWqPUK/mydouyin-tv-0.4.23-universal.apk` |
| macOS Apple Silicon | `https://www.senluopan.com/f/kazKASd/danbo_mac_apple.dmg?v=26122902` |
| macOS Intel | `https://www.senluopan.com/f/MOb1oHq/danbo_mac_intel.dmg?v=26122902` |
| Windows | `https://www.senluopan.com/f/N79a0Fa/danbo_windows_x64.exe?v=26122902` |
| Linux x64 | `#download`（当前清单无 linux，保留原占位） |
| 全部资源 | `https://www.senluopan.com/s/danbo` |

另模拟清单 schema 无效，兜底地址也逐项相同。错误提示指向 `https://danboxingqiu.cn/latest.json`，TestFlight 回退至 `https://testflight.apple.com/join/aX6mrETv`，TV 和全部资源不变，其余均为 `#download`。

## 验证与待验

- `cmp` 确认 latest.json 与基线逐字节相同，SHA-256 为 `f987dc3306276e88de83fcde7deee0b2db373a0f5c9c1c95b25baf4fadb83646`。
- `node --check site.js` 和 `git diff --check` 通过。
- `node --test tests/download-resolver.test.cjs` 在改动前和改动后均为 7 通过、1 失败。第 79 行用例要求蓝奏响应携带 code=400 与旧 downUrl 时抛出 ResolverError。基线会接受合法协议的 downUrl，故报 Missing expected rejection。为保持解析行为，未改解析器或测试。当前清单无蓝奏链接。
- Chrome 截图覆盖 320×640、390×844、768×1024、1024×768、1440×900，页面均无横向溢出。检查了首屏和下载区，测试了轮播按钮、手机菜单、吸附条、截图弹窗、Android 安装指南、FAQ、台词翻页、主题切换及减少动态效果模式。页面加载及站内交互未发现外部请求、控制台错误或未捕获异常。
- 未在真实手机与 Safari 上验证手势、安全区和帧率。未访问外部下载服务、实际安装包或验证 TestFlight 剩余名额。

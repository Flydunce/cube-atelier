# 方寸魔方工坊（Cube Atelier）

一款可直接在浏览器、Windows 电脑和 Android 手机上运行的 3D 魔方游戏：内置 **12 款魔方**——正阶 2×2 至 7×7，以及金字塔、斜转、五魔方、SQ1、镜面、粽子六款异形魔方。支持拖拽旋转观察视角、按各魔方规则拧动转动层、打乱、重置、步数统计、还原判定与胜利提示，并提供**倒计时挑战**与**自由练习**两种模式。

> 仓库地址：<https://github.com/flydunce/cube-atelier> 。如需展示游戏画面，可将 2～3 张截图放入 `docs/screenshots/` 后取消下一行注释。 <!-- 截图区：![游戏界面](docs/screenshots/main.png) -->

## ✨ 游戏特点

- **12 款魔方，一键切换**：正阶（二阶、三阶、四阶、五阶、六阶、七阶）与异形（金字塔、斜转、五魔方、SQ1、镜面、粽子），按族分类展示在图鉴中。
- **自由的 3D 观察**：拖拽空白处旋转视角、滚轮/双指缩放、「视角复位」一键回到初始角度。
- **贴近实物的操作**：拖拽魔方上的块即可拧动对应层；四阶及以上支持「宽转动」双层转动；SQ1 支持上下层 30° 步进与斜切 `/`（被挡住时给出提示）。
- **完整对局流程**：打乱（带动画）、重置、步数统计、实时还原判定、胜利彩带与最佳成绩记录。
- **两种游戏模式**：倒计时模式可设 60 秒 / 2 分钟 / 3 分钟 / 5 分钟或 10～3600 秒自定义时长，支持开始、暂停、继续，超时本局结束并锁定操作；不计时模式自由练习，无时间压力。
- **响应式界面**：桌面与移动端自适应；当前魔方、族分类、模式、状态、剩余时间、步数、当前转动提示与操作反馈清晰可见。

## ⬇️ 下载与安装

安装包作为 GitHub Releases 附件发布，不占用仓库体积（把 `flydunce` 替换为仓库所有者）：

| 平台 | 文件 | 大小 | 版本 |
| --- | --- | --- | --- |
| Windows 10/11 x64 | [`CubeAtelier-1.0.0-win-x64-portable.exe`](https://github.com/flydunce/cube-atelier/releases/download/v1.0.0/CubeAtelier-1.0.0-win-x64-portable.exe) | 约 90 MB | 1.0.0 |
| Android 7.0+ | [`CubeAtelier-1.0.0-android.apk`](https://github.com/flydunce/cube-atelier/releases/download/v1.0.0/CubeAtelier-1.0.0-android.apk) | 约 0.27 MB | 1.0.0（versionCode 10000） |

**SHA-256 校验值**

```text
d8d18b9d53b871f94f9b28036cb03ebac323184e626f9b096b21e7453463dcd2  CubeAtelier-1.0.0-win-x64-portable.exe
4371914fb06aaa133e73593a3c20519bca6a34a68a5853a3ebe82bcdd413c4f8  CubeAtelier-1.0.0-android.apk
```

- **Windows**：双击运行即可，无需安装、不写注册表、无需管理员权限。首次启动会自解压到 `%TEMP%`（通常数秒，受磁盘与安全软件影响），退出后自动清理。exe 未做商业代码签名，SmartScreen 可能提示“Windows 已保护你的电脑”，点「更多信息 → 仍要运行」即可。
- **Android**：允许浏览器或文件管理器“安装未知来源应用”后点击 APK 安装。应用不申请任何权限，完全离线运行；需要设备具备较新的 Android System WebView。桌面版界面按横屏比例设计，竖屏也可操作。
- **不想安装？** 克隆仓库后直接双击 `index.html`，或按下方「启动方式」用本地静态服务器打开即可游玩。

## 💻 运行环境

| 场景 | 要求 |
| --- | --- |
| Windows 便携版 | Windows 10 / 11 x64 |
| Android 安装包 | Android 7.0+（minSdk 24，targetSdk 34）；建议 Android 8+ 且系统 WebView 保持更新（需支持 Pointer Events） |
| 浏览器直接游玩 | 支持 WebGL 2 的现代浏览器（Chrome / Edge / Firefox / Safari 新版本），桌面端或移动端均可 |
| 源码构建 | Node.js 20+（开发环境为 22）、npm；打包 Windows 版需 Windows x64；打包 APK 需 JDK 17 与 Android build-tools 34、platform 34 |

## 🚀 启动方式

- **Windows**：运行 `CubeAtelier-1.0.0-win-x64-portable.exe`（窗口中按 `F11` 可切换全屏）。
- **Android**：安装 `CubeAtelier-1.0.0-android.apk` 后从桌面启动「方寸魔方工坊」。
- **网页版**（需先克隆仓库）：
  ```bash
  # 方式一：直接双击 index.html
  # 方式二：启动本地静态服务器
  python -m http.server 8765
  # 然后访问 http://127.0.0.1:8765/
  ```

## 🎮 操作说明

| 操作 | 效果 |
| --- | --- |
| 拖拽空白处 / 单指滑动背景 | 旋转观察视角 |
| 滚轮 / 双指捏合 | 放大、缩小 |
| 「视角复位」按钮 | 恢复默认观察角度 |
| 拖动魔方上的块 | 按当前魔方规则拧动对应层（四阶以上可拧内层；五魔方、金字塔、斜转、粽子等拖拽面或角） |
| 操作台按钮 | 点击对应转动标签执行转动；SQ1 为上下层步进按钮与 `/` 斜切按钮 |
| 四阶及以上「宽转动」开关 | 切换单层 / 双层转动（如 `R` / `Rw`、`U` / `Uw`） |
| 键盘（正阶、镜面、粽子） | `U` `D` `L` `R` `F` `B` 顺时针，配合 `Shift` 为逆时针 |
| 键盘（金字塔） | `U` `R` `L` `B` 顺时针，配合 `Shift` 为逆时针 |
| 键盘（SQ1） | `/` 执行斜切 |
| 空格键 | 倒计时模式下开始 / 暂停 / 继续 |
| `Esc` | 关闭帮助弹窗 |

**游戏模式**

- **倒计时挑战**：选择预设 1/2/3/5 分钟或自定义 10～3600 秒 →「开始」自动打乱并计时 → 可随时暂停/继续；倒计时归零即结束本局并锁定操作。
- **自由练习**：不设时间限制，可反复打乱、练习与复原。
- 最佳成绩按「魔方 × 模式」保存在本机浏览器 / WebView 的 `localStorage` 中。

## 🧩 魔方图鉴

| 分类 | 魔方 | 主要操作方式 |
| --- | --- | --- |
| 正阶 | 二阶、三阶、四阶、五阶、六阶、七阶 | 拖拽外层/内层、操作台按钮、键盘；四阶及以上支持宽转动 |
| 异形 | 金字塔魔方 | 拖拽大角、小角拧动，或使用按钮 / 键盘 |
| 异形 | 斜转魔方 | 拖拽对应角块，绕顶点轴转动 |
| 异形 | 五魔方（Megaminx） | 拖拽或点击 12 个面按钮，每次转 72° |
| 异形 | SQ1 魔方 | 上下层 30° 步进、斜切 `/`（仅在中层缝隙对齐时可切） |
| 异形 | 镜面魔方 | 金色镜面三阶，操作方式（拖拽、按钮、键盘）同三阶 |
| 异形 | 粽子魔方（Mastermorphix） | 拖拽面块 / 棱块所在层转动，或使用按钮 / 键盘 |

## 🔨 构建说明

```bash
# 1. 安装依赖（仅首次）
npm install

# 2. 打包前端资源：src/ + index.html -> assets/game.js、assets/style.css
npm run build

# 3. 开发监听：修改 src 自动重建
npm run dev

# 4. 运行 29 项无头逻辑测试（12 款魔方的结构、合法性、打乱/复原、动画协议等）
npm test

# 5. 打包 Windows 便携 exe -> release/desktop/CubeAtelier-<version>-win-x64-portable.exe
npm run dist:win

# 6. 打包 Android APK -> release/android/CubeAtelier-<version>-android.apk
npm run dist:android

# 一键完成前端 + 两端打包
npm run dist
```

**Windows 打包说明**

- 使用 Electron 38（外壳 `electron/main.cjs`）与 electron-builder 的 `portable` 目标，配置见 `package.json` 的 `build` 字段。
- 国内网络可设置镜像：
  `ELECTRON_MIRROR=https://registry.npmmirror.com/-/binary/electron/`
  `ELECTRON_BUILDER_BINARIES_MIRROR=https://registry.npmmirror.com/-/binary/electron-builder-binaries/`
- 当前未配置代码签名证书，产物为未签名 exe。

**Android 打包说明**

构建脚本 `packaging/build-android.mjs` 不依赖 Gradle / Android Studio，直接调用 JDK 与 Android build-tools（`aapt2` → `javac` → `d8` → `jar` → `zipalign` → `apksigner`）。

- **工具链**（目录约定与下载地址详见 [`packaging/README.md`](packaging/README.md)）：设置 `JAVA_HOME`（JDK 17）、`ANDROID_BUILD_TOOLS`（build-tools 34）、`ANDROID_PLATFORM_JAR`（`android.jar`），未设置时回退到项目内 `.toolchain/`。
- **签名配置**（脚本不保存任何口令，keystore 与 `key.properties` 均已被 `.gitignore` 忽略）：

  | 环境变量 | 本地文件 `android/keystore/key.properties` 键 | 说明 |
  | --- | --- | --- |
  | `KEYSTORE_PATH` | `storeFile` | 签名库路径，默认 `android/keystore/cube-atelier.jks`（相对路径以该文件所在目录为基准） |
  | `KS_PASS` | `storePassword` | 签名库口令（必填；两者都未提供时脚本报错并提示） |
  | `KEY_ALIAS` | `keyAlias` | 密钥别名，默认 `cubeatelier` |
  | `KEY_PASS` | `keyPassword` | 密钥口令，未设置时与签名库口令相同 |

  优先级：环境变量 > `key.properties`。签名库不存在时脚本会用上述口令自动生成新的自签名密钥（RSA 2048，有效期 10000 天）。**后续发版请始终使用同一份 keystore**，否则已安装用户无法覆盖升级；CI 中请将 keystore Base64 后存入 Secrets，在构建时还原并通过环境变量传入。
- **版本号统一来源**：`package.json` 的 `version`。`versionName` 直接取该值，`versionCode = major*10000 + minor*100 + patch`（当前 `1.0.0` → `10000`）。发版时先修改 `package.json` 的 `version`，再重新构建、打 tag。

## 📁 项目结构

```text
.
├─ index.html                 # 网页入口（内联 favicon）
├─ src/                       # 游戏源码
│  ├─ main.js                 # 入口：创建 Stage / Game
│  ├─ Stage.js                # three.js 舞台：渲染、轨道相机、指针交互、取景
│  ├─ styles.css              # 界面样式
│  ├─ core/                   # 通用引擎：Puzzle 基类、半空间裁剪、几何/贴纸工具
│  ├─ puzzles/                # 12 款魔方实现与图鉴目录
│  └─ game/                   # Game 状态机、计时、记录、遮罩与交互
├─ assets/                    # 构建产物（npm run build 生成，已提交以便直接运行）
├─ electron/                  # 桌面端外壳：main.cjs、icon.png
├─ android/                   # 安卓外壳源码：AndroidManifest.xml、java/、res/（keystore 不入库）
├─ packaging/                 # build-android.mjs 与打包说明 README.md
├─ build/                     # 图标资源（icon.html、icon.png）；build/android/ 为可删的安卓中间产物
├─ tests/run-tests.mjs        # Node 无头逻辑测试
├─ release/                   # 本地产出目录（已忽略）：desktop/ 与 android/ 最终安装包
├─ .gitignore / .gitattributes
├─ LICENSE
└─ package.json / package-lock.json
```

## 🏷️ 版本信息

- **当前版本**：`1.0.0`
- **发布日期**：2026-12-26
- **版本号来源**：`package.json` → `version`；Windows exe 文件版本 `1.0.0`；Android `versionName 1.0.0` / `versionCode 10000`
- **Android 签名证书**（SHA-256）：`0152373e0ff429e495f955755bbfea79331fc0bda0afd233aaf3cd531aa276ff`；可用 `apksigner verify --print-certs <apk>` 核对
- **1.0.0 内容**：12 款魔方（2×2～7×7、金字塔、斜转、五魔方、SQ1、镜面、粽子）；旋转视角、拖拽拧层、宽转动、SQ1 斜切；打乱/重置/步数/还原判定/胜利提示；倒计时与自由练习模式；最佳成绩记录；Windows 便携版与 Android WebView 外壳
- **发布新版本**：修改 `package.json` 的 `version` → `npm test` 与 `npm run build` → 重新执行 `npm run dist:win`、`npm run dist:android` → 提交并打 `vX.Y.Z` tag → 在 GitHub Releases 上传两个新产物并更新校验值与本表。历史版本见 [Releases](https://github.com/flydunce/cube-atelier/releases)。

## ⚠️ 已知限制

- **exe 未签名**：首次运行可能触发 SmartScreen 提示；仅支持 Windows 10/11 x64（不支持 32 位及 Win7/8）；无自动更新；首次启动自解压需要数秒到数十秒并临时占用磁盘空间。
- **APK 未在真机/模拟器上做自动化安装测试**：已完成签名、对齐、资源一致性与桌面 Chromium `file://` 加载验证，但不同厂商 WebView 版本可能存在差异；仅通过自签名 APK 直接分发，未上架应用商店，也未提供 AAB。
- **APK 签名密钥**：使用项目自签名密钥，请勿用于任何应用商店的正式发布；请妥善私密保存 keystore 与口令，泄露后他人可伪造可覆盖安装的更新包。
- **记录存储**：最佳成绩保存在本地 `localStorage`（桌面版位于 `%APPDATA%\cube-atelier`），清理应用数据、卸载或更换浏览器后会丢失。
- **界面适配**：按桌面横屏比例设计，手机竖屏下元素较紧凑但可操作；未提供多语言。
- **浏览器直接打开**：`file://` 下功能完整；若浏览器限制本地存储，成绩记录可能不可用，改用本地静态服务器即可。

## 📄 许可证与致谢

本项目代码以 [MIT License](LICENSE) 开源。

第三方依赖及其许可：three.js（MIT）、Electron（MIT，安装包内附带 `LICENSE.electron.txt` 与 Chromium 的 `LICENSES.chromium.html`）、esbuild（MIT）、electron-builder（MIT）。Android 端仅使用设备系统自带的 WebView，不随包分发第三方运行时。

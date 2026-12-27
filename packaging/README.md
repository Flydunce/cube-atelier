# 打包与分发说明

本项目是纯前端静态页面（`index.html` + `assets/game.js` + `assets/style.css`），打包只在外层套壳，
不改动任何游戏逻辑。两个产物共用 `package.json` 的 `version`（当前 `1.0.0`）。

## 1. 电脑端：Windows 便携 exe

```bash
npm install
npm run build        # 先生成最新的 assets/
npm run dist:win     # electron-builder -> release/desktop/CubeAtelier-<version>-win-x64-portable.exe
```

- 外壳：`electron/main.cjs`（Electron 38.8.6，单窗口、无菜单、F11 全屏，只加载 `app.asar` 内的 `index.html`）。
- 打包配置写在 `package.json` 的 `build` 字段（`productName: CubeAtelier`，目标 `portable`，x64）。
- 产物是**单文件绿色版**：双击后自解压到 `%TEMP%` 并运行，不写注册表、无需管理员权限、无需安装。
- 图标：`build/icon.png`（512×512，由 `build/icon.html` 渲染）。
- 国内网络可加镜像环境变量：
  `ELECTRON_MIRROR=https://registry.npmmirror.com/-/binary/electron/`
  `ELECTRON_BUILDER_BINARIES_MIRROR=https://registry.npmmirror.com/-/binary/electron-builder-binaries/`
- 未配置代码签名证书，exe 为未签名状态（SmartScreen 可能提示“未知发布者”，选“仍要运行”即可）。

## 2. 安卓端：APK

```bash
npm run build            # 先生成最新的 assets/
npm run dist:android     # 等价于 node packaging/build-android.mjs
```

构建脚本不使用 Gradle / Android Studio，直接调用 JDK + Android build-tools
（`aapt2` → `javac` → `d8` → `jar` 写入 assets/dex → `zipalign` → `apksigner`）。
工具链按以下顺序查找：环境变量 `JAVA_HOME` / `ANDROID_BUILD_TOOLS` / `ANDROID_PLATFORM_JAR`，
未设置时回退到项目内 `.toolchain/`（该目录体积约 1 GB，不随仓库分发，按需下载解压即可）：

| 目录 | 下载地址 | 解压后路径 |
| --- | --- | --- |
| JDK 17 | https://repo.huaweicloud.com/openjdk/17.0.2/openjdk-17.0.2_windows-x64_bin.zip | `.toolchain/jdk/jdk-17.0.2` |
| build-tools 34 | https://dl.google.com/android/repository/build-tools_r34-windows.zip | `.toolchain/build-tools/android-14` |
| platform 34 | https://dl.google.com/android/repository/platform-34-ext7_r03.zip | `.toolchain/platform/android-34` |

- 外壳：`android/java/com/cubeatelier/game/MainActivity.java`，单个全屏 `WebView` 离线加载
  `file:///android_asset/www/index.html`（游戏资源在 APK 内 `assets/www/`，构建时从根目录复制）。
- 清单：`android/AndroidManifest.xml`，包名 `com.cubeatelier.game`，minSdk 24 / targetSdk 34，
  **不申请任何权限**；`configChanges` 覆盖旋转/字体缩放等，避免转屏重载丢进度。
- 资源：`android/res/`（字符串、主题、自适应图标矢量前景/背景 + 各密度 PNG 图标）。
- 签名：脚本不保存任何口令，按以下顺序读取签名配置（**keystore 与口令文件均已加入 `.gitignore`，不要提交**）：
  1. 环境变量：`KEYSTORE_PATH`（签名库路径，默认 `android/keystore/cube-atelier.jks`）、`KS_PASS`（签名库口令，必填）、
     `KEY_ALIAS`（密钥别名，默认 `cubeatelier`）、`KEY_PASS`（密钥口令，未设置时同 `KS_PASS`）。
  2. 本地文件 `android/keystore/key.properties`（不存在时跳过），键名为 `storeFile`、`storePassword`、`keyAlias`、`keyPassword`；
     `storeFile` 的相对路径以该文件所在目录为基准。
  3. 两者都未提供口令时，脚本会报错并提示配置方式；签名库不存在时按上述口令自动生成新的自签名密钥。
  **后续发版请保留同一份 keystore**，否则无法覆盖安装升级；个人自签名密钥请勿用于应用商店正式发布。
  CI（如 GitHub Actions）中请把 keystore 以 Base64 存入 Secrets，在构建步骤还原到临时路径并通过环境变量传入。
- 版本号：`versionName` 取 `package.json` 的 `version`，`versionCode = major*10000 + minor*100 + patch`。
- 输出：`release/android/CubeAtelier-<version>-android.apk`。

## 3. 目录约定

```
index.html, assets/        游戏本体（build.mjs 产出）
electron/                  桌面端主进程 + 窗口图标
android/                   安卓外壳源码（java / res / AndroidManifest；keystore 与 key.properties 不入库）
build/                     打包资源（icon.png / icon.html）与 Android 中间产物（build/android 可删）
packaging/                 build-android.mjs 与本文档
release/desktop/           Windows 最终产物
release/android/           安卓最终产物
```

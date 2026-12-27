#!/usr/bin/env node
// 方寸魔方工坊 · 安卓 APK 离线构建脚本
// 不依赖 Gradle / Android Studio：直接使用 JDK + Android build-tools + platform android.jar
// 用法：先 `npm run build` 生成 assets/game.js 与 assets/style.css，再 `node packaging/build-android.mjs`
//
// 工具链查找顺序：
//   JAVA_HOME                         -> JDK（需含 java / javac / keytool / jar）
//   ANDROID_BUILD_TOOLS               -> build-tools 目录（含 aapt2 / zipalign / lib/d8.jar / lib/apksigner.jar）
//   ANDROID_PLATFORM_JAR              -> android.jar
//   未设置时回退到项目内 .toolchain/ 目录（见 README 的下载地址）。
//
// 签名信息查找顺序：环境变量 > android/keystore/key.properties（本地文件，已忽略，勿提交）
//   KEYSTORE_PATH / storeFile         -> 签名库路径（默认 android/keystore/cube-atelier.jks）
//   KS_PASS       / storePassword     -> 签名库口令（必填）
//   KEY_ALIAS     / keyAlias          -> 密钥别名（默认 cubeatelier）
//   KEY_PASS      / keyPassword       -> 密钥口令（未设置时与签名库口令相同）
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = pkg.version;
const [MAJOR = 1, MINOR = 0, PATCH = 0] = VERSION.split('.').map((x) => parseInt(x, 10) || 0);
const VERSION_CODE = MAJOR * 10000 + MINOR * 100 + PATCH;
const MIN_SDK = 24;
const TARGET_SDK = 34;

const firstExisting = (...candidates) => candidates.find((p) => p && fs.existsSync(p));
const JAVA_HOME = firstExisting(
  process.env.JAVA_HOME,
  path.join(ROOT, '.toolchain/jdk/jdk-17.0.2')
);
if (!JAVA_HOME) throw new Error('找不到 JDK：请设置 JAVA_HOME 或准备 .toolchain/jdk/jdk-17.0.2');
const BUILD_TOOLS = firstExisting(
  process.env.ANDROID_BUILD_TOOLS,
  path.join(ROOT, '.toolchain/build-tools/android-14')
);
if (!BUILD_TOOLS) throw new Error('找不到 Android build-tools：请设置 ANDROID_BUILD_TOOLS');
const ANDROID_JAR = firstExisting(
  process.env.ANDROID_PLATFORM_JAR,
  path.join(ROOT, '.toolchain/platform/android-34/android.jar')
);
if (!ANDROID_JAR) throw new Error('找不到 android.jar：请设置 ANDROID_PLATFORM_JAR');

const exe = (name) => path.join(JAVA_HOME, 'bin', process.platform === 'win32' ? `${name}.exe` : name);
const JAVA = exe('java');
const JAVAC = exe('javac');
const JAR = exe('jar');
const KEYTOOL = exe('keytool');
const AAPT2 = path.join(BUILD_TOOLS, process.platform === 'win32' ? 'aapt2.exe' : 'aapt2');
const ZIPALIGN = path.join(BUILD_TOOLS, process.platform === 'win32' ? 'zipalign.exe' : 'zipalign');
const D8_JAR = path.join(BUILD_TOOLS, 'lib', 'd8.jar');
const APKSIGNER_JAR = path.join(BUILD_TOOLS, 'lib', 'apksigner.jar');
for (const file of [JAVA, JAVAC, JAR, KEYTOOL, AAPT2, ZIPALIGN, D8_JAR, APKSIGNER_JAR, ANDROID_JAR]) {
  if (!fs.existsSync(file)) throw new Error(`工具链缺少文件：${file}`);
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, ...opts });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`命令失败（${res.status}）：${path.basename(cmd)} ${args[0] ?? ''}`);
  return res;
}
function runCapture(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { encoding: 'utf8', cwd: ROOT, ...opts });
  if (res.error) throw res.error;
  if (res.status !== 0) throw new Error(`命令失败（${res.status}）：${path.basename(cmd)} ${args[0] ?? ''}\n${res.stderr || ''}`);
  return res.stdout;
}

/* ---------------- 0. 准备目录与网页资源 ---------------- */
const BUILD = path.join(ROOT, 'build/android');
const ASSETS = path.join(BUILD, 'assets');
const WWW = path.join(ASSETS, 'www');
const OUT_DIR = path.join(ROOT, 'release/android');
const OUT_APK = path.join(OUT_DIR, `CubeAtelier-${VERSION}-android.apk`);

for (const f of ['index.html', 'assets/game.js', 'assets/style.css']) {
  if (!fs.existsSync(path.join(ROOT, f))) {
    throw new Error(`缺少 ${f}：请先执行 npm run build`);
  }
}
fs.rmSync(BUILD, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.copyFileSync(path.join(ROOT, 'index.html'), path.join(WWW, 'index.html'));
for (const f of ['assets/game.js', 'assets/style.css']) {
  fs.mkdirSync(path.join(WWW, 'assets'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), path.join(WWW, f));
}
// 离线游戏不需要 source map / 图标外链；favicon 已内联在 index.html 中
console.log(`[1/7] 资源就绪：www/index.html + assets（版本 ${VERSION} / versionCode ${VERSION_CODE}）`);

/* ---------------- 1. aapt2 compile ---------------- */
const RES_ZIP = path.join(BUILD, 'res.zip');
run(AAPT2, ['compile', '--dir', path.join(ROOT, 'android/res'), '-o', RES_ZIP]);
console.log('[2/7] aapt2 compile 完成');

/* ---------------- 2. aapt2 link（生成 R.java + 基础 APK） ---------------- */
// 注意：不用 aapt2 的 -A 打包 assets —— Windows 版 aapt2 会把条目名写成反斜杠
// （assets/www\index.html），导致安卓端找不到页面。assets 改由下方 jar 以正斜杠写入。
const GEN = path.join(BUILD, 'gen');
const BASE_APK = path.join(BUILD, 'base.apk');
fs.mkdirSync(GEN, { recursive: true });
run(AAPT2, [
  'link',
  '-o', BASE_APK,
  '-I', ANDROID_JAR,
  '--manifest', path.join(ROOT, 'android/AndroidManifest.xml'),
  '--java', GEN,
  '--min-sdk-version', String(MIN_SDK),
  '--target-sdk-version', String(TARGET_SDK),
  '--version-code', String(VERSION_CODE),
  '--version-name', VERSION,
  '--auto-add-overlay',
  RES_ZIP,
]);
console.log('[3/7] aapt2 link 完成（资源 + AndroidManifest）');

/* ---------------- 3. javac ---------------- */
const listJava = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? listJava(p) : d.name.endsWith('.java') ? [p] : [];
  });
const listFiles = (dir, ext) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? listFiles(p, ext) : d.name.endsWith(ext) ? [p] : [];
  });
const SOURCES = [...listJava(path.join(ROOT, 'android/java')), ...listJava(GEN)];
const CLASSES = path.join(BUILD, 'classes');
fs.mkdirSync(CLASSES, { recursive: true });
run(JAVAC, [
  '-J-Duser.language=en',
  '-J-Duser.country=US',
  '-encoding', 'UTF-8',
  '-source', '8',
  '-target', '8',
  '-Xlint:-options',
  '-bootclasspath', ANDROID_JAR,
  '-d', CLASSES,
  ...SOURCES,
]);
console.log(`[4/7] javac 完成（${SOURCES.length} 个源文件）`);

/* ---------------- 4. d8 -> classes.dex ---------------- */
const DEX_DIR = path.join(BUILD, 'dex');
fs.mkdirSync(DEX_DIR, { recursive: true });
run(JAVA, [
  '-Duser.language=en',
  '-Duser.country=US',
  '-cp', D8_JAR,
  'com.android.tools.r8.D8',
  '--release',
  '--min-api', String(MIN_SDK),
  '--lib', ANDROID_JAR,
  '--output', DEX_DIR,
  ...listFiles(CLASSES, '.class'),
]);
const dexFile = path.join(DEX_DIR, 'classes.dex');
if (!fs.existsSync(dexFile)) throw new Error('d8 未生成 classes.dex');
console.log(`[5/7] d8 完成（classes.dex ${(fs.statSync(dexFile).size / 1024).toFixed(1)} KB）`);

/* ---------------- 5. 合并 dex 与 assets（条目名显式使用正斜杠）+ zipalign ---------------- */
const UNALIGNED = path.join(BUILD, 'unaligned.apk');
fs.copyFileSync(BASE_APK, UNALIGNED);
// jar 的 -C dir path 会把 path 原样作为条目名（正斜杠），与 ZIP 规范一致
const assetEntry = (rel) => path.posix.join('assets', rel);
run(JAR, [
  '--update',
  '--file', UNALIGNED,
  '-C', DEX_DIR, 'classes.dex',
  '-C', BUILD, assetEntry('www/index.html'),
  '-C', BUILD, assetEntry('www/assets/game.js'),
  '-C', BUILD, assetEntry('www/assets/style.css'),
]);
const ALIGNED = path.join(BUILD, 'aligned.apk');
run(ZIPALIGN, ['-p', '-f', '4', UNALIGNED, ALIGNED]);
console.log('[6/7] 合并 classes.dex 与 assets 并 zipalign 完成');

/* ---------------- 6. 签名（自签名发布密钥，缺失时自动生成） ---------------- */
// 凭据不写进源码：优先读环境变量，其次读本地 android/keystore/key.properties（已被 .gitignore 忽略）。
const DEFAULT_KEYSTORE = path.join(ROOT, 'android/keystore/cube-atelier.jks');
const KEY_PROPS_FILE = path.join(ROOT, 'android/keystore/key.properties');
const keyProps = {};
if (fs.existsSync(KEY_PROPS_FILE)) {
  for (const line of fs.readFileSync(KEY_PROPS_FILE, 'utf8').split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith('#') || text.startsWith('!')) continue;
    const idx = text.search(/[=:]/);
    if (idx < 0) continue;
    keyProps[text.slice(0, idx).trim()] = text.slice(idx + 1).trim();
  }
}
const firstDefined = (...values) => values.find((v) => v !== undefined && v !== null && v !== '');
const KEYSTORE = process.env.KEYSTORE_PATH
  ? path.resolve(process.env.KEYSTORE_PATH)
  : keyProps.storeFile
    ? path.resolve(path.dirname(KEY_PROPS_FILE), keyProps.storeFile)
    : DEFAULT_KEYSTORE;
const KS_PASS = firstDefined(process.env.KS_PASS, keyProps.storePassword);
if (!KS_PASS) {
  throw new Error(
    '缺少签名口令：请设置环境变量 KS_PASS，或在 android/keystore/key.properties 中写入 storePassword（参见 packaging/README.md）'
  );
}
const KEY_ALIAS = firstDefined(process.env.KEY_ALIAS, keyProps.keyAlias, 'cubeatelier');
const KEY_PASS = firstDefined(process.env.KEY_PASS, keyProps.keyPassword, KS_PASS);
if (!fs.existsSync(KEYSTORE)) {
  fs.mkdirSync(path.dirname(KEYSTORE), { recursive: true });
  console.log('      未找到签名密钥，生成新的自签名密钥（RSA 2048，有效期 10000 天）…');
  run(KEYTOOL, [
    '-J-Duser.language=en',
    '-J-Duser.country=US',
    '-genkeypair', '-v',
    '-keystore', KEYSTORE,
    '-storetype', 'PKCS12',
    '-alias', KEY_ALIAS,
    '-keyalg', 'RSA',
    '-keysize', '2048',
    '-validity', '10000',
    '-storepass', KS_PASS,
    '-keypass', KEY_PASS,
    '-dname', 'CN=Cube Atelier, OU=Games, O=Cube Atelier, L=Shanghai, ST=Shanghai, C=CN',
  ], { stdio: 'pipe' });
}
run(JAVA, [
  '-Duser.language=en',
  '-Duser.country=US',
  '-jar', APKSIGNER_JAR,
  'sign',
  '--ks', KEYSTORE,
  '--ks-type', 'PKCS12',
  '--ks-key-alias', KEY_ALIAS,
  '--ks-pass', `pass:${KS_PASS}`,
  '--key-pass', `pass:${KEY_PASS}`,
  '--min-sdk-version', String(MIN_SDK),
  '--v4-signing-enabled', 'false',
  '--out', OUT_APK,
  ALIGNED,
]);
console.log('[7/7] apksigner 签名完成');

/* ---------------- 7. 校验并输出摘要 ---------------- */
const verify = runCapture(JAVA, ['-Duser.language=en', '-jar', APKSIGNER_JAR, 'verify', '--verbose', '--print-certs', OUT_APK]);
fs.writeFileSync(path.join(BUILD, 'apksigner-verify.txt'), verify);
const badging = runCapture(AAPT2, ['dump', 'badging', OUT_APK]);
fs.writeFileSync(path.join(BUILD, 'badging.txt'), badging);
const pick = (re) => (badging.match(re) || [])[0] || '';
const sizeMB = (fs.statSync(OUT_APK).size / 1024 / 1024).toFixed(2);
console.log('\n================ APK 构建完成 ================');
console.log(`文件      : ${OUT_APK}`);
console.log(`大小      : ${sizeMB} MB`);
console.log(`包名/版本 : ${pick(/package: name='[^']+' versionCode='\d+' versionName='[^']+'/)}`);
console.log(`SDK       : ${pick(/sdkVersion:'\d+'/)}  ${pick(/targetSdkVersion:'\d+'/)}`);
console.log(`应用名    : ${pick(/application-label:'[^']+'/)}`);
console.log(`权限      : ${(badging.match(/uses-permission: name='[^']+'/g) || ['（无）']).join(', ')}`);
console.log(`签名校验  : ${verify.includes('Verifies') ? verify.split('\n')[0].trim() : 'FAILED'}`);

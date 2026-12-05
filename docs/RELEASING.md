# 正式发布与签名

仓库默认产物是未签名测试包。正式发布需要准备证书，并通过 GitHub Actions 或本机环境注入。

## Windows 代码签名

需要一张受信任的 Windows 代码签名证书（PFX）。在 GitHub 仓库 Secrets 中配置：

- `WINDOWS_CSC_LINK`：PFX 文件的 Base64 或可访问地址
- `WINDOWS_CSC_KEY_PASSWORD`：PFX 密码

`release-artifacts` 工作流会调用 electron-builder；检测到 `CSC_LINK` 后会自动签名。

本机构建：

```powershell
$env:CSC_LINK = "C:\certs\yijian.pfx"
$env:CSC_KEY_PASSWORD = "..."
npm run build
npx electron-builder --win nsis
```

没有证书时工作流回退到未签名构建，并明确保留 SmartScreen 警告。

## Android release 签名

生成 release keystore：

```bash
keytool -genkeypair -v -keystore android/release.keystore \
  -alias yijian -keyalg RSA -keysize 2048 -validity 10000
```

在 GitHub Secrets 配置：

- `ANDROID_KEYSTORE_BASE64`：`android/release.keystore` 的 Base64
- `ANDROID_STORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

工作流解码到 `android/release.keystore`，然后执行 `assembleRelease`。`android/app/build.gradle` 会读取：

```text
YIJIAN_RELEASE_KEYSTORE
YIJIAN_RELEASE_STORE_PASSWORD
YIJIAN_RELEASE_KEY_ALIAS
YIJIAN_RELEASE_KEY_PASSWORD
```

缺少这些变量时 release 构建不会签名。

## 开发自签名验证

没有正式证书时，可以用仓库脚本验证签名链路：

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
.\scripts\dev-sign.ps1
```

脚本会生成 `CN=Yijian Dev Signing` 自签名证书，签名当前版本的 Setup 和 `release/win-unpacked/*.exe`。

- 签名后 `Get-AuthenticodeSignature` 会显示 signer
- 状态通常是 `UnknownError`，因为根证书不受信任
- 不要把自签名包当作正式发布；正式发布必须换成 CA 证书

## Android 开发 release 签名验证

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
.\scripts\dev-android-release.ps1
```

脚本会：

- 在 `.cache/dev-release.keystore` 生成开发 release keystore
- 设置 `YIJIAN_RELEASE_*` 环境变量
- 执行 `gradlew assembleRelease`
- 用 `apksigner` 验证证书

验证通过后会打印 `CN=Yijian Dev Release` 和证书 SHA-256。这个 APK 仅用于验证签名链路，正式发布必须替换为用户自己的 release keystore。

## 发布检查清单

- [ ] `npm test` 通过
- [ ] Windows 安装包已签名，`Get-AuthenticodeSignature` 状态 Valid
- [ ] Android APK/AAB 使用 release keystore 签名
- [ ] 生成 SHA256SUMS
- [ ] GitHub Release 附带 Setup / APK / checksums
- [ ] 设置里的更新检查能找到对应 Setup 资产

## 上传更新包

更新下载会筛选 `Yijian-*-Setup.exe`，并只信任 GitHub / GitHubusercontent HTTPS 地址。发布时必须把 Setup 和 checksums 一起上传，否则设置里的「下载更新」不会出现。

# 在新电脑继续开发

网站代码、后台接口和构建脚本保存在同一个 Git 仓库。正式文章、草稿、上传媒体、账号和环境文件独立存放。

## Windows 本地启动

安装 Git、Node.js 24 和 Python 3.12 后，在新目录运行以下命令。

```powershell
git clone https://github.com/Xuxu0927/xuhu-online.git
Set-Location xuhu-online
py -3.12 -m venv .venv-local
.\.venv-local\Scripts\python.exe -m pip install -r my-blog-manager\requirements.txt
npm.cmd --prefix XHBlogs ci
.\Start-Local.bat
```

首次运行按启动器提示创建本机管理员。默认地址是 http://localhost:18082/admin ，端口被占用时以启动器提示为准。双击 Stop-Local.bat 结束本机服务。

开发时可使用自带样例。若需还原正式内容，先核验备份校验和，在全新目录中只还原 `runtime/content`。每日备份还包含凭据和环境文件，勿把整包解压到项目或上传 Git。切换电脑前提交并推送，再在另一台机器上用 `git pull --ff-only` 更新。

## 正式发布

日常写作直接使用 [线上后台](https://xuhu.online/admin)。新电脑部署前需要单独配置服务器授权，核验主机指纹，并按 scripts/deploy-cloud.py 的参数指定私钥和已验证的 known_hosts 文件。请勿把凭据放进工作区。

完成测试与本地验证后，再用 Deploy-Cloud.bat 发布程序。它默认使用本机编译结果。部署会备份云端数据，验证候选镜像，再切换服务。看到 Verified release 后核对文章、搜索、后台及媒体。避免两台机器同时部署。

[写作、专栏和阅读功能](reading-and-publishing.md)

# Unraid Monitor Pro

Sun-Panel 2 免费微应用，搭配同机运行的 Unraid 7 采集器。无内购，无遥测。第三方项目，与 Unraid 官方无隶属关系。

[下载微应用 ZIP](https://github.com/1592554701/sun-panel-unraid-monitor/raw/refs/heads/main/nixx-unraid-2.4.0.zip) · [下载含采集器的仓库](https://github.com/1592554701/sun-panel-unraid-monitor/archive/refs/heads/main.zip) · [反馈问题](https://github.com/1592554701/sun-panel-unraid-monitor/issues)

![三种卡片布局，模拟数据](demo0.png)

## 先确认环境

- 面板和采集器运行在同一台 Unraid 7 主机。要求面板容器可访问默认 Docker 网桥 172.17.0.1 的 39176 端口。商城版只允许该地址。如果网桥不同或端口已占用，请勿直接安装。
- 确认 Docker 镜像、面板配置和安装目录均在缓存池，appdata 不会被迁移至阵列。运行容器、下载镜像和管理页面本身都可能触发其他 I/O。项目无法约束其他软件的硬盘访问。
- 需要管理员在 Unraid 终端部署一次采集器。请先检查脚本。只在受信任的本机网桥内使用 HTTP，禁止转发到公网。无需开放主机管理端口，无需提供 root 密码或 OpenAPI 凭据。

## 在线镜像安装（Unraid Docker 页面，amd64）

[GHCR 镜像](https://github.com/users/1592554701/packages/container/package/unraid-monitor-pro) · [Unraid 模板](collector/nixx-unraid.xml)

在线镜像和下方本地编译方式二选一。两者使用相同端口。镜像为 ghcr.io/1592554701/unraid-monitor-pro:latest。仅在 main 上采集器源码或构建流程变更时发布，另保留提交 SHA 标签。Sun-Panel 卡片独立更新。

1. 在缓存池中准备密钥。已安装用户保留原 key。新装可在管理员终端执行以下命令，按实际池名替换 cache。

```bash
umask 077
mkdir -p /mnt/cache/appdata/nixx-unraid
cd /mnt/cache/appdata/nixx-unraid || exit 1
chmod 700 .
test -e key || openssl rand -hex 32 > key
chown root:65534 key
chmod 440 key
docker pull ghcr.io/1592554701/unraid-monitor-pro:latest
```

2. 将模板文件保存为 /boot/config/plugins/dockerMan/templates-user/my-nixx-unraid.xml。若存在同名模板先备份。核对模板的 Key file 指向上一步的绝对文件路径，设置正确的 IFACE。密钥内容留在缓存池，不写入 XML。
3. 原先用本地镜像的用户先停止并重命名旧容器以便回滚。进入 Docker → 添加容器，选择用户模板 nixx-unraid，应用后检查连接。新容器正常后移除已停用的旧容器，保留密钥。
4. 后续使用 Docker 页面检查更新并手动应用。更新会重建容器，内存统计清零。需要回退时可将镜像标签换成旧提交的完整 SHA。通过 Docker 页面管理的容器也请在该页面卸载。

## 安装采集器（本地编译）

下载仓库，解压后将 collector 目录内的main.go、install.sh、uninstall.sh复制到专用目录 /mnt/缓存池名/appdata/nixx-unraid/。以下示例的池名是 cache，按实际修改。不要使用 /mnt/user 或阵列盘路径。目录和文件应仅由管理员控制。

```bash
cd /mnt/cache/appdata/nixx-unraid || exit 1
docker network inspect bridge --format '{{json .IPAM.Config}}'
ss -lnt | grep ':39176 '
```

确认网桥地址正确且端口空闲。下列步骤在本地编译 Go 程序，创建本地镜像，并启动名为 nixx-unraid 的容器。如果已有本项目同名容器，重装将替换该容器并清空内存统计。安装脚本将专用目录权限设为 700。

```bash
docker pull golang:1.26-alpine
bash install.sh
docker ps --filter name=nixx-unraid
cat key
```

最后一行仅在自己的终端查看随机生成的 64 位密钥。请勿分享密钥、截图或提交 key 文件。网卡默认 br0，可用 IFACE=eth0 bash install.sh 修改。默认关闭容器统计，FULL=1 bash install.sh 可选启用活动 cgroup 计数，未挂载 Docker 控制套接字。重启策略为 unless-stopped。

## 添加微应用

1. 在 Sun-Panel 微应用管理中本地安装 nixx-unraid-2.4.0.zip，仅上传该安装包，不上传仓库压缩包。应用 ID 为 nixx-unraid。
2. 在目标分组中添加小部件，右键打开「小部件配置」。填入采集器密钥，管理页网址选填。先测试连接，再保存。密钥存入平台用户私有数据节点，后续通过网络代理模板引用。
3. 右键「编辑」可选 1×1、1×2、2×1、2×2、2×4、4×4 和单行通栏。点卡片看详情，点盘号展开状态。管理页链接只在填写地址后出现。

![实时概览，模拟数据](demo1.png)

## 数据边界与排查

- 采集器以非特权用户运行，使用主机网络、只读根文件系统和只读挂载。读取 /proc 计数器、CPU 传感器、主板转速、Unraid 版本及 /var/local/emhttp 下的 disks.ini、var.ini。不会发出 SMART、盘符探测或阵列文件扫描命令。仅缓存文件的时间戳可用于判断新旧。
- 每 5 秒更新系统数据，每 30 秒读取阵列缓存及本机 apcupsd（127.0.0.1:3551）。不写入历史文件，容器禁用日志。切换到其他标签页后停止前端轮询。最长 24 小时曲线每分钟取样，硬盘时间轴以半分钟计，短暂状态切换可能漏记。每日流量及唤醒按北京时间统计，重启清零。
- 2.4.0 请先更新采集器，再升级卡片。CPU 温度支持 Intel coretemp、AMD k10temp、k8temp、zenpower 等，优先读取封装温度或 Tdie。风扇通过 Linux hwmon 的 fan*_input 自动发现，读取已加载驱动提供的通道和标签。排除常见存储设备路径。主卡默认优先有转速且带 CPU 标签的通道，再选有转速的 FAN2 或其他运行通道。右键小部件配置可指定通道，初次配置可先测试连接再选择。详情可展开零转速通道。兼容性取决于主板驱动和容器可见性，接口用途由主板接线决定。零转速可能表示未接入。无传感器时显示横线。UPS、电量及磁盘温度取决于主机已有数据。蓝灯为休眠，绿灯为运行，过期数据应以管理页面为准。
- 连接失败时检查容器状态、网桥、密钥和端口。未授权请求返回 404。报错时请只提供脱敏的版本、现象和复现步骤。卸载时在专用目录执行 bash uninstall.sh，另从面板移除微应用。源码和密钥保留在原目录。

## 构建

使用 Node.js 22 或更高版本。在仓库根目录执行 npm ci 和 npm run build，再将 dist 内的 app.json、main.js、icon.svg 直接压缩为 ZIP，根目录不含 dist 文件夹。构建脚本关闭 SDK 的可选语言文件下载，并检查禁止使用的浏览器接口。依赖许可见 THIRD_PARTY.txt。

已提供的 ZIP 的 SHA-256 为 02d9cc7bd57489eaac90c9659a8f588f439b03d540b3694eb15e806c30cd7ce9。

[Sun-Panel 平台 API](https://doc.sun-panel.top/zh_cn/micro_app_dev/api.html) · [打包说明](https://doc.sun-panel.top/zh_cn/micro_app_dev/publish.html)

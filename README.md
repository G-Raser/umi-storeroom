# Umi Storeroom

**中文** · [English](README_EN.md)

一个用于管理现实物品的小型个人储藏间：提供 Web 界面、SQLite 持久化，以及可供助手和自动化调用的 MCP 接口。

Umi Storeroom 面向日常家庭规模的库存管理，可以记录食物、药品、日用品和其他物品，并支持多个现实地点和多个收纳位置。它会记录数量、建议食用日期 / 有效期、低库存阈值、定期盘点、便签，以及可选的物品照片。

## 包含什么

- 适合桌面和手机的深色库存界面，支持图标格与紧凑文字列表
- 多地点 + 每个地点下独立收纳位置的数据模型
- SQLite canonical state 与乐观 revision 冲突检查
- 有效期、建议食用日期、低库存和超期盘点提醒
- Web 界面中的 JSON 备份 / 导入
- 数据库外独立保存的物品照片
- 图标模式两行物品名，文字模式全宽列表
- 中英文关键词自动匹配物品图标，也可以手动覆盖
- 独立 MCP server，提供读取和语义化修改工具
- MCP 支持独立便签的查看、添加、修改和删除，也可以把便签关联到某个库存物品
- MCP 修改使用内存测试数据，自动测试不会触碰真实库存

## 快速开始

需要 Python 3.11+。

```bash
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python app.py
```

然后打开 `http://127.0.0.1:8765/`。

运行时数据默认保存在已被 gitignore 的 `instance/` 目录。

## MCP

先启动 Web 应用，再运行：

```bash
python storeroom_mcp.py --port 18768
```

MCP server 会连接 Web 应用的 canonical state API。默认地址为 `http://127.0.0.1:8765`，可以通过 `STOREROOM_APP_URL` 修改。

标准 `/mcp` endpoint 可通过 `STOREROOM_MCP_AUTH_TOKEN` 或 `STOREROOM_MCP_AUTH_TOKEN_FILE` 配置 bearer token。对于不能发送 Authorization header 的客户端，也可以配置 `STOREROOM_PATH_SECRET` 启用独立 secret-path endpoint。不要在缺少认证反向代理和传输加密的情况下把这些 endpoint 暴露到公网。

## 数据模型

**site** 表示现实中的顶层地点，例如当前住处、另一处住所或短期住宿地点。**place** 表示 site 内真实存在的收纳位置，例如冰箱、储物柜或药品收纳处。物品类别与物理位置分开：食物、药品、日用品和其他物品可以共用同一个真实收纳位置，再通过 type 筛选。

旧版的 `daily` / daily-supplies place 会自动迁移到 pantry，避免把“物品类别”重复建模成一个虚构位置。

写入使用整数 revision。浏览器和 MCP 同时修改时，过期 revision 会被拒绝；MCP adapter 会重新读取最新状态并重放语义操作，而不是用旧快照覆盖较新的数据。

## 照片与识别

项目包含照片上传、本地缩略图和原图存储。自动识别属于可选能力，可以另外接入；本公开仓库不捆绑外部识别服务。即使没有识别服务，照片仍可正常保存，所有字段也可以手动填写。

## 配置

请参考 `.env.example`。嵌入或测试时，也可以通过 Flask config 设置运行时路径。

## 隐私

库存数据可能透露药品、饮食、住所和生活规律。运行时数据库、照片、token、secret 和本地环境文件都已被 gitignore。更多内容见 [SECURITY.md](SECURITY.md)。

## 第三方素材

内置物品图标符号来自 Microsoft Fluent UI Emoji 的 High Contrast 风格，遵循 MIT License。署名和上游许可证保存在 `THIRD_PARTY_LICENSES/`。

## License

MIT。见 [LICENSE](LICENSE)。

#!/usr/bin/env node
/* eslint-disable */
/**
 * 飞书文档自动导入脚本
 *
 * 功能：把项目里的 LAUNDRY_EMPIRE_LOGIC.md 自动上传并生成飞书云文档
 * 流程：获取 tenant_access_token → 上传 .md 到 Drive → 调用 import 转成 Docx 文档
 *
 * 用法：
 *   1. 在飞书开放平台创建「自建应用」，开通以下权限（都在"权限管理"里搜索）：
 *        - drive:drive:readonly              （查看云空间）
 *        - drive:drive:write                 （编辑云空间）
 *        - docx:document:create              （新建文档）
 *        - docx:document:readonly            （查看文档内容）
 *   2. 应用发布到企业可用（或设为"企业自建应用，所有成员可使用"）
 *   3. 把 App ID 和 App Secret 填到 .env 里（复制 .env.example → .env）
 *   4. 安装脚本依赖（只需一次）：
 *        npm install axios dotenv form-data --no-save
 *   5. 运行：
 *        npm run feishu:doc
 *
 *   6. 终端会输出最终文档链接
 */

const fs = require("fs");
const path = require("path");
const axios = require("axios");
require("dotenv").config();

const APP_ID = process.env.FEISHU_APP_ID;
const APP_SECRET = process.env.FEISHU_APP_SECRET;
const MARKDOWN_PATH = process.env.MARKDOWN_PATH || path.resolve(__dirname, "..", "LAUNDRY_EMPIRE_LOGIC.md");
const FOLDER_TOKEN = process.env.FEISHU_FOLDER_TOKEN || ""; // 可选：指定目标文件夹 token（以 fldcn 开头）
const DOC_TITLE = process.env.DOC_TITLE || "洗衣帝国 · 底层逻辑白皮书";

// ============== 工具函数 ==============
function checkEnv() {
  if (!APP_ID || !APP_SECRET) {
    console.error("❌ 请先配置 .env 文件：FEISHU_APP_ID 和 FEISHU_APP_SECRET");
    console.error("   参考 .env.example。");
    process.exit(1);
  }
  if (!fs.existsSync(MARKDOWN_PATH)) {
    console.error(`❌ 找不到 Markdown 文件：${MARKDOWN_PATH}`);
    process.exit(1);
  }
}

async function getTenantAccessToken() {
  const { data } = await axios.post(
    "https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal",
    { app_id: APP_ID, app_secret: APP_SECRET },
    { headers: { "Content-Type": "application/json; charset=utf-8" } }
  );
  if (data.code !== 0) throw new Error(`获取 tenant_access_token 失败：${data.msg}`);
  return data.tenant_access_token;
}

/**
 * 分块/单块上传文件到 Drive
 * 文件 ≤ 20MB 直接走 upload_all（本项目 md 几 KB，肯定够）
 */
async function uploadMdToDrive(token) {
  const fileName = path.basename(MARKDOWN_PATH);
  const fileSize = fs.statSync(MARKDOWN_PATH).size;
  const fileStream = fs.createReadStream(MARKDOWN_PATH);

  // 构造 multipart/form-data
  const FormData = require("form-data");
  const form = new FormData();
  form.append("file_name", fileName);
  form.append("parent_type", "explorer"); // 上传到"我的空间"根目录
  if (FOLDER_TOKEN) form.append("parent_node", FOLDER_TOKEN); // 可选：指定文件夹
  form.append("size", String(fileSize));
  form.append("file", fileStream, { filename: fileName });

  const url = "https://open.feishu.cn/open-apis/drive/v1/files/upload_all";
  const { data } = await axios.post(url, form, {
    headers: {
      ...form.getHeaders(),
      Authorization: `Bearer ${token}`,
    },
    maxBodyLength: Infinity,
  });
  if (data.code !== 0) throw new Error(`上传文件失败：${JSON.stringify(data)}`);
  return data.data.file_token; // 返回 Drive 文件 token（filecn_ 开头）
}

/**
 * 把 Drive 里的 md 文件转成飞书 Docx 文档
 * 返回 document_id（docxcn_ 开头）
 */
async function importToDocx(token, fileToken) {
  const body = {
    file_extension: "md",
    file_token: fileToken,
    document_type: "docx",
    title: DOC_TITLE,
  };
  const url = "https://open.feishu.cn/open-apis/drive/v1/files/import";
  const { data } = await axios.post(url, body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      Authorization: `Bearer ${token}`,
    },
  });
  if (data.code !== 0) throw new Error(`导入 Docx 失败：${JSON.stringify(data)}`);
  return data.data;
}

/**
 * 用 document_id 生成可访问链接
 */
async function getDocShareUrl(token, documentId) {
  try {
    const url = `https://open.feishu.cn/open-apis/docx/v1/documents/${documentId}`;
    const { data } = await axios.get(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (data.code === 0 && data.data.document) {
      const revisionId = data.data.document.revision_id || 1;
      return `https://feishu.cn/docx/${documentId}`;
    }
  } catch (e) {
    // 失败就 fallback 到拼接链接
  }
  return `https://feishu.cn/docx/${documentId}`;
}

// ============== 主流程 ==============
async function main() {
  checkEnv();
  console.log("===========================================");
  console.log("🚀 飞书文档导入脚本启动");
  console.log(`📄 源文件：${MARKDOWN_PATH}`);
  console.log(`📝 文档标题：${DOC_TITLE}`);
  console.log("===========================================\n");

  try {
    console.log("[1/4] 获取 tenant_access_token ...");
    const token = await getTenantAccessToken();
    console.log("      ✅ 成功\n");

    console.log("[2/4] 上传 Markdown 文件到飞书云空间 ...");
    const fileToken = await uploadMdToDrive(token);
    console.log(`      ✅ file_token = ${fileToken}\n`);

    console.log("[3/4] 转换为飞书 Docx 文档 ...");
    const importResult = await importToDocx(token, fileToken);
    const documentId = importResult.document_id;
    const jobStatus = importResult.job_status || importResult.JobStatus || undefined;
    console.log(`      ✅ document_id = ${documentId}`);
    if (jobStatus !== undefined) console.log(`      任务状态 job_status = ${jobStatus}`);
    console.log("");

    console.log("[4/4] 生成分享链接 ...");
    const shareUrl = await getDocShareUrl(token, documentId);
    console.log(`      ✅ 文档链接：${shareUrl}\n`);

    console.log("===========================================");
    console.log("🎉 导入成功！把下面的链接分享给同事吧：\n");
    console.log(`    ${shareUrl}\n`);
    console.log("💡 小贴士：");
    console.log("   · 第一次生成的文档默认只有你自己能看，在飞书里点右上角「分享」改为「企业内可查看」即可全员访问");
    console.log(`   · 源文件已保留在 Drive 里（${fileToken}），不需要可手动删除`);
    console.log("===========================================");
  } catch (err) {
    console.error("\n❌ 脚本执行失败：\n");
    console.error(err.message || err);
    if (err.response && err.response.data) {
      console.error("\n飞书返回详情：", JSON.stringify(err.response.data, null, 2));
    }
    process.exit(1);
  }
}

main();

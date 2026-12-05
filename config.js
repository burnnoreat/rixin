/* 同步配置。网站托管在 GitHub Pages；学习记录同步到你自己的一个 GitHub 私有仓库。
   这里只有仓库名（公开信息），没有令牌：令牌由你在「我的 → 同步」里填，只存在本机浏览器。 */
export const sync = {
  owner: "burnnoreat", // 你的 GitHub 用户名，部署时填好；留空则在同步面板里手填
  repo: "rixin-sync",
  file: "progress.json",
  branch: "main",
  siteRepo: "rixin", // 公开的网站仓库（Pages 源）
};

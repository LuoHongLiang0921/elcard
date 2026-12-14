const [major, minor] = process.versions.node.split('.').map(Number);
const ok =
  (major === 20 && minor >= 19) ||
  (major === 22 && minor >= 12) ||
  major >= 23;

if (!ok) {
  console.error(`当前 Node.js 版本：${process.versions.node}`);
  console.error('需要 Node.js 20.19+ 或 22.12+（推荐 22 LTS）。');
  process.exit(1);
}

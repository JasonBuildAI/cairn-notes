import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const docsRoot = path.join(root, 'src/content/docs');
const publicRoot = path.join(root, 'public');
const base = '/cairn-notes';
const errors = [];

const privatePatterns = [
	['个人 Windows 目录', /D:\\UserFolders\\/i],
	['个人 Windows 用户目录', /C:\\Users\\Jason\\/i],
	['个人开发目录', /D:\\App\\AgentProjects\\/i],
	['SSH 私钥', /BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY/],
	['GitHub Token', /gh[pousr]_[A-Za-z0-9]{20,}/],
	['OpenAI API Key', /sk-[A-Za-z0-9_-]{20,}/],
	['AWS Access Key', /AKIA[0-9A-Z]{16}/],
];

if (!fs.existsSync(docsRoot)) {
	console.error('找不到 src/content/docs。');
	process.exit(1);
}

function walk(directory, visit) {
	for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
		if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.astro') continue;
		const fullPath = path.join(directory, entry.name);
		if (entry.isDirectory()) walk(fullPath, visit);
		else visit(fullPath);
	}
}

const pages = new Set(['/']);
const markdownFiles = [];
function collectDocs(directory, relDir = '') {
	for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
		if (entry.isDirectory()) {
			collectDocs(path.join(directory, entry.name), relDir ? `${relDir}/${entry.name}` : entry.name);
			continue;
		}
		if (!entry.isFile() || !/\.mdx?$/.test(entry.name)) continue;
		const file = path.join(directory, entry.name);
		markdownFiles.push(file);
		const slug = entry.name.replace(/\.mdx?$/, '');
		if (slug === '404') continue;
		const full = relDir ? `${relDir}/${slug}` : slug;
		if (slug === 'index') {
			pages.add(relDir ? `/${relDir}/` : '/');
		} else {
			pages.add(`/${full}/`);
		}
	}
}
collectDocs(docsRoot);

walk(root, (file) => {
	if (/\.(zip|tar|tgz|gz|7z|rar)$/i.test(file)) {
		errors.push(`仓库里不应出现压缩包：${path.relative(root, file)}`);
	}
	if (!/\.(md|mdx|txt|json|mjs|js|yml|yaml|css)$/i.test(file)) return;
	const text = fs.readFileSync(file, 'utf8');
	for (const [label, pattern] of privatePatterns) {
		if (pattern.test(text)) errors.push(`${path.relative(root, file)} 含有${label}`);
	}
});

let imageRefs = 0;
for (const file of markdownFiles) {
	const relative = path.relative(root, file).replaceAll(path.sep, '/');
	const text = fs.readFileSync(file, 'utf8');
	if (text.includes('\uFFFD')) errors.push(`${relative} 有乱码替换字符`);
	if (!/^---\r?\n[\s\S]*?\btitle:/.test(text)) errors.push(`${relative} 缺少 title`);

	const images = [...text.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map((match) => match[1]);
	for (const target of images) {
		imageRefs += 1;
		if (!target.startsWith(`${base}/images/`)) {
			errors.push(`${relative} 的图片不是本地路径：${target}`);
			continue;
		}
		const filePath = path.join(publicRoot, target.slice(base.length + 1));
		if (!fs.existsSync(filePath)) errors.push(`${relative} 引用的图片不存在：${target}`);
	}

	const links = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]);
	for (const target of links) {
		if (/^(https?:|mailto:|tel:|#)/.test(target)) continue;
		if (!target.startsWith(base)) {
			errors.push(`${relative} 的内链没有带 base：${target}`);
			continue;
		}
		const pathname = target.slice(base.length).split('#')[0].split('?')[0];
		if (/\.(webp|png|jpg|jpeg|svg|pdf)$/i.test(pathname)) {
			if (!fs.existsSync(path.join(publicRoot, pathname.slice(1)))) {
				errors.push(`${relative} 引用的文件不存在：${target}`);
			}
			continue;
		}
		if (!pages.has(pathname || '/')) errors.push(`${relative} 的内链找不到页面：${target}`);
	}
}

if (errors.length > 0) {
	for (const error of errors) console.error(`- ${error}`);
	console.error(`\n内容检查失败：${errors.length} 个问题。`);
	process.exit(1);
}

console.log(`内容检查通过：${markdownFiles.length} 个页面，${imageRefs} 处本地图片引用。`);

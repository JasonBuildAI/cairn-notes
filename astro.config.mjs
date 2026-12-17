// @ts-check
import { defineConfig } from 'astro/config';
import starlight from '@astrojs/starlight';
import sitemap from '@astrojs/sitemap';

const site = 'https://jasonbuildai.github.io';
const base = '/cairn-notes';

export default defineConfig({
	site,
	base,
	trailingSlash: 'always',
	redirects: {
		'/': '/cairn-notes/agent-harness-runtime/',
	},
	integrations: [
		starlight({
			title: 'Cairn Notes',
			description: '我的个人学习网站：分享 Agent Harness、Runtime 与相关工程实践的学习笔记。',
			logo: {
				src: './src/assets/cairn-mark.svg',
				alt: 'Cairn Notes',
				replacesTitle: false,
			},
			favicon: '/favicon.svg',
			locales: {
				root: { label: '简体中文', lang: 'zh-CN' },
			},
			social: [
				{
					icon: 'github',
					label: 'GitHub',
					href: 'https://github.com/JasonBuildAI',
				},
			],
			customCss: ['./src/styles/custom.css'],
			tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 3 },
			head: [
				{ tag: 'meta', attrs: { name: 'theme-color', content: '#1a1816' } },
				{ tag: 'meta', attrs: { name: 'copyright', content: 'Cairn Notes · 个人学习分享，请勿商业化' } },
				{ tag: 'meta', attrs: { property: 'og:image', content: `${site}${base}/og-image.png` } },
				{ tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
				{ tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
				{ tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
				{ tag: 'link', attrs: { rel: 'manifest', href: `${base}/site.webmanifest` } },
				{ tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${base}/apple-touch-icon.png` } },
				{ tag: 'script', attrs: { src: `${base}/image-zoom.js`, defer: true } },
			],
			sidebar: [
				{
					label: 'Pi 架构设计',
					items: [
						{ label: '一文读懂 Pi 架构设计', slug: 'pi-architecture' },
						{ label: '2. Coding Agent 整体架构', slug: 'pi-architecture/02-coding-agent' },
						{ label: '3. pi-agent-core 包详解', slug: 'pi-architecture/03-agent-core' },
						{ label: '4. pi-coding-agent 包详解', slug: 'pi-architecture/04-coding-agent' },
						{ label: '5. AgentSession 详解', slug: 'pi-architecture/05-agentsession' },
						{ label: '6. 配套能力包', slug: 'pi-architecture/06-capability-packages' },
						{ label: '7. Coding Agent Harness 总结', slug: 'pi-architecture/07-coding-agent-harness-summary' },
						{ label: '8. Durable Harness', slug: 'pi-architecture/08-durable-harness' },
						{ label: '9. Evals 评测体系', slug: 'pi-architecture/09-evals' },
						{ label: '10. 全文总结', slug: 'pi-architecture/10-summary' },
					],
				},
				{
					label: '文章',
					items: [
						{ label: '一文讲清楚三者关系', slug: 'agent-harness-runtime' },
						{ label: '从 0 到 100 学习 Agent Harness', slug: 'learning-agent-harness' },
						{ label: 'FreeHand 极简 Harness 拆解', slug: 'freehand-harness' },
						{ label: '从 RPA 到 Skydive', slug: 'rpa-to-skydive' },
					],
				},
			],
		}),
		sitemap(),
	],
});

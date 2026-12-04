#!/usr/bin/env node
/* Evanssion static site generator.
   Content lives in src/content.json (extracted from the reviewed content draft).
   node build.js          -> dist/ with relative links ending in index.html (opens from disk)
   node build.js --prod   -> dist/ with clean root-absolute URLs for hosting */
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');

const PROD = process.argv.includes('--prod');
const ORIGIN = 'https://www.evanssion.com';
const PORTAL_URL = 'https://partners.evanssion.com'; // partner login app
const LINKEDIN = 'https://www.linkedin.com/company/evanssion/';
const LI_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true" focusable="false"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>';
const MAPS = 'https://maps.app.goo.gl/4DN5GKFSHXBSQBLT7';
const ADDRESS = '201, Techno Hub 2, Dubai Silicon Oasis, Dubai, UAE';
const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');
const data = JSON.parse(fs.readFileSync(path.join(SRC, 'content.json'), 'utf8'));
const warn = [];

/* ------------------------------------------------------------------ tokens */
const LIGHT = {
  bg: '#FFFFFF', alt: '#F5F5F7', 'bg-elev': '#FFFFFF', fg: '#1D1D1F', 'fg-2': '#5F5F66',
  accent: '#BF3F0A', 'accent-fg': '#FFFFFF', line: '#8A8A90', hair: 'rgba(0,0,0,.10)', fill: '#E8E8ED',
  shadow: '0 8px 30px rgba(0,0,0,.12)',
};
const DARK = {
  bg: '#0A0B0E', alt: '#14161B', 'bg-elev': '#1B1E24', fg: '#F5F5F7', 'fg-2': '#A6A8AF',
  accent: '#FF8A4C', 'accent-fg': '#1A0A02', line: '#7C7F88', hair: 'rgba(255,255,255,.12)', fill: '#262A31',
  shadow: '0 8px 30px rgba(0,0,0,.6)',
};
const decl = (t) => Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(';');
const TOKENS = `:root{${decl(LIGHT)};color-scheme:light}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${decl(DARK)};color-scheme:dark}}
:root[data-theme="dark"]{${decl(DARK)};color-scheme:dark}
:root[data-theme="light"]{${decl(LIGHT)};color-scheme:light}`;

/* ------------------------------------------------------------------ page model */
const slugOf = (u) => u.split('/').filter(Boolean).pop();
const pages = [];
for (const d of data) {
  if (['38', '42'].includes(String(d.n))) continue;
  if (d.n === 41) continue; // handled below
  pages.push({ n: d.n, name: d.name, spec: d.spec, sections: d.sections, URL: d.spec.URL });
}
const errData = data.find((d) => d.n === 41);
pages.push({ n: 41, name: 'Page not found', URL: '/404.html', noindex: true, sections: [], spec: { URL: '/404.html', 'Page type': 'Utility 404', 'Title tag': 'Page not found | Evanssion', 'Meta description': 'This page could not be found.', H1: 'We could not find that page', 'Primary CTA': 'Go to home' } });
pages.push({ n: 41.5, name: 'Thank you', URL: '/thank-you/', noindex: true, sections: [], spec: { URL: '/thank-you/', 'Page type': 'Utility confirmation', 'Title tag': 'Thank you | Evanssion', 'Meta description': 'Thank you for contacting Evanssion.', H1: 'Thank you, we have your message', 'Primary CTA': 'Go to home' } });

const byUrl = {};
const vendors = [], solutions = [], regions = [];
for (const p of pages) {
  byUrl[p.URL] = p;
  if (/^\/vendors\/[^/]+\/$/.test(p.URL) && p.URL !== '/vendors/become-a-vendor/') vendors.push(p);
  if (/^\/solutions\/[^/]+\/$/.test(p.URL)) solutions.push(p);
  if (/^\/regions\/[^/]+\/$/.test(p.URL)) regions.push(p);
}
const vendorByName = Object.fromEntries(vendors.map((v) => [v.name.toLowerCase(), v]));
const solutionByName = (n) => solutions.find((s) => s.name.toLowerCase().startsWith(n.toLowerCase().replace(/\.$/, '')));

/* vendor metadata from the vendors hub and solutions hub tables */
const hubV = pages.find((p) => p.URL === '/vendors/');
const vendorMeta = {};
for (const sec of hubV.sections) for (const b of sec.blocks) if (b.t === 'table') for (const r of b.rows) vendorMeta[r[0].toLowerCase()] = { group: sec.title, what: r[1] };
const hubS = pages.find((p) => p.URL === '/solutions/');
const solRows = hubS.sections.flatMap((s) => s.blocks).filter((b) => b.t === 'table')[0].rows;
const vendorSolutions = {};
for (const [sol, , vs] of solRows) for (const v of vs.split(',').map((x) => x.trim())) (vendorSolutions[v.toLowerCase()] ||= []).push(sol);

/* glossary terms */
const glossary = pages.find((p) => p.URL === '/insights/glossary/');
const termRows = glossary.sections.flatMap((s) => s.blocks).filter((b) => b.t === 'table')[0].rows;
const termSlug = (t) => t.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const TERM_REL = {
  aspm: ['/solutions/vulnerability-management/', '/vendors/defectdojo/'], 'shadow-ai': ['/solutions/ai-security/', '/vendors/witnessai/'],
  'prompt-injection': ['/solutions/ai-security/', '/vendors/witnessai/'], mcp: ['/solutions/ai-security/', '/vendors/backflipt/'],
  a2a: ['/solutions/ai-security/', '/vendors/backflipt/'], 'indicator-of-future-attack': ['/solutions/threat-intelligence/', '/vendors/silent-push/'],
  'software-supply-chain-security': ['/solutions/software-supply-chain-security/', '/vendors/reversinglabs/'], microsegmentation: [],
  'lateral-movement': [], 'security-data-fabric': ['/solutions/security-operations/'],
  'ai-soc': ['/solutions/security-operations/', '/vendors/arambh-labs/'], 'value-added-distributor': ['/partners/', '/vendors/become-a-vendor/'],
};
const terms = termRows.map(([term, def]) => ({ term, def, slug: termSlug(term), URL: `/insights/glossary/${termSlug(term)}/` }));
for (const t of terms) {
  pages.push({ n: 36.1, name: t.term, URL: t.URL, glossTerm: t, sections: [], spec: {
    URL: t.URL, 'Page type': 'Glossary term', 'Title tag': `What is ${t.term.replace(/\s*\(.*\)/, '')}? | Evanssion Glossary`.slice(0, 60),
    'Meta description': t.def.length > 155 ? t.def.slice(0, 152).replace(/\s+\S*$/, '') + '...' : t.def,
    H1: `What is ${t.term.replace(/\s*\(.*\)/, '')}?`, Schema: 'DefinedTerm, BreadcrumbList', 'Primary CTA': 'Explore solutions' } });
  byUrl[t.URL] = pages[pages.length - 1];
}

/* knowledge base: src/knowledgebase/<slug>.md, front matter + markdown body. Newest first. */
const KB_DIR = path.join(SRC, 'knowledgebase');
const kb = [];
if (fs.existsSync(KB_DIR)) {
  for (const f of fs.readdirSync(KB_DIR).filter((x) => x.endsWith('.md'))) {
    const raw = fs.readFileSync(path.join(KB_DIR, f), 'utf8').replace(/\r\n/g, '\n');
    const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!m) throw new Error('Missing front matter: ' + f);
    const a = { slug: f.replace(/\.md$/, ''), body: m[2] };
    for (const line of m[1].split('\n')) { const i = line.indexOf(':'); if (i > 0) a[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
    for (const k of ['title', 'seoTitle', 'date', 'summary', 'description']) if (!a[k]) throw new Error(`${f}: missing "${k}" in front matter`);
    a.words = a.body.split(/\s+/).filter(Boolean).length;
    kb.push(a);
  }
  kb.sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0));
}
if (kb.length) {
  pages.push({ n: 36.2, name: 'Blog Articles', URL: '/insights/knowledgebase/', sections: [], spec: {
    URL: '/insights/knowledgebase/', 'Page type': 'Blog hub', 'Title tag': 'Blog: AI and Cybersecurity Articles | Evanssion',
    'Meta description': 'Articles on AI security, application security, threat modeling and events from Evanssion, for security leaders and partners in the Middle East.',
    H1: 'Blog Articles', Schema: 'CollectionPage, BreadcrumbList', 'Primary CTA': 'Request a briefing' } });
  byUrl['/insights/knowledgebase/'] = pages[pages.length - 1];
  for (const a of kb) {
    const URL = `/insights/knowledgebase/${a.slug}/`;
    pages.push({ n: 36.3, name: a.seoTitle, URL, article: a, ogImage: `/assets/img/kb/${a.slug}.jpg`, sections: [], spec: {
      URL, 'Page type': 'Blog article', 'Title tag': `${a.seoTitle} | Evanssion`, 'Meta description': a.description,
      H1: a.title, Schema: 'Article, BreadcrumbList', 'Primary CTA': 'Request a briefing' } });
    byUrl[URL] = pages[pages.length - 1]; a.URL = URL;
  }
}

/* White paper landing page (the PDF is not hosted here; requests arrive as a lead email and are answered by hand) */
pages.push({ n: 36.4, name: 'White Paper', URL: '/insights/white-paper/', sections: [], spec: {
  URL: '/insights/white-paper/', 'Page type': 'White paper', 'Title tag': 'White Paper: Cost-Intelligent AI Adoption | Evanssion',
  'Meta description': 'A free white paper on controlling enterprise AI cost: a tri-modal strategy, an AI FinOps layer and a 90-day plan. Request your copy.',
  H1: 'Cost-Intelligent AI Adoption', Schema: 'WebPage, BreadcrumbList', 'Primary CTA': 'Request the white paper' } });
byUrl['/insights/white-paper/'] = pages[pages.length - 1];

/* Gallery: photos and captions come from src/gallery/gallery.json, managed with tools/gallery-admin.js. 18 photos a page (3 columns, 6 rows). */
const GAL_PER_PAGE = 18;
const galleryItems = (() => { try { return JSON.parse(fs.readFileSync(path.join(SRC, 'gallery/gallery.json'), 'utf8')); } catch (e) { return []; } })()
  .map((g, i) => ({ ...g, _i: i }))
  .sort((a, b2) => ((b2.date || '') > (a.date || '') ? 1 : (b2.date || '') < (a.date || '') ? -1 : b2._i - a._i));
const galleryPageCount = Math.max(1, Math.ceil(galleryItems.length / GAL_PER_PAGE));
for (let n = 1; n <= galleryPageCount; n++) {
  const URL = n === 1 ? '/gallery/' : `/gallery/page/${n}/`;
  pages.push({ n: 40 + n / 100, name: n === 1 ? 'Gallery' : `Gallery, page ${n}`, URL, galleryPage: n, sections: [], spec: {
    URL, 'Page type': 'Gallery', 'Title tag': n === 1 ? 'Gallery: Partner and Vendor Events | Evanssion' : `Gallery, Page ${n} | Evanssion`,
    'Meta description': 'Photos from Evanssion meetings, briefings and events with partners and vendors across the Middle East.',
    H1: 'Gallery', Schema: 'CollectionPage, BreadcrumbList', 'Primary CTA': 'None' } });
  byUrl[URL] = pages[pages.length - 1];
}

const typeOf = (p) => {
  const u = p.URL;
  if (p.glossTerm) return 'term';
  if (p.galleryPage) return 'gallery';
  if (p.article) return 'article'; if (u === '/insights/knowledgebase/') return 'kbHub'; if (u === '/insights/white-paper/') return 'whitepaper';
  if (u === '/agentic-cyber-services/') return 'agentic'; if (u === '/careers/') return 'careers';
  if (u === '/') return 'home'; if (u === '/about/') return 'about'; if (u === '/contact/') return 'contact';
  if (u === '/vendors/') return 'vendorHub'; if (u === '/vendors/become-a-vendor/') return 'becomeVendor';
  if (vendors.includes(p)) return 'vendor'; if (u === '/solutions/') return 'solutionHub'; if (solutions.includes(p)) return 'solution';
  if (u === '/partners/') return 'partnerLanding'; if (u === '/partners/become-a-partner/') return 'becomePartner';
  if (u === '/partners/our-partners/') return 'partnerDir'; if (u === '/partners/portal/') return 'portal';
  if (regions.includes(p)) return 'region'; if (u === '/insights/glossary/') return 'glossary';
  if (u === '/events/') return 'events'; if (u === '/privacy/' || u === '/terms/') return 'legal';
  if (u === '/404.html') return 'notFound'; if (u === '/thank-you/') return 'thanks';
  throw new Error('No template for ' + u);
};

/* ------------------------------------------------------------------ links */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const depthOf = (u) => (u.endsWith('.html') ? u.split('/').length - 2 : u.split('/').filter(Boolean).length);
const fileOf = (u) => (u.endsWith('.html') ? u.slice(1) : (u === '/' ? 'index.html' : u.slice(1) + 'index.html'));
let CUR = '/';
const pre = () => '../'.repeat(depthOf(CUR));
const href = (to) => {
  if (/^(https?:|mailto:|tel:|#)/.test(to)) return to;
  const [p, q] = to.split('?');
  if (PROD) return to;
  return pre() + fileOf(p) + (q ? '?' + q : '');
};
/* long-lived files carry a version in the URL (?v=...), so the browser can keep them for a year and still pick up every change */
const VER = crypto.createHash('md5').update(fs.readFileSync(path.join(SRC, 'site.css'))).update(fs.readFileSync(__filename)).update(fs.readFileSync(path.join(SRC, 'mark.png'))).digest('hex').slice(0, 8);
const VERSIONED = new Set(['site.css', 'site.js', 'mark.png']);
/* runs before first paint: marks the page as JavaScript-enabled (so the menu is laid out once) and applies a saved theme */
const HEAD_JS = "document.documentElement.className='js';try{var t=localStorage.getItem('evanssion-theme');if(t==='dark'||t==='light')document.documentElement.setAttribute('data-theme',t)}catch(e){}";
const HEAD_JS_HASH = 'sha256-' + crypto.createHash('sha256').update(HEAD_JS).digest('base64');
/* Cloudflare Turnstile: the public site key comes from the TURNSTILE_SITEKEY build variable; without it the forms work as before */
const TS_KEY = process.env.TURNSTILE_SITEKEY || '';
const tsSlot = () => (TS_KEY ? '<div class="ts-slot"></div>' : '');
const asset = (f) => (PROD ? '/assets/' + f : pre() + 'assets/' + f) + (VERSIONED.has(f) ? '?v=' + VER : '');
const ext = (u) => (/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : '');

/* ------------------------------------------------------------------ text helpers */
const vendorNames = vendors.map((v) => v.name).sort((a, b) => b.length - a.length);
/* escape, then link the first mention of each vendor (not the current page) */
function rich(text, { link = true, self } = {}) {
  let h = esc(text);
  const md = [];
  h = h.replace(/\[([^\]]+)\]\(((?:https?:|mailto:|tel:|\/)[^)\s]*)\)/g, (m, t, u) => { md.push(`<a href="${u}"${ext(u)}>${t}</a>`); return `\u0001${md.length - 1}\u0002`; });
  h = h.replace(/(https?:\/\/[^\s<]+?)([.,;]?)(\s|$)/g, (m, u, tail, sp) => `<a href="${u}"${ext(u)}>${u.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a>${tail}${sp}`);
  if (link) {
    for (const n of vendorNames) {
      if (self && self.name === n) continue;
      const re = new RegExp(`(^|[^>\\w/])(${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?![\\w</"-])`);
      h = h.replace(re, (m, a, name) => `${a}<a href="${href(vendorByName[name.toLowerCase()].URL)}">${name}</a>`);
    }
  }
  return h.replace(/\u0001(\d+)\u0002/g, (m, i) => md[+i]);
}
const labelled = (t) => { const m = t.match(/^([^:]{2,42}):\s+(.+)$/); return m ? `<strong>${esc(m[1])}:</strong> ${m[2]}` : t; };

/* ------------------------------------------------------------------ primitives */
const slot = (t) => `<p class="slot">${esc(t)}</p>`;
const PAGE_IMG = {
  'home-hero': 'Abstract glass shields forming a protective dome over the Middle East and Africa',
  'about-team': 'Quiet modern office in Dubai Silicon Oasis at dusk',
  'sol-ai-security': 'Neural network sphere inside a protective ring',
  'sol-application-security': 'Application windows linked by API lines with a filter intercepting one',
  'sol-threat-intelligence': 'Dotted globe with data arcs converging on a radar sweep',
  'sol-supply-chain': 'Chain of software packages on a path with one being verified',
  'sol-vulnerability': 'Asset grid with glowing weak points being mapped',
  'sol-security-operations': 'Data ribbons from many sources flowing into one hub',
  'sol-grc': 'Layered documents and balanced geometric blocks with check markers',
  'region-uae': 'Stylised Dubai skyline at blue hour',
  'region-saudi-arabia': 'Stylised Riyadh skyline at desert dusk',
  'region-bahrain': 'Stylised Manama waterfront at dusk',
  'region-africa': 'Dotted map of Africa and the Middle East with glowing hubs',
};
const SOL_IMG = { 'ai-security': 'sol-ai-security', 'application-security': 'sol-application-security', 'threat-intelligence': 'sol-threat-intelligence', 'software-supply-chain-security': 'sol-supply-chain', 'vulnerability-management': 'sol-vulnerability', 'security-operations': 'sol-security-operations', 'grc-compliance': 'sol-grc' };
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp'];
/* uses src/img/pages/<name>.(jpg|png|webp) when present, otherwise the grey placeholder */
const media = (label, name) => {
  const ext = IMG_EXT.find((e) => fs.existsSync(path.join(SRC, 'img/pages', name + '.' + e)));
  if (ext) {
    const small = fs.existsSync(path.join(SRC, 'img/pages', name + '-sm.' + ext));
    const webp = fs.existsSync(path.join(SRC, 'img/pages', name + '.webp')) && fs.existsSync(path.join(SRC, 'img/pages', name + '-sm.webp'));
    const sizes = '(max-width: 900px) 100vw, 640px';
    const set = small ? ` srcset="${asset('img/pages/' + name + '-sm.' + ext)} 768w, ${asset('img/pages/' + name + '.' + ext)} 1536w" sizes="${sizes}"` : '';
    /* these are hero images at the top of the page, so they load straight away and with priority */
    const img = `<img class="media-img" src="${asset('img/pages/' + name + '.' + ext)}"${set} alt="${esc(PAGE_IMG[name] || label)}" width="1536" height="1024" decoding="async" fetchpriority="high">`;
    return webp ? `<picture><source type="image/webp" srcset="${asset('img/pages/' + name + '-sm.webp')} 768w, ${asset('img/pages/' + name + '.webp')} 1536w" sizes="${sizes}">${img}</picture>` : img;
  }
  return `<div class="media" role="img" aria-label="Image placeholder: ${esc(label)}" style="--ar:3 / 2">${esc(label)}</div>`;
};
const btn = (label, to, kind = 'primary') => `<a class="btn btn-${kind}" href="${href(to)}"${ext(to)}>${esc(label)}</a>`;

function ctaTarget(label) {
  const l = label.toLowerCase();
  if (/sales@/.test(l)) return 'mailto:sales@evanssion.com';
  if (/\+971/.test(l)) return 'tel:+97143206001';
  if (/partner login/.test(l)) return PORTAL_URL;
  if (/talk to us about the region/.test(l)) return '/contact/?type=vendor';
  if (/browse all vendors|explore vendors|see our vendors|back to all vendors|vendors directory/.test(l)) return '/vendors/';
  if (/^apply now$/.test(l)) return '#apply';
  if (/become a partner|apply|partner programme/.test(l)) return '/partners/become-a-partner/';
  if (/browse solutions|explore solutions/.test(l)) return '/solutions/';
  if (/subscribe/.test(l)) return '#subscribe';
  if (/talk to|contact|request a briefing|send enquiry|register|not sure where/.test(l)) return '/contact/';
  if (/go to home/.test(l)) return '/';
  return '/contact/';
}
const ctaBtns = (labels, first = 'primary') => `<div class="actions">${labels.map((l, i) => btn(l, ctaTarget(l), i === 0 ? first : 'secondary')).join('')}</div>`;
const band = (labels, headline = 'Ready to talk?') =>
  `<section class="band"><div class="wrap"><h2>${esc(headline)}</h2>${ctaBtns(labels)}</div></section>`;

const faqHtml = (items) => `<div class="faq">${items.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary>${esc(f.q)}</summary><div class="ans"><p>${rich(f.a, { link: false })}</p></div></details>`).join('')}</div>`;
const tableHtml = (b, o = {}) => `<div class="table-wrap"><table><thead><tr>${b.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c, i) => `<${i === 0 ? 'th scope="row"' : 'td'}>${o.cell ? o.cell(c, i, r) : rich(c)}</${i === 0 ? 'th' : 'td'}>`).join('')}</tr>`).join('')}</tbody></table></div>`;

function renderBlock(b, ctx) {
  switch (b.t) {
    case 'lede': return `<p class="prose lead">${rich(b.text, { self: ctx.page })}</p>`;
    case 'p': return `<p class="prose">${rich(b.text, { self: ctx.page })}</p>`;
    case 'ul': return `<ul class="list">${b.items.map((i) => `<li>${labelled(rich(i, { self: ctx.page }))}</li>`).join('')}</ul>`;
    case 'ol': return `<ol class="steps">${b.items.map((i) => `<li><span>${rich(i, { self: ctx.page })}</span></li>`).join('')}</ol>`;
    case 'table': return tableHtml(b);
    case 'cards': return `<div class="grid g${b.items.length >= 3 ? 3 : 2}">${b.items.map((c) => `<div class="card"><h3>${esc(c.title)}</h3><p>${rich(c.text.join(' '))}</p></div>`).join('')}</div>`;
    case 'faq': return faqHtml(b.items);
    case 'leader': return '';
    default: return '';
  }
}

const sec = (title, inner, o = {}) =>
  `<section class="sec${o.alt ? ' alt' : ''}"${o.id ? ` id="${o.id}"` : ''}><div class="wrap sec-grid"><div class="sec-title"><h2>${esc(title)}</h2></div><div class="sec-body">${inner}</div></div></section>`;
const secWide = (title, inner, o = {}) =>
  `<section class="sec${o.alt ? ' alt' : ''}"${o.id ? ` id="${o.id}"` : ''}><div class="wrap"><div class="sec-head"><h2>${esc(title)}</h2>${o.sub ? `<p class="prose">${esc(o.sub)}</p>` : ''}</div>${inner}</div></section>`;

function hero(p, { side, kicker, actions, lede } = {}) {
  const ledeB = p.sections[0] && p.sections[0].blocks.find((b) => b.t === 'lede');
  const introCta = p.sections[0] && p.sections[0].blocks.find((b) => b.t === 'cta');
  const labels = introCta ? introCta.labels : String(p.spec['Primary CTA'] || '').split(/\s*(?:\/|\|)\s*/).filter(Boolean);
  const acts = actions !== undefined ? actions : labels.length ? ctaBtns(labels) : '';
  const l = lede || (ledeB && ledeB.text);
  return `<header class="hero${side ? ' has-media' : ''}"><div class="wrap"><div class="hero-copy">${kicker ? `<p class="eyebrow">${esc(kicker)}</p>` : ''}<h1>${esc(p.spec.H1)}</h1>${l ? `<p class="lede">${rich(l, { self: p })}</p>` : ''}${acts}</div>${side || ''}</div></header>`;
}

/* ------------------------------------------------------------------ forms */
const field = (id, label, o = {}) => `<div class="field${o.cls ? ' ' + o.cls : ''}"><label for="${id}">${esc(label)}${o.req === false ? ' <span class="muted">(optional)</span>' : ''}</label><input id="${id}" name="${o.name || id}" type="${o.type || 'text'}"${o.req === false ? '' : ' required'}${o.ac ? ` autocomplete="${o.ac}"` : ''}></div>`;
const area = (id, label, req = false) => `<div class="field"><label for="${id}">${esc(label)}${req ? '' : ' <span class="muted">(optional)</span>'}</label><textarea id="${id}" name="${id}"${req ? ' required' : ''}></textarea></div>`;
const select = (id, label, opts) => `<div class="field"><label for="${id}">${esc(label)}</label><select id="${id}" name="${id}" required><option value="">Select</option>${opts.map((o) => `<option>${esc(o)}</option>`).join('')}</select></div>`;
const checks = (name, legend, opts) => `<fieldset class="field checks"><legend>${esc(legend)}</legend><div class="check-grid">${opts.map((o, i) => `<label class="check"><input type="checkbox" name="${name}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}</div></fieldset>`;
const consent = (id, what = 'this enquiry') => `<label class="check consent-line"><input id="${id}" name="consent" type="checkbox" required><span>I agree to Evanssion contacting me about ${what} and processing my details as described in the <a href="${href('/privacy/')}">privacy notice</a>.</span></label>`;
const formShell = (id, type, inner, submit, what) =>
  `<form class="form" id="${id}" data-lead data-type="${type}" novalidate><input type="text" name="website_url" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">${inner}${consent(id + '-consent', what)}${tsSlot()}<div class="form-foot"><button class="btn btn-primary" type="submit">${esc(submit)}</button><p class="form-msg" role="status" aria-live="polite"></p></div></form>`;
const vendorOpts = () => vendors.map((v) => v.name);
const solutionOpts = () => solutions.map((s) => s.name);

function contactForm() {
  const types = [['partner', 'I want to become a partner'], ['vendor', 'I am a vendor'], ['enterprise', 'I am an enterprise buyer']];
  const base = field('c-name', 'Name', { ac: 'name' }) + field('c-email', 'Work email', { type: 'email', ac: 'email' }) + field('c-company', 'Company', { ac: 'organization' });
  const fs = {
    partner: field('c-p-country', 'Country') + select('c-p-type', 'Partner type', ['Reseller', 'Systems integrator', 'Managed security provider']) + checks('vendors', 'Vendors of interest', vendorOpts()) + area('c-p-msg', 'Message'),
    vendor: field('c-v-site', 'Website', { type: 'url' }) + field('c-v-product', 'Product and category') + checks('regions', 'Regions you want to cover', ['UAE', 'Saudi Arabia', 'Bahrain', 'Other Middle East', 'Africa']) + area('c-v-msg', 'Message'),
    enterprise: field('c-e-country', 'Country') + select('c-e-area', 'Area of interest', solutionOpts()) + area('c-e-msg', 'Message'),
  };
  return formShell('contact-form', 'partner', `<fieldset class="field types"><legend>I am…</legend>${types.map(([v, l], i) => `<label class="radio"><input type="radio" name="enquiry" value="${v}"${i === 0 ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>${base}${Object.entries(fs).map(([k, h]) => `<div class="type-fields" data-for="${k}">${h}</div>`).join('')}`, 'Send enquiry');
}
function partnerForm() {
  const inner = `<div class="field-row">${field('a-company', 'Company name', { ac: 'organization' })}${field('a-site', 'Website', { type: 'url' })}</div>
<div class="field-row">${field('a-country', 'Country')}${field('a-city', 'City')}</div>
<div class="field-row">${field('a-year', 'Year established', { type: 'number' })}${field('a-staff', 'Number of staff', { type: 'number' })}${field('a-sec', 'Security staff', { type: 'number' })}</div>
${select('a-type', 'Partner type', ['Reseller', 'Systems integrator', 'Managed security provider', 'Other'])}
<div class="field-row">${field('a-contact', 'Contact name', { ac: 'name' })}${field('a-title', 'Job title', { ac: 'organization-title' })}</div>
<div class="field-row">${field('a-email', 'Work email', { type: 'email', ac: 'email' })}${field('a-phone', 'Phone', { type: 'tel', ac: 'tel' })}</div>
${checks('vendors', 'Vendors of interest', vendorOpts())}
${area('a-sectors', 'Target customer sectors and countries')}
${field('a-current', 'Security vendors you sell today', { req: false })}`;
  return formShell('partner-form', 'partner-application', inner, 'Submit application');
}
function careersForm(jobs) {
  const inner = `<div class="field-row">${field('r-name', 'Full name', { name: 'name', ac: 'name' })}${field('r-email', 'Email address', { name: 'email', type: 'email', ac: 'email' })}</div>
<div class="field-row">${field('r-phone', 'Mobile number', { name: 'phone', type: 'tel', ac: 'tel' })}${field('r-linkedin', 'LinkedIn profile URL', { name: 'linkedin', type: 'url' })}</div>
${field('r-cv', 'Link to your CV (Google Drive, OneDrive, Dropbox or similar)', { name: 'cv_link', type: 'url' })}
<p class="small muted">Please share a link, not an attachment, and make sure it is open for us to view.</p>
<div class="field"><label for="r-role">Role</label><select id="r-role" name="role" required><option value="">Select</option>${jobs.map((j) => `<option value="${esc(j.code)}">${esc(j.title)}, ${esc(j.location)} (${esc(j.code)})</option>`).join('')}</select></div>`;
  return formShell('careers-form', 'careers', inner, 'Send application', 'my application');
}
const whitepaperForm = () => formShell('wp-form', 'whitepaper', `${field('wp-name', 'Full name', { name: 'name', ac: 'name' })}${field('wp-email', 'Work email', { name: 'email', type: 'email', ac: 'email' })}${field('wp-company', 'Company', { name: 'company', ac: 'organization', req: false })}${field('wp-role', 'Job title', { name: 'role', ac: 'organization-title', req: false })}`, 'Request the white paper', 'this white paper request');
const subscribeForm = () => `<form class="form inline" id="subscribe-form" data-lead data-type="subscribe" novalidate><input type="text" name="website_url" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true"><div class="field"><label for="s-email">Work email</label><input id="s-email" name="email" type="email" required autocomplete="email"></div>${consent('s-consent')}${tsSlot()}<div class="form-foot"><button class="btn btn-primary" type="submit">Subscribe</button><p class="form-msg" role="status" aria-live="polite"></p></div></form>`;

/* ------------------------------------------------------------------ templates */
const sectionsOf = (p) => p.sections.filter((s) => s.title);
const findSec = (p, re) => p.sections.find((s) => s.title && re.test(s.title));
let altFlip = false;
function generic(p, skip = [], extraEnd = '') {
  altFlip = false;
  const ctx = { page: p };
  const parts = [];
  for (const s of sectionsOf(p)) {
    if (skip.some((re) => re.test(s.title))) continue;
    const blocks = s.blocks.filter((b) => b.t !== 'cta' && b.t !== 'related');
    if (!blocks.length) continue;
    const isFaq = blocks.some((b) => b.t === 'faq');
    altFlip = !altFlip;
    parts.push(sec(s.title, blocks.map((b) => renderBlock(b, ctx)).join(''), { alt: altFlip && !isFaq }));
  }
  return parts.join('') + extraEnd;
}
const endBand = (p, headline) => {
  const labels = [];
  for (const s of p.sections) for (const b of s.blocks) if (b.t === 'cta' && s.title) for (const l of b.labels) if (!labels.includes(l)) labels.push(l);
  const first = p.sections[0].blocks.find((b) => b.t === 'cta');
  const use = labels.length ? labels : (first ? first.labels : ['Request a briefing']);
  return band(use, headline);
};
/* vendor logos sit on a white plate in both themes so each brand's own colours stay intact */
const vlogo = (v, big) => { const f = path.join(SRC, 'img/vendors', slugOf(v.URL) + '.png'); const [w, h] = fs.existsSync(f) ? pngSize(f) : [560, 120]; return `<span class="vlogo${big ? ' big' : ''}"><img src="${asset('img/vendors/' + slugOf(v.URL) + '.png')}" alt="${esc(v.name)} logo" width="${w}" height="${h}" loading="lazy" decoding="async"></span>`; };
const vendorTile = (v) => `<a class="card vendor-card" href="${href(v.URL)}">${vlogo(v)}<h3 class="vname">${esc(v.name)}</h3><p class="small muted">${esc((vendorMeta[v.name.toLowerCase()] || {}).what || '')}</p><span class="go">View vendor →</span></a>`;
const solutionCard = (s, sub) => `<a class="card" href="${href(s.URL)}"><h3>${esc(s.name)}</h3>${sub ? `<p class="small muted">${esc(sub)}</p>` : ''}<span class="go">Explore →</span></a>`;
const faqOf = (p) => p.sections.flatMap((s) => s.blocks).find((b) => b.t === 'faq');


/* ------------------------------------------------------------------ knowledge base helpers */
const fmtDate = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const pngSize = (file) => { const b = fs.readFileSync(file); if (b[0] === 0x89) return [b.readUInt32BE(16), b.readUInt32BE(20)]; let i = 2; while (i < b.length) { if (b[i] !== 0xff) { i++; continue; } const t = b[i + 1]; if (t >= 0xc0 && t <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } throw new Error('no size'); };
const jpegWidth = (file) => { try { const b = fs.readFileSync(file); let i = 2; while (i < b.length) { if (b[i] !== 0xff) { i++; continue; } const t = b[i + 1]; if (t >= 0xc0 && t <= 0xc3) return b.readUInt16BE(i + 7); i += 2 + b.readUInt16BE(i + 2); } } catch (e) {} return 1600; };
function mdHtml(src) {
  const inl = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?![*\w])/g, '<em>$1</em>').replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (m, tx, u) => `<a href="${u}" target="_blank" rel="noopener">${tx}</a>`);
  const out = []; let para = [], list = null, tbl = [];
  const flushT = () => { if (!tbl.length) return; const rows = tbl.filter((r) => !/^\|[\s:|-]+\|?$/.test(r)).map((r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); const [h, ...b] = rows; out.push(`<div class="art-table"><table><thead><tr>${h.map((c) => `<th>${inl(c)}</th>`).join('')}</tr></thead><tbody>${b.map((r) => `<tr>${r.map((c) => `<td>${inl(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`); tbl = []; };
  const flushP = () => { if (para.length) { out.push(`<p>${inl(para.join(' '))}</p>`); para = []; } };
  const flushL = () => { if (list) { out.push(`<${list.t}>${list.items.map((i) => `<li>${inl(i)}</li>`).join('')}</${list.t}>`); list = null; } };
  for (const raw of src.split('\n')) {
    const l = raw.trim(); let m;
    if (!l) { flushP(); flushT(); continue; }
    if ((m = l.match(/^!\[(.*?)\]\((\S+?)\)$/))) { flushP(); flushL(); const fp = path.join(SRC, 'img/kb', m[2]); let dim = ''; try { const sz = pngSize(fp); dim = ` width="${sz[0]}" height="${sz[1]}"`; } catch (e) {} const [alt, cap] = m[1].split('||'); out.push(`<figure class="art-inline"><img src="${asset('img/kb/' + m[2])}" alt="${esc(alt)}"${dim} loading="lazy" decoding="async">${cap ? `<figcaption>${inl(cap)}</figcaption>` : ''}</figure>`); continue; }
    if (l.startsWith('|')) { flushP(); flushL(); tbl.push(l); continue; }
    if (tbl.length) flushT();
    if ((m = l.match(/^(#{2,3})\s+(.+)$/))) { flushP(); flushL(); out.push(`<h${m[1].length}>${inl(m[2])}</h${m[1].length}>`); continue; }
    if ((m = l.match(/^[-*]\s+(.+)$/))) { flushP(); if (!list || list.t !== 'ul') { flushL(); list = { t: 'ul', items: [] }; } list.items.push(m[1]); continue; }
    if ((m = l.match(/^\d+\.\s+(.+)$/))) { flushP(); if (!list || list.t !== 'ol') { flushL(); list = { t: 'ol', items: [] }; } list.items.push(m[1]); continue; }
    flushL(); para.push(l);
  }
  flushP(); flushL(); flushT();
  return out.join('\n');
}
const kbCard = (a) => `<a class="card kb-card" data-group="${esc(a.tag || '')}" href="${href(a.URL)}"><img class="kb-thumb" src="${asset('img/kb/' + a.slug + '-sm.jpg')}" alt="" width="640" height="360" loading="lazy" decoding="async"><div class="kb-text"><p class="kb-meta">${a.tag ? `<span class="chip-tag">${esc(a.tag)}</span>` : ''}<time datetime="${a.date}">${fmtDate(a.date)}</time></p><h3>${esc(a.title)}</h3><p class="small muted">${esc(a.summary)}</p><span class="go">Read article →</span></div></a>`;

const WA_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 1.8a8.2 8.2 0 1 1-4.2 15.3l-.3-.2-2.9.8.8-2.8-.2-.3A8.2 8.2 0 0 1 12 3.8zm-3 4.1c-.2 0-.5.1-.7.4-.3.3-.9.9-.9 2.200s1 2.600 1.100 2.800c.1.200 1.900 3 4.700 4.100 2.300.9 2.800.7 3.300.7.5-.1 1.600-.7 1.800-1.300.2-.6.2-1.200.2-1.300-.1-.1-.3-.2-.6-.3l-1.800-.9c-.3-.1-.5-.1-.7.1l-.8 1c-.2.2-.3.2-.6.1-.3-.1-1.200-.4-2.200-1.400-.8-.8-1.400-1.700-1.500-2-.2-.3 0-.4.100-.6l.5-.6c.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.8-2c-.2-.5-.4-.5-.6-.5z"/></svg>';
const waStrip = (p) => {
  const num = String((p.spec || {})['WhatsApp number'] || '').replace(/\D/g, '');
  if (num.length < 8) return '';
  const url = 'https://wa.me/' + num + '?text=' + encodeURIComponent('Hello Evanssion, I would like to speak with your team.');
  return `<aside class="wa-strip" aria-label="WhatsApp"><div class="wrap"><p>Prefer WhatsApp? Message our team, Monday to Friday, 9.00 am to 6.00 pm (Dubai).</p><a class="wa-btn" href="${url}" target="_blank" rel="noopener noreferrer">${WA_SVG}<span>Chat on WhatsApp</span></a></div></aside>`;
};

const CHAT_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path fill="currentColor" d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/></svg>';
function chatLauncher() {
  const home = pages.find((x) => x.n === 1) || { spec: {} };
  const id = String(process.env.CRISP_WEBSITE_ID || (home.spec || {})['Crisp website ID'] || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return '';
  return `<button class="chat-launch" id="chat-launch" type="button" data-crisp="${id}" data-fallback="${href('/contact/')}" aria-label="Chat with our team">${CHAT_SVG}<span>Chat with us</span></button>`;
}

const T = {
  home(p) {
    const s = (re) => findSec(p, re);
    const three = s(/Three ways/).blocks[0].items;
    const threeHref = ['/partners/', '/vendors/become-a-vendor/', '/contact/'];
    const threeGo = ['For partners', 'For vendors', 'Talk to us'];
    const groups = {};
    for (const v of vendors) (groups[(vendorMeta[v.name.toLowerCase()] || {}).group || 'Other'] ||= []).push(v);
    const sols = s(/Find the right solution/).blocks[0].items.map((i) => { const [q, n] = i.split(/:\s+/); return { q, page: solutionByName(n) }; });
    const stats = s(/at a glance/).blocks[0].items.map((i) => { const m = i.match(/^([\d,]+\+?)\s+(.+)$/); return m ? { n: m[1], l: m[2].replace(/^(Years in the Middle)$/, 'Years in the Middle East') } : null; }).filter(Boolean);
    const why = s(/Why work with/);
    const where = s(/Where we work/);
    const what = s(/What does Evanssion do/);
    return waStrip(p) + hero(p, { side: media('Hero visual', 'home-hero') }) +
      sec('What does Evanssion do?', what.blocks.map((b) => renderBlock(b, { page: p })).join('')) +
      secWide('Three ways to work with us', `<div class="grid g3">${three.map((c, i) => `<a class="card" href="${href(threeHref[i])}"><h3>${esc(c.title)}</h3><p>${esc(c.text.join(' '))}</p><span class="go">${threeGo[i]} →</span></a>`).join('')}</div>`, { alt: true }) +
      secWide(s(/Our portfolio/).title, Object.entries(groups).map(([g, vs]) => `<h3 class="group">${esc(g)}</h3><div class="grid g4">${vs.map(vendorTile).join('')}</div>`).join('')) +
      secWide('Find the right solution by problem', `<div class="grid g4">${sols.map((x) => solutionCard(x.page, x.q)).join('')}</div>`, { alt: true }) +
      sec(why.title, renderBlock(why.blocks[0], { page: p })) +
      `<section class="sec alt"><div class="wrap"><div class="sec-head"><h2>Evanssion at a glance</h2></div><dl class="stats">${stats.map((x) => `<div><dt>${esc(x.l)}</dt><dd>${esc(x.n)}</dd></div>`).join('')}</dl></div></section>` +
      sec(where.title, where.blocks.map((b) => renderBlock(b, { page: p })).join('') + `<p class="actions"><a class="btn btn-secondary" href="${href('/regions/uae/')}">UAE</a><a class="btn btn-secondary" href="${href('/regions/saudi-arabia/')}">Saudi Arabia</a><a class="btn btn-secondary" href="${href('/regions/bahrain/')}">Bahrain</a><a class="btn btn-secondary" href="${href('/regions/africa/')}">Africa and wider MEA</a></p>`) +
      secWide(s(/Latest/).title, kb.length ? `<div class="grid g3 kb-grid">${kb.slice(0, 3).map(kbCard).join('')}</div><p class="actions">${btn('See all articles', '/insights/knowledgebase/', 'secondary')}</p>` : `<a class="card wide" href="${href('/insights/knowledgebase/')}"><h3>Guides and regional analysis</h3><p class="muted">Practical guides on AI security, application security, threat intelligence and compliance in the Gulf.</p><span class="go">Read the blog →</span></a>`, { alt: true }) +
      sec('Frequently asked questions', renderBlock(faqOf(p), { page: p })) +
      band(['Talk to us', 'sales@evanssion.com', '+971 4 320 6001'], 'Talk to us');
  },

  about(p) {
    const leaders = findSec(p, /story and leadership/).blocks.filter((b) => b.t === 'leader').map((b) => {
      const name = b.text.split(',')[0];
      const title = (b.text.match(/^[^,]+,\s*([^:]+):/) || [])[1];
      return { name, title };
    });
    const LI = {
      'Ashok Chakravarthi Arulmozhi': 'https://www.linkedin.com/in/ashokarul/',
      'Dilip Kalliyat': 'https://www.linkedin.com/in/dkalliyat/',
      'Mohan Krishnamurthy': 'https://www.linkedin.com/in/leomohan/',
    };
    const where = findSec(p, /Where we are/);
    return hero(p, { side: media('Team or office image', 'about-team') }) +
      generic(p, [/story and leadership/, /Where we are/]).replace(/<\/section>$/, '</section>') +
      secWide('Our story and leadership', `<div class="grid g3">${leaders.map((l) => `<div class="card person"><img class="portrait" src="${asset('img/team/' + l.name.split(' ')[0].toLowerCase() + '.jpg')}" alt="${esc(l.name)}" width="480" height="557" loading="lazy">${LI[l.name] ? `<a class="in-link" href="${LI[l.name]}" target="_blank" rel="noopener noreferrer" aria-label="${esc(l.name)} on LinkedIn">${LI_SVG}</a>` : ''}<h3>${esc(l.name)}</h3><p class="eyebrow">${esc(l.title)}</p></div>`).join('')}</div>`, { alt: true }) +
      sec('Where we are', `<p class="prose"><strong>Evanssion FZCO</strong><br>${esc(ADDRESS)}<br>United Arab Emirates</p><p class="actions"><a class="btn btn-secondary" href="${MAPS}" target="_blank" rel="noopener">Open in Google Maps</a></p>`) +
      endBand(p, 'Work with Evanssion');
  },

  contact(p) {
    const direct = [['Email', '<a href="mailto:sales@evanssion.com">sales@evanssion.com</a>'], ['Phone', '<a href="tel:+97143206001">+971 4 320 6001</a>'], ['Website', '<a href="https://www.evanssion.com">www.evanssion.com</a>'],
      ['Office', `${esc(ADDRESS)} (<a href="${MAPS}" target="_blank" rel="noopener">map</a>)`], ['Working hours', 'Monday to Friday, 9.00 am to 6.00 pm']];
    return hero(p, { actions: '' }) +
      `<section class="sec" id="enquiry"><div class="wrap sec-grid"><div class="sec-title"><h2>Choose your enquiry</h2></div><div class="sec-body">${contactForm()}</div></div></section>` +
      sec('Direct contacts', `<dl class="facts">${direct.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`, { alt: true }) +
      sec('Frequently asked questions', renderBlock(faqOf(p), { page: p }));
  },

  vendorHub(p) {
    const cards = vendors.map((v) => { const m = vendorMeta[v.name.toLowerCase()] || {}; return `<a class="card vendor-card" data-group="${esc(m.group)}" href="${href(v.URL)}">${vlogo(v)}<h3 class="vname">${esc(v.name)}</h3><p class="small muted">${esc(m.what)}</p><span class="chip-tag">${esc(m.group)}</span><span class="go">View vendor →</span></a>`; }).join('');
    const groups = [...new Set(vendors.map((v) => (vendorMeta[v.name.toLowerCase()] || {}).group))];
    const last = findSec(p, /Not sure/);
    return hero(p, { actions: ctaBtns(['Request a briefing']) }) +
      `<section class="sec alt"><div class="wrap"><div class="chips" role="group" aria-label="Filter vendors" data-filter><button class="chip" type="button" data-g="" aria-pressed="true">All</button>${groups.map((g) => `<button class="chip" type="button" data-g="${esc(g)}" aria-pressed="false">${esc(g)}</button>`).join('')}</div><div class="grid g3 filterable">${cards}</div></div></section>` +
      sec(last.title, last.blocks.filter((b) => b.t === 'p').map((b) => renderBlock(b, { page: p })).join('') + ctaBtns(last.blocks.find((b) => b.t === 'cta').labels));
  },

  vendor(p) {
    const m = vendorMeta[p.name.toLowerCase()] || {};
    const sols = (vendorSolutions[p.name.toLowerCase()] || []).map(solutionByName).filter(Boolean);
    const side = `<aside class="card vendor-side" aria-label="Vendor summary">${vlogo(p, true)}<dl class="facts compact"><div><dt>Category</dt><dd>${esc(m.group || '')}</dd></div><div><dt>Distributed by</dt><dd>Evanssion FZCO</dd></div><div><dt>Regions</dt><dd>UAE, Saudi Arabia, Bahrain, wider MEA</dd></div>${sols.length ? `<div><dt>Solutions</dt><dd>${sols.map((s) => `<a href="${href(s.URL)}">${esc(s.name)}</a>`).join('<br>')}</dd></div>` : ''}</dl></aside>`;
    const rel = p.sections.flatMap((s) => s.blocks).find((b) => b.t === 'related');
    const relSols = rel ? (rel.text.match(/solution pages:\s*([^.]+(?:Zero Trust segmentation)?)\./i) || [, ''])[1].split(';').map((x) => solutionByName(x.trim())).filter(Boolean) : sols;
    const others = vendors.filter((v) => v !== p && (vendorMeta[v.name.toLowerCase()] || {}).group === m.group).slice(0, 3);
    const proofNote = '<p class="small muted">Figures are stated by the vendor.</p>';
    let body = generic(p, [/Proof points/]);
    const proof = findSec(p, /Proof points/);
    if (proof) body = body.replace(/(<section class="sec[^"]*"[^>]*><div class="wrap sec-grid"><div class="sec-title"><h2>Buying )/, `<section class="sec"><div class="wrap sec-grid"><div class="sec-title"><h2>Proof points</h2></div><div class="sec-body">${renderBlock(proof.blocks.find((b) => b.t === 'ul'), { page: p })}${proofNote}</div></div></section>$1`);
    return hero(p, { side, kicker: 'Vendor', actions: ctaBtns(['Request a briefing', 'Become a partner']) }) + body +
      secWide('Related', `<div class="grid g3">${relSols.map((s) => solutionCard(s)).join('')}<a class="card" href="${href('/vendors/')}"><h3>All vendors</h3><p class="small muted">Browse the full Evanssion portfolio.</p><span class="go">Vendor directory →</span></a>${others.map(vendorTile).join('')}</div><p class="actions">${['uae', 'saudi-arabia', 'bahrain'].map((r) => btn(byUrl['/regions/' + r + '/'].name, '/regions/' + r + '/', 'secondary')).join('')}</p>`, { alt: true }) +
      band(['Request a briefing', 'Become a partner', 'Back to all vendors'], `Talk to us about ${p.name}`);
  },

  becomeVendor(p) {
    return hero(p, { actions: ctaBtns(['Talk to us about the region']) }) + generic(p) + endBand(p, 'Bring your product to the region');
  },

  solutionHub(p) {
    const cards = solRows.map(([name, problem, vs]) => { const sp = solutionByName(name); return `<a class="card" href="${href(sp.URL)}"><h3>${esc(sp.name)}</h3><p>${esc(problem)}</p><p class="small muted">${esc(vs)}</p><span class="go">Explore →</span></a>`; }).join('');
    return hero(p) + secWide('All solutions', `<div class="grid g2">${cards}</div>`, { alt: true }) + band(['Not sure where to start? Talk to us'], 'Not sure where to start?');
  },

  solution(p) {
    const vs = findSec(p, /Vendors that deliver/);
    const table = vs.blocks.find((b) => b.t === 'table');
    const html = generic(p, [/Vendors that deliver/]);
    const vendorSec = sec(vs.title, tableHtml(table, { cell: (c, i) => (i === 0 && vendorByName[c.toLowerCase()] ? `<a href="${href(vendorByName[c.toLowerCase()].URL)}">${esc(c)}</a>` : rich(c, { link: false })) }));
    // place vendors section after "What good looks like"
    const parts = html.split('</section>').filter(Boolean).map((x) => x + '</section>');
    const idx = parts.findIndex((x) => /What good looks like/.test(x));
    parts.splice(idx + 1, 0, vendorSec);
    const others = solutions.filter((s) => s !== p).slice(0, 3);
    return hero(p, { kicker: 'Solution', side: media('Illustration', SOL_IMG[slugOf(p.spec.URL)]) }) + parts.join('') +
      secWide('Related solutions', `<div class="grid g3">${others.map((s) => solutionCard(s)).join('')}</div>`, { alt: true }) + endBand(p, 'Talk to us about this problem');
  },

  partnerLanding(p) { return hero(p) + generic(p) + endBand(p, 'Join the programme'); },

  becomePartner(p) {
    const html = generic(p, [/Application form fields/]);
    const parts = html.split('</section>').filter(Boolean).map((x) => x + '</section>');
    parts.splice(1, 0, sec('Application form', partnerForm(), { id: 'apply' }));
    return hero(p, { actions: `<div class="actions"><a class="btn btn-primary" href="#apply">Start your application</a></div>` }) + parts.join('');
  },

  partnerDir(p) {
    const empty = findSec(p, /Empty-state/);
    return hero(p) + sec('Directory', `<div class="empty"><p class="prose lead">${esc(empty.blocks[0].text)}</p>${ctaBtns(['Become a partner'])}</div>`);
  },

  portal(p) {
    return hero(p, { actions: `<div class="actions">${btn('Partner login', PORTAL_URL)}${btn('Not a partner yet? Apply', '/partners/become-a-partner/', 'secondary')}</div>` }) + generic(p);
  },

  region(p) {
    return hero(p, { kicker: 'Region', side: media('Regional image', 'region-' + slugOf(p.spec.URL)) }) + generic(p) + endBand(p, 'Talk to our team');
  },

  kbHub(p) {
    const cnt = {}; for (const a of kb) if (a.tag) cnt[a.tag] = (cnt[a.tag] || 0) + 1;
    const tags = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x] || x.localeCompare(y));
    return hero(p, { lede: 'Practical articles on AI security, cyber readiness, security operations and the events that matter to security buyers and partners in the Middle East.', actions: '' }) +
      secWide('Articles', `${tags.length > 1 ? `<div class="chips" role="group" aria-label="Filter articles by topic" data-filter><button class="chip" type="button" data-g="" aria-pressed="true">All</button>${tags.map((g) => `<button class="chip" type="button" data-g="${esc(g)}" aria-pressed="false">${esc(g)}</button>`).join('')}</div>` : ''}<div class="grid g3 kb-grid filterable">${kb.map(kbCard).join('')}</div>`, { alt: true }) +
      sec('Subscribe', `<p class="prose">Get new articles and event invitations by email.</p>${subscribeForm()}`, { id: 'subscribe' }) +
      band(['Request a briefing'], 'Talk to us about your security priorities');
  },

  gallery(p) {
    const n = p.galleryPage, items = galleryItems.slice((n - 1) * GAL_PER_PAGE, n * GAL_PER_PAGE);
    const capHtml = (t) => esc(t).replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, (m, label, url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
    const card = (g) => `<figure class="gal-item"><a class="gal-photo" href="${asset('img/gallery/' + g.id + '.jpg')}" target="_blank" rel="noopener"><img src="${asset('img/gallery/' + g.id + '-sm.jpg')}" alt="${esc(g.alt || String(g.caption || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'))}" width="${g.sw || 800}" height="${g.sh || 600}" loading="lazy" decoding="async"></a><figcaption>${g.date ? `<time datetime="${esc(g.date)}">${fmtDate(g.date)}</time>` : ''}<p>${capHtml(g.caption || '')}</p></figcaption></figure>`;
    const pageHref = (k) => href(k === 1 ? '/gallery/' : `/gallery/page/${k}/`);
    const pager = galleryPageCount > 1 ? `<nav class="pager" aria-label="Gallery pages">${n > 1 ? `<a class="btn secondary" href="${pageHref(n - 1)}" rel="prev">Previous</a>` : ''}<ol>${Array.from({ length: galleryPageCount }, (_, i) => i + 1).map((k) => `<li>${k === n ? `<span aria-current="page">${k}</span>` : `<a href="${pageHref(k)}">${k}</a>`}</li>`).join('')}</ol>${n < galleryPageCount ? `<a class="btn secondary" href="${pageHref(n + 1)}" rel="next">Next</a>` : ''}</nav>` : '';
    const grid = items.length ? `<div class="gal-grid">${items.map(card).join('')}</div>${pager}` : '<p class="prose">Photos from our meetings and events will appear here soon.</p>';
    return hero(p, { kicker: 'Gallery', lede: 'Moments from our meetings, briefings and events with partners and vendors across the Middle East.', actions: '' }) +
      secWide(n === 1 ? 'Events and meetings' : `Events and meetings, page ${n}`, grid, { alt: true }) +
      band(['Become a partner', 'Talk to us'], 'Join us at the next event');
  },

  whitepaper(p) {
    const cover = `<div class="wp-cover"><img src="${asset('img/whitepaper/cover.jpg')}" alt="Cover of the white paper Cost-Intelligent AI Adoption" width="720" height="930" fetchpriority="high" decoding="async"></div>`;
    return hero(p, { kicker: 'White paper', lede: 'AI spend grows with usage, not with licences. This paper shows how to place each workload on the right tier of AI, and how to see and control the cost across all of them.', actions: `<div class="actions">${btn('Request the white paper', '#request')}</div>`, side: cover }) +
      secWide('Why it matters', `<dl class="stats s3"><div><dt>Forecast worldwide AI spending in 2026, according to Gartner</dt><dd>US$2.59tn</dd></div><div><dt>Expected growth in AI spending over 2025</dt><dd>47%</dd></div><div><dt>Respondents to the State of FinOps 2026 survey now working to manage AI spend, up from 63% a year earlier</dt><dd>Nearly all</dd></div></dl><p class="small muted">Sources: Gartner, 19 May 2026; FinOps Foundation, State of FinOps 2026 (1,192 respondents).</p>`) +
      secWide('What you will learn', `<div class="grid g3"><div class="card"><h3>The tri-modal strategy</h3><p>Three tiers defined by how they are priced: SaaS AI per seat, private models on fixed capacity, premium models per token. When each one fits, and a break-even test for private capacity.</p></div><div class="card"><h3>The AI FinOps layer</h3><p>One place to see, allocate, route, limit and protect. Practical cost levers: caching, batching, model routing, context limits and agent budgets.</p></div><div class="card"><h3>A decision order that holds</h3><p>Data sensitivity first, then complexity, then volume, then a test. Includes a decision tree and a table of workload categories.</p></div></div>`, { alt: true }) +
      sec('Inside the paper', `<ul class="list"><li>An illustrative cost allocation, before and after optimisation</li><li>Considerations for the UAE, Saudi Arabia and Bahrain: data residency and national data-protection laws</li><li>A 30, 60 and 90-day roadmap, with risks and mitigations</li><li>A one-page checklist to start the following week</li></ul><p class="small muted">17 pages, A4. Written by Mohan Krishnamurthy, General Manager, Evanssion. For CIOs, CTOs, CFOs, CISOs and heads of AI and FinOps.</p>`) +
      sec('Request your copy', `<p class="prose">Tell us where to send it. We will email you the PDF within 1 working day.</p>${whitepaperForm()}`, { id: 'request', alt: true }) +
      band(['Talk to us'], 'Want to discuss your AI cost and security priorities?');
  },

  article(p) {
    const a = p.article, mins = Math.max(1, Math.round(a.words / 220));
    const big = jpegWidth(path.join(SRC, 'img/kb', a.slug + '.jpg'));
    const more = kb.filter((x) => x !== a).slice(0, 3);
    const fig = `<figure class="art-fig"><img src="${asset('img/kb/' + a.slug + '.jpg')}" srcset="${asset('img/kb/' + a.slug + '-sm.jpg')} 640w, ${asset('img/kb/' + a.slug + '.jpg')} ${big}w" sizes="(max-width: 800px) 100vw, 760px" alt="${esc(a.imageAlt || '')}" width="1600" height="900" fetchpriority="high" decoding="async">${a.credit ? `<figcaption>${esc(a.credit)}</figcaption>` : ''}</figure>`;
    return `<article class="article"><header class="art-head"><div class="wrap narrow">${a.tag ? `<p class="eyebrow">${esc(a.tag)}</p>` : ''}<h1>${esc(p.spec.H1)}</h1><p class="art-meta"><time datetime="${a.date}">${fmtDate(a.date)}</time> · ${mins} min read</p></div></header>` +
      `<div class="wrap narrow">${fig}<div class="art-body">${mdHtml(a.body)}</div>${a.note ? `<p class="art-note">${esc(a.note)}</p>` : ''}</div></article>` +
      band(['Request a briefing'], 'Talk to our team about this topic') +
      (more.length ? secWide('More from the blog', `<div class="grid g3 kb-grid">${more.map(kbCard).join('')}</div>`, { alt: true }) : '');
  },

  agentic(p) {
    const s = (re) => findSec(p, re);
    const blk = (sc, t) => sc.blocks.find((b) => b.t === t);
    const tagCls = (t) => String(t).toLowerCase().replace(/[^a-z]+/g, '');
    const metric = (m) => `<div class="metric"><span class="mtag mtag-${tagCls(m.tag)}">${esc(m.tag)}</span><p class="mval">${esc(m.v)}</p><p class="mlabel">${esc(m.l)}</p></div>`;
    const today = s(/lose time/), agents = s(/Agents for your team/), nums = s(/in numbers/), built = s(/Built to answer/), beyond = s(/Beyond the first/), who = s(/Who it is for/), faq = faqOf(p);
    const agentCard = (a) => `<article class="card agent"><p class="eyebrow">${esc(a.area)}</p><h3>${esc(a.title)}</h3><p class="muted">${esc(a.pain)}</p><p>${esc(a.does)}</p><div class="agent-out"><span class="mtag mtag-${tagCls(a.tag)}">${esc(a.tag)}</span><p class="mval">${esc(a.stat)}</p><p class="mlabel">${esc(a.statl)}</p></div></article>`;
    const notes = nums.blocks.filter((b) => b.t === 'p');
    return hero(p) +
      secWide(today.title, `<p class="prose">${rich(today.blocks[0].text, { self: p })}</p><div class="grid g3 metrics">${blk(today, 'metrics').items.map(metric).join('')}</div>`) +
      secWide(agents.title, `<div class="grid g2 agents">${blk(agents, 'agents').items.map(agentCard).join('')}</div>`, { alt: true }) +
      secWide(nums.title, `<p class="prose">${rich(notes[0].text, { self: p })}</p><div class="grid g4 metrics">${blk(nums, 'metrics').items.map(metric).join('')}</div><p class="notice">${esc(notes[1].text)}</p>`) +
      secWide(built.title, renderBlock(blk(built, 'cards'), { page: p }) + `<p class="prose">${esc(built.blocks.filter((b) => b.t === 'p')[0].text)}</p>`, { alt: true }) +
      sec(beyond.title, `<p class="prose">${esc(beyond.blocks[0].text)}</p><div class="chips static">${blk(beyond, 'chips').items.map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>`) +
      secWide(who.title, renderBlock(blk(who, 'cards'), { page: p }), { alt: true }) +
      sec('Questions about agentic cyber services', faq ? renderBlock(faq, { page: p }) : '') +
      endBand(p, 'See what agents could take off your team');
  },

  careers(p) {
    const jobs = findSec(p, /Open roles/).blocks.find((x) => x.t === 'jobs').items;
    const why = findSec(p, /Why Evanssion/), how = findSec(p, /How to apply/);
    const li = (a) => `<ul class="list">${a.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
    const card = (j) => `<article class="card job" id="${esc(j.code.toLowerCase())}"><p class="eyebrow">${esc(j.location)} · Job code ${esc(j.code)}</p><h3>${esc(j.title)}</h3><p>${esc(j.summary)}</p><h4>What you will do</h4>${li(j.does)}<h4>What we are looking for</h4>${li(j.needs)}<p class="actions"><a class="btn btn-secondary" href="#apply" data-apply="${esc(j.code)}">Apply for this role</a></p></article>`;
    return hero(p) +
      sec(why.title, renderBlock(why.blocks[0], { page: p })) +
      secWide('Open roles', `<div class="grid g2 jobs">${jobs.map(card).join('')}</div>`, { alt: true, id: 'roles' }) +
      sec(how.title, `<p class="prose">${esc(how.blocks[0].text)}</p><details class="apply-box" id="apply"><summary class="btn btn-primary">Apply now</summary><div class="apply-form">${careersForm(jobs)}</div></details>`);
  },

  glossary(p) {
    const defs = terms.map((t) => `<div class="term" id="${t.slug}"><dt><a href="${href(t.URL)}">${esc(t.term)}</a></dt><dd>${esc(t.def)}</dd></div>`).join('');
    return hero(p, { actions: ctaBtns(['Explore solutions']) }) + sec('Terms', `<dl class="terms">${defs}</dl>`, { alt: true });
  },

  term(p) {
    const t = p.glossTerm; const rel = (TERM_REL[t.slug] || []).map((u) => byUrl[u]).filter(Boolean);
    return hero(p, { kicker: 'Glossary', lede: t.def, actions: ctaBtns(['Explore solutions']) }) +
      secWide('Related', `<div class="grid g3">${rel.map((r) => `<a class="card" href="${href(r.URL)}"><h3>${esc(r.name)}</h3><span class="go">Read more →</span></a>`).join('')}<a class="card" href="${href('/insights/glossary/')}"><h3>Glossary</h3><p class="small muted">All terms, A to Z.</p><span class="go">Back to glossary →</span></a></div>`, { alt: true });
  },

  events(p) {
    const up = findSec(p, /Upcoming/); const past = findSec(p, /Past events/);
    return hero(p, { actions: ctaBtns(['Register your interest']) }) +
      sec('Upcoming', `<div class="card"><h3>${esc(up.blocks[0].text)}</h3><p class="small muted">Details to follow.</p></div>`, { alt: true }) +
      sec(past.title, `<p class="prose">${esc(past.blocks[0].text)}</p>`);
  },

  legal(p) {
    return hero(p, { actions: '' }) +
      p.sections.filter((x) => x.title).map((x) => sec(x.title, x.blocks.map((b) => renderBlock(b, { page: p })).join(''))).join('');
  },


  notFound(p) {
    return hero(p, { kicker: '404', lede: 'That page is not here. Try one of these:', actions: `<div class="actions">${btn('Vendors', '/vendors/')}${btn('Solutions', '/solutions/', 'secondary')}${btn('Partners', '/partners/', 'secondary')}${btn('Contact', '/contact/', 'secondary')}${btn('Go to home', '/', 'secondary')}</div>` });
  },
  thanks(p) {
    return hero(p, { kicker: 'Confirmation', lede: 'We have your message and will reply within 1 working day. While you wait, explore our vendors or read our latest blog articles.', actions: `<div class="actions">${btn('Explore vendors', '/vendors/')}${btn('Read the blog', '/insights/knowledgebase/', 'secondary')}</div>` });
  },
};

/* ------------------------------------------------------------------ chrome */
const NAV = [
  { label: 'Vendors', to: '/vendors/', links: vendors.map((v) => [v.name, v.URL]), all: ['All vendors', '/vendors/'], wide: true },
  { label: 'Solutions', to: '/solutions/', links: solutions.map((s) => [s.name, s.URL]), all: ['All solutions', '/solutions/'], wide: true },
  { label: 'Agentic Cyber Services', to: '/agentic-cyber-services/' },
  { label: 'Partners', to: '/partners/', links: [['Become a partner', '/partners/become-a-partner/'], ['Our partners', '/partners/our-partners/'], ['Partner portal', '/partners/portal/']], all: ['Partner programme', '/partners/'] },
  { label: 'Regions', button: true, links: regions.map((r) => [r.name, r.URL]) },
  { label: 'Blog', to: '/insights/knowledgebase/', links: [['Blog Articles', '/insights/knowledgebase/'], ['Glossary', '/insights/glossary/'], ['White Paper', '/insights/white-paper/']] },
  { label: 'Company', button: true, links: [['About', '/about/'], ['Careers', '/careers/'], ['Events', '/events/'], ['Gallery', '/gallery/'], ['Contact', '/contact/']] },
];
const navHtml = () => `<nav class="site-nav" id="site-nav" aria-label="Main"><ul class="nav-list">${NAV.map((n) => {
  const cur = n.to && (CUR === n.to || CUR.startsWith(n.to)) ? ' aria-current="page"' : '';
  if (!n.links) return `<li class="nav-item"><a class="nav-link" href="${href(n.to)}"${cur}>${n.label}</a></li>`;
  const head = n.button ? `<button class="nav-link" type="button" aria-expanded="false" aria-haspopup="true">${n.label}</button>` : `<a class="nav-link" href="${href(n.to)}"${cur}>${n.label}</a>`;
  const items = n.links.map(([l, u]) => `<li><a href="${href(u)}">${esc(l)}</a></li>`).join('') + (n.all ? `<li class="all"><a href="${href(n.all[1])}">${n.all[0]} →</a></li>` : '');
  return `<li class="nav-item${n.wide ? ' wide' : ''}">${head}<div class="nav-panel"><ul>${items}</ul></div></li>`;
}).join('')}</ul><div class="nav-sheet-cta"><a class="btn btn-secondary" href="${href('/partners/portal/')}">Partner login</a><a class="btn btn-primary" href="${href('/contact/')}">Request a briefing</a></div></nav>`;

const LOGO = () => `<a class="logo" href="${href('/')}" aria-label="Evanssion home"><img class="logo-mark" src="${asset('mark.png')}" alt="" width="41" height="38"><span class="logo-word" aria-hidden="true"></span></a>`;
const header = () => `<a class="skip" href="#main">Skip to content</a>
<div class="site-header"><div class="wrap bar">
${LOGO()}
${navHtml()}
<div class="bar-end">
<button class="icon-btn search-btn" id="search-toggle" type="button" aria-label="Search the site" aria-haspopup="dialog" data-index="${asset('search-index.json')}" data-root="${PROD ? '/' : pre()}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></button>
<a class="text-link hide-sm hide-md" href="${href('/partners/portal/')}">Partner login</a>
<a class="btn btn-primary btn-sm hide-sm" href="${href('/contact/')}">Request a briefing</a>
<button class="icon-btn" id="theme-toggle" type="button" aria-label="Switch theme"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg></button>
<button class="icon-btn menu-btn" id="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 8h16M4 16h16"/></svg></button>
</div></div></div>`;

const col = (title, items) => `<div><h2>${title}</h2><ul>${items.map(([l, u]) => `<li><a href="${href(u)}">${esc(l)}</a></li>`).join('')}</ul></div>`;
const footer = () => `<footer class="site-footer"><div class="wrap"><div class="foot-grid">
<div class="foot-brand">${LOGO()}<p>Your trusted cybersecurity and AI distribution partner across Middle East &amp; Africa.</p><p><a href="mailto:sales@evanssion.com">sales@evanssion.com</a><br><a href="tel:+97143206001">+971 4 320 6001</a><br>${esc(ADDRESS)}</p><p><a class="in-link" href="${LINKEDIN}" target="_blank" rel="noopener" aria-label="Evanssion on LinkedIn">${LI_SVG}</a></p></div>
${col('Vendors', vendors.map((v) => [v.name, v.URL]))}
${col('Solutions', [...solutions.map((s) => [s.name, s.URL]), ['Agentic Cyber Services', '/agentic-cyber-services/']])}
${col('Partners', [['Partner programme', '/partners/'], ['Become a partner', '/partners/become-a-partner/'], ['Our partners', '/partners/our-partners/'], ['Partner portal', '/partners/portal/']])}
${col('Regions', regions.map((r) => [r.name, r.URL]))}
${col('Company', [['About', '/about/'], ['Blog Articles', '/insights/knowledgebase/'], ['Glossary', '/insights/glossary/'], ['White Paper', '/insights/white-paper/'], ['Careers', '/careers/'], ['Events', '/events/'], ['Gallery', '/gallery/'], ['Contact', '/contact/'], ['Become a vendor', '/vendors/become-a-vendor/']])}
</div><div class="foot-base"><p>© ${new Date().getFullYear()} Evanssion FZCO, Dubai, UAE.</p><ul><li><a href="${href('/privacy/')}">Privacy notice</a></li><li><a href="${href('/terms/')}">Terms</a></li><li><button class="linklike" type="button" id="cookie-settings">Cookie settings</button></li></ul></div></div></footer>
<div class="search" id="search" role="dialog" aria-modal="true" aria-label="Search the site" hidden><div class="search-box"><form class="search-form" role="search" action="#"><input id="search-input" type="search" name="q" placeholder="Search vendors, solutions, articles" autocomplete="off" aria-label="Search the site" aria-controls="search-results"><button class="icon-btn" id="search-close" type="button" aria-label="Close search"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></form><p class="small muted" id="search-status" role="status" aria-live="polite"></p><ul class="search-results" id="search-results"></ul></div></div>
${chatLauncher()}
<div class="consent" id="consent" role="region" aria-label="Cookie consent" hidden><p>We use essential cookies to run this site and, with your consent, analytics cookies to improve it.</p><div class="actions"><button class="btn btn-secondary btn-sm" data-choice="reject" type="button">Reject non-essential</button><button class="btn btn-primary btn-sm" data-choice="accept" type="button">Accept</button></div></div>`;

function crumbs(p) {
  if (p.URL === '/' || p.noindex) return [];
  const segs = p.URL.split('/').filter(Boolean);
  const trail = [{ name: 'Home', url: '/' }];
  let acc = '';
  segs.forEach((s, i) => {
    acc += '/' + s; const url = acc + '/';
    const pg = byUrl[url];
    if (pg) trail.push({ name: i === segs.length - 1 ? p.name : ({ '/vendors/': 'Vendors', '/solutions/': 'Solutions', '/partners/': 'Partners', '/insights/knowledgebase/': 'Blog Articles' }[url] || pg.name), url });
  });
  return trail;
}
const crumbHtml = (trail) => trail.length < 2 ? '' : `<nav class="crumbs" aria-label="Breadcrumb"><div class="wrap"><ol>${trail.map((c, i) => i === trail.length - 1 ? `<li aria-current="page">${esc(c.name)}</li>` : `<li><a href="${href(c.url)}">${esc(c.name)}</a></li>`).join('')}</ol></div></nav>`;

function jsonld(p, trail, type) {
  const org = { '@type': 'Organization', '@id': ORIGIN + '/#org', name: 'Evanssion FZCO', alternateName: 'Evanssion', url: ORIGIN + '/', logo: ORIGIN + '/assets/mark.png', email: 'sales@evanssion.com', telephone: '+97143206001',
    address: { '@type': 'PostalAddress', streetAddress: '201, Techno Hub 2, Dubai Silicon Oasis', addressLocality: 'Dubai', addressCountry: 'AE' }, sameAs: [LINKEDIN],
    areaServed: ['United Arab Emirates', 'Saudi Arabia', 'Bahrain', 'Middle East', 'Africa'], openingHours: 'Mo-Fr 09:00-18:00',
    contactPoint: [{ '@type': 'ContactPoint', contactType: 'sales', email: 'sales@evanssion.com', telephone: '+97143206001', areaServed: ['AE', 'SA', 'BH'], availableLanguage: ['English'] }] };
  const g = [org, { '@type': 'WebSite', '@id': ORIGIN + '/#site', url: ORIGIN + '/', name: 'Evanssion', publisher: { '@id': ORIGIN + '/#org' }, inLanguage: 'en' }];
  if (!p.noindex) {
    const pageType = { gallery: 'CollectionPage', whitepaper: 'WebPage', about: 'AboutPage', contact: 'ContactPage', vendorHub: 'CollectionPage', solutionHub: 'CollectionPage', glossary: 'CollectionPage', kbHub: 'CollectionPage', article: 'Article', events: 'CollectionPage', partnerDir: 'CollectionPage' }[type] || 'WebPage';
    const node = { '@type': pageType, '@id': ORIGIN + p.URL + '#page', url: ORIGIN + p.URL, name: p.spec['Title tag'], description: p.spec['Meta description'], isPartOf: { '@id': ORIGIN + '/#site' }, about: { '@id': ORIGIN + '/#org' }, inLanguage: 'en' };
    const list = (items) => ({ '@type': 'ItemList', itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, url: ORIGIN + x.URL })) });
    if (type === 'vendorHub') node.mainEntity = list(vendors);
    if (type === 'solutionHub') node.mainEntity = list(solutions);
    if (type === 'glossary') node.mainEntity = { '@type': 'DefinedTermSet', '@id': ORIGIN + p.URL + '#terms', name: 'Cybersecurity and AI security glossary', hasDefinedTerm: terms.map((t) => ({ '@type': 'DefinedTerm', name: t.term, description: t.def, url: ORIGIN + t.URL, inDefinedTermSet: ORIGIN + p.URL + '#terms' })) };
    if (type === 'kbHub') node.mainEntity = list(kb.map((a) => ({ name: a.title, URL: a.URL })));
    if (type === 'article') { const a = p.article; Object.assign(node, { headline: a.title, datePublished: a.date, dateModified: a.date, image: ORIGIN + p.ogImage, author: { '@id': ORIGIN + '/#org' }, publisher: { '@id': ORIGIN + '/#org' }, mainEntityOfPage: ORIGIN + p.URL, articleSection: a.tag, wordCount: a.words }); delete node.about; }
    g.push(node);
    if (type === 'term') g.push({ '@type': 'DefinedTerm', '@id': ORIGIN + p.URL + '#term', name: p.glossTerm.term, description: p.glossTerm.def, url: ORIGIN + p.URL, inDefinedTermSet: ORIGIN + '/insights/glossary/' });
    if (type === 'vendor') {
      const m = vendorMeta[p.name.toLowerCase()] || {};
      g.push({ '@type': 'Organization', '@id': ORIGIN + p.URL + '#vendor', name: p.name, logo: ORIGIN + '/assets/img/vendors/' + slugOf(p.URL) + '.png' }, { '@type': 'Service', '@id': ORIGIN + p.URL + '#service', name: `${p.name} distribution in the Middle East and Africa`, serviceType: m.what, provider: { '@id': ORIGIN + '/#org' }, brand: { '@id': ORIGIN + p.URL + '#vendor' }, areaServed: ['United Arab Emirates', 'Saudi Arabia', 'Bahrain', 'Middle East', 'Africa'] });
    }
    if (type === 'agentic') g.push({ '@type': 'Service', '@id': ORIGIN + p.URL + '#service', name: 'Agentic Cyber Services', serviceType: 'AI agents for security operations and risk management', description: p.spec['Meta description'], provider: { '@id': ORIGIN + '/#org' }, areaServed: ['United Arab Emirates', 'Saudi Arabia', 'Bahrain', 'Middle East', 'Africa'] });
    if (type === 'careers') for (const j of findSec(p, /Open roles/).blocks.find((x) => x.t === 'jobs').items) {
      const [city, country] = j.location.split(',').map((x) => x.trim());
      g.push({ '@type': 'JobPosting', title: j.title, identifier: { '@type': 'PropertyValue', name: 'Job code', value: j.code }, description: `${j.summary} Responsibilities: ${j.does.join(' ')} Requirements: ${j.needs.join(' ')}`, datePosted: '2026-11-05', hiringOrganization: { '@id': ORIGIN + '/#org' }, jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: city, addressCountry: country === 'KSA' ? 'SA' : 'AE' } }, directApply: false, url: ORIGIN + p.URL + '#' + j.code.toLowerCase() });
    }
    if (type === 'region') g.push({ '@type': 'Service', name: p.spec.H1, provider: { '@id': ORIGIN + '/#org' }, areaServed: { '@type': 'Country', name: p.name === 'Africa and wider MEA' ? 'Africa' : p.name } });
    const faq = p.sections.flatMap((s) => s.blocks).find((b) => b.t === 'faq');
    if (faq) g.push({ '@type': 'FAQPage', mainEntity: faq.items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  }
  if (trail.length > 1) g.push({ '@type': 'BreadcrumbList', itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: ORIGIN + c.url })) });
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': g })}</script>`;
}

function render(p) {
  CUR = p.URL;
  const type = typeOf(p);
  const trail = crumbs(p);
  const body = T[type](p);
  const title = p.spec['Title tag'], desc = p.noindex ? '' : p.spec['Meta description'];
  if (title.length > 60) warn.push(`title ${title.length}: ${p.URL}`);
  if (desc.length > 160) warn.push(`meta ${desc.length}: ${p.URL}`);
  const faqCount = (p.sections.flatMap((s) => s.blocks).find((b) => b.t === 'faq') || { items: [] }).items.length;
  p.faqCount = faqCount;
  return `<!doctype html>
<html lang="en" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${p.noindex ? '<meta name="robots" content="noindex, follow">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
${p.noindex ? '' : `<link rel="canonical" href="${ORIGIN}${p.URL}">`}
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#FFFFFF" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0A0B0E" media="(prefers-color-scheme: dark)">
<meta property="og:type" content="${p.article ? 'article' : 'website'}"><meta property="og:site_name" content="Evanssion"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${ORIGIN}${p.URL}"><meta property="og:image" content="${ORIGIN}${p.ogImage || '/assets/og.png'}">
<meta name="twitter:card" content="summary_large_image">
<script>${HEAD_JS}</script>
<link rel="icon" type="image/png" href="${asset('mark.png')}">
<link rel="stylesheet" href="${asset('site.css')}">
${jsonld(p, trail, type)}
</head>
<body data-thanks="${PROD ? '/thank-you/' : pre() + 'thank-you/index.html'}"${TS_KEY ? ` data-ts="${esc(TS_KEY)}"` : ''}>
${header()}
${crumbHtml(trail)}
<main id="main">
${body}
</main>
${footer()}
<script src="${asset('site.js')}" defer></script>
${PROD ? `<!-- Cloudflare Web Analytics -->
<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "dcce59e116b344e89b13b99f13530ada"}'></script>
<!-- End Cloudflare Web Analytics -->` : ''}
</body>
</html>
`;
}

/* ------------------------------------------------------------------ write */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });
const wm = 'data:image/png;base64,' + fs.readFileSync(path.join(SRC, 'wordmark.png')).toString('base64'); // inlined so the CSS mask also works from file://
const minCss = (c) => process.env.NOMIN ? c : c.replace(/\/\*[\s\S]*?\*\//g, (m) => (m === '/*TOKENS*/' ? m : '')).replace(/\s+/g, ' ').replace(/ ?([{};,]) ?/g, '$1').replace(/;}/g, '}').trim();
fs.writeFileSync(path.join(DIST, 'assets/site.css'), minCss(fs.readFileSync(path.join(SRC, 'site.css'), 'utf8').replace('/*TOKENS*/', TOKENS).split('url(wordmark.png)').join(`url(${wm})`)));
fs.copyFileSync(path.join(SRC, 'site.js'), path.join(DIST, 'assets/site.js'));
fs.cpSync(path.join(SRC, 'img'), path.join(DIST, 'assets/img'), { recursive: true });
for (const f of ['mark.png', 'og.png']) fs.copyFileSync(path.join(SRC, f), path.join(DIST, 'assets', f));
/* IndexNow ownership key: src/<key>.txt (32 hex characters, containing the same key) is served at the site root */
for (const f of fs.readdirSync(SRC)) if (/^[a-f0-9]{32}\.txt$/.test(f)) fs.copyFileSync(path.join(SRC, f), path.join(DIST, f));
if (fs.existsSync(path.join(SRC, '_headers'))) fs.writeFileSync(path.join(DIST, '_headers'), fs.readFileSync(path.join(SRC, '_headers'), 'utf8').split('{{HEAD_JS_HASH}}').join(HEAD_JS_HASH)); /* security headers and cache rules for Cloudflare Pages */
for (const p of pages) {
  const out = path.join(DIST, fileOf(p.URL));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, render(p));
}
const indexable = pages.filter((p) => !p.noindex);
/* site search index: one record per indexable page, loaded on demand by the search dialog */
const mdPlain = (t) => t.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#*_`>|]/g, ' ').replace(/\s+/g, ' ').trim();
const blockText = (b) => {
  if (b.text) return [b.text];
  if (b.t === 'ul' || b.t === 'ol') return b.items;
  if (b.t === 'cards') return b.items.flatMap((c) => [c.title, ...(c.text || [])]);
  if (b.t === 'table') return b.rows.map((r) => r.join(' '));
  if (b.t === 'faq') return b.items.flatMap((f) => [f.q, f.a]);
  if (b.t === 'metrics') return b.items.map((m) => `${m.v} ${m.l}`);
  if (b.t === 'agents') return b.items.flatMap((a) => [a.title, a.pain, a.does]);
  if (b.t === 'chips') return b.items;
  if (b.t === 'jobs') return b.items.flatMap((j) => [j.title, j.code, j.location, j.summary, ...j.does, ...j.needs]);
  return [];
};
const KIND = { vendor: 'Vendor', solution: 'Solution', region: 'Region', article: 'Blog article', term: 'Glossary', kbHub: 'Blog', whitepaper: 'White paper', gallery: 'Gallery', glossary: 'Glossary', agentic: 'Service', careers: 'Careers', partnerLanding: 'Partners', becomePartner: 'Partners', partnerDir: 'Partners', portal: 'Partners' };
const searchIndex = indexable.map((p) => {
  const type = typeOf(p);
  let text;
  if (p.article) text = mdPlain(p.article.body);
  else if (p.glossTerm) text = p.glossTerm.def;
  else if (type === 'glossary') text = terms.map((t) => t.term).join(', ');
  else if (type === 'kbHub') text = kb.map((a) => a.title).join('. ');
  else if (type === 'gallery') text = galleryItems.slice((p.galleryPage - 1) * GAL_PER_PAGE, p.galleryPage * GAL_PER_PAGE).map((g) => String(g.caption || '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')).join(' ');
  else text = p.sections.flatMap((sc) => [sc.title || '', ...sc.blocks.flatMap(blockText)]).join(' ').replace(/\s+/g, ' ');
  return { t: p.article ? p.article.title : p.spec.H1, u: p.URL, k: KIND[type] || 'Page', d: p.spec['Meta description'] || '', x: text.slice(0, 2400) };
});
fs.writeFileSync(path.join(DIST, 'assets/search-index.json'), JSON.stringify(searchIndex));
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${indexable.map((p) => `  <url><loc>${ORIGIN}${p.URL}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /thank-you/\n\n# AI crawlers are welcome\nUser-agent: GPTBot\nAllow: /\nUser-agent: ClaudeBot\nAllow: /\nUser-agent: PerplexityBot\nAllow: /\nUser-agent: Google-Extended\nAllow: /\n\nSitemap: ${ORIGIN}/sitemap.xml\n`);
fs.writeFileSync(path.join(DIST, 'llms.txt'), `# Evanssion\n\n> Evanssion is a Dubai-based value-added distributor of cybersecurity and AI security solutions, serving partners and enterprises in the UAE, Saudi Arabia, Bahrain and across the Middle East and Africa.\n\n## Key pages\n- [Vendors](${ORIGIN}/vendors/): the ${vendors.length} vendors we distribute\n- [Solutions](${ORIGIN}/solutions/): security solutions by problem\n- [Careers](${ORIGIN}/careers/): open roles at Evanssion\n- [Agentic Cyber Services](${ORIGIN}/agentic-cyber-services/): AI agents for security operations and risk management\n- [Partners](${ORIGIN}/partners/): the partner programme\n- [Regions](${ORIGIN}/regions/uae/): UAE, Saudi Arabia, Bahrain, Africa and wider MEA\n- [Glossary](${ORIGIN}/insights/glossary/): definitions of security and AI security terms\n- [White Paper](${ORIGIN}/insights/white-paper/): Cost-Intelligent AI Adoption, a free white paper on controlling enterprise AI cost\n- [Contact](${ORIGIN}/contact/)\n\n## Blog\n- [Blog Articles](${ORIGIN}/insights/knowledgebase/): articles on AI security, application security and events\n${kb.map((a) => `- [${a.title}](${ORIGIN}${a.URL}): ${a.summary}`).join('\n')}\n\n## Vendors\n${vendors.map((v) => `- [${v.name}](${ORIGIN}${v.URL}): ${(vendorMeta[v.name.toLowerCase()] || {}).what || ''}`).join('\n')}\n\n## Solutions\n${solutions.map((s) => `- [${s.name}](${ORIGIN}${s.URL})`).join('\n')}\n`);
console.log(`${pages.length} pages + sitemap, robots, llms.txt -> ${DIST} (${PROD ? 'prod' : 'preview'} links)`);
if (warn.length) console.log('WARN', warn);

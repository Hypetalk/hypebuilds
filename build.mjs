// Builds the Hypebuilds site.
//
//   assets/images/*   your original photos (any size, png/jpg/webp)
//   projects.json     titles, order, captions
//   src/              page styles and script
//   dist/             the finished site (made fresh on every build)
//
// Every photo is shrunk to several web sizes, so visitors download a few
// hundred KB instead of a 10 MB original. GitHub runs this on every push.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const ROOT = process.cwd();
const SRC_IMAGES = path.join(ROOT, 'assets', 'images');
const DIST = path.join(ROOT, 'dist');
const WIDTHS = [480, 960, 1600, 2400];
const QUALITY = 78;
const IMAGE_FILE = /\.(png|jpe?g|webp|avif|tiff?)$/i;

const config = JSON.parse(await fs.readFile(path.join(ROOT, 'projects.json'), 'utf8'));
const site = { title: 'Hypebuilds', tagline: '', description: '', about: [], ...config.site };

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const slugOf = (file) => path.parse(file).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const autoTitle = (file) => path.parse(file).name.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const pad2 = (n) => String(n).padStart(2, '0');

// ---------- gather projects ----------
let files = [];
try {
  files = (await fs.readdir(SRC_IMAGES)).filter((f) => IMAGE_FILE.test(f)).sort();
} catch {
  console.error(`Could not find the photos folder: ${SRC_IMAGES}`);
  process.exit(1);
}
const present = new Set(files);

const listed = (config.projects ?? []).filter((p) => {
  if (present.has(p.file)) return true;
  console.warn(`! "${p.file}" is in projects.json but not in assets/images, skipping it.`);
  return false;
});
const listedNames = new Set(listed.flatMap((p) => [p.file, ...(p.more ?? [])]));
// photos that are not in projects.json yet: they appear in the Index, at the end.
// Add a line for one in projects.json to give it a proper title or put it on the home page.
const extras = files.filter((f) => !listedNames.has(f)).map((f) => {
  console.log(`+ Not in projects.json yet: ${f} (shown in the Index only)`);
  return { file: f, title: autoTitle(f), featured: false };
});

const projects = [...listed, ...extras].map((p, i) => ({
  featured: true,
  span: 'full',
  type: '',
  note: '',
  ...p,
  // other photos of the same build, listed under "more" in projects.json
  extra: (p.more ?? []).filter((f) => {
    if (present.has(f)) return true;
    console.warn(`! "${f}" (extra photo of "${p.title}") is not in assets/images, skipping it.`);
    return false;
  }).map((file) => ({ file, slug: slugOf(file) })),
  slug: slugOf(p.file),
  n: pad2(i + 1),
}));

if (!projects.length) {
  console.error('No photos found in assets/images.');
  process.exit(1);
}

const heroName = config.hero && present.has(config.hero) ? config.hero : projects[0].file;
const hero = projects.find((p) => p.file === heroName);

// ---------- process images ----------
await fs.rm(DIST, { recursive: true, force: true });
await fs.mkdir(path.join(DIST, 'img'), { recursive: true });

async function processImage(p) {
  const input = path.join(SRC_IMAGES, p.file);
  const meta = await sharp(input).metadata();
  const swap = (meta.orientation ?? 1) >= 5;
  p.w = swap ? meta.height : meta.width;
  p.h = swap ? meta.width : meta.height;

  p.widths = WIDTHS.filter((w) => w <= p.w);
  if (!p.widths.length) p.widths = [p.w];

  const base = () => sharp(input).rotate().removeAlpha();
  for (const w of p.widths) {
    await base()
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: QUALITY, effort: 5 })
      .toFile(path.join(DIST, 'img', `${p.slug}-${w}.webp`));
  }

  // tiny blurred preview shown while the real photo loads
  const tiny = await base().resize({ width: 24 }).webp({ quality: 40 }).toBuffer();
  p.lqip = `data:image/webp;base64,${tiny.toString('base64')}`;
  const { dominant } = await base().resize({ width: 32 }).stats();
  p.color = '#' + [dominant.r, dominant.g, dominant.b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

const started = Date.now();
const allPhotos = projects.flatMap((p) => [p, ...p.extra]);
for (let i = 0; i < allPhotos.length; i += 3) {
  await Promise.all(allPhotos.slice(i, i + 3).map(processImage));
}
console.log(`Processed ${allPhotos.length} photos in ${((Date.now() - started) / 1000).toFixed(1)}s`);

// ---------- static assets ----------
await fs.mkdir(path.join(DIST, 'fonts'), { recursive: true });
const jakartaDir = path.join(ROOT, 'node_modules', '@fontsource-variable', 'plus-jakarta-sans');
await fs.copyFile(path.join(jakartaDir, 'files', 'plus-jakarta-sans-latin-wght-normal.woff2'), path.join(DIST, 'fonts', 'jakarta.woff2'));
await fs.copyFile(path.join(jakartaDir, 'LICENSE'), path.join(DIST, 'fonts', 'LICENSE-jakarta.txt'));

const css = await fs.readFile(path.join(ROOT, 'src', 'style.css'), 'utf8');
const js = await fs.readFile(path.join(ROOT, 'src', 'site.js'), 'utf8');
await fs.writeFile(path.join(DIST, 'style.css'), css);
await fs.writeFile(path.join(DIST, 'site.js'), js);
const ver = crypto.createHash('sha1').update(css + js).digest('hex').slice(0, 8);

await fs.writeFile(path.join(DIST, '.nojekyll'), '');
await fs.copyFile(path.join(ROOT, 'CNAME'), path.join(DIST, 'CNAME')).catch(() => {});

// ---------- templates ----------
const srcset = (p) => p.widths.map((w) => `/img/${p.slug}-${w}.webp ${w}w`).join(', ');
const fallback = (p) => `/img/${p.slug}-${p.widths.includes(960) ? 960 : p.widths.at(-1)}.webp`;
const biggest = (p) => `/img/${p.slug}-${p.widths.at(-1)}.webp`;

function figure(p, { sizes, cls = '', eager = false }) {
  const label = [p.title, p.type].filter(Boolean).join(', ');
  const shots = [p, ...p.extra];
  const grouped = shots.length > 1;
  const tile = (s, i) => `
      <a class="ph${grouped && i === 0 ? ' is-active' : ''}" href="${biggest(s)}" data-n="${p.n}" data-title="${esc(p.title)}" data-type="${esc(p.type)}" style="aspect-ratio:${s.w}/${s.h};background-color:${s.color};background-image:url(${s.lqip})">
        <img src="${fallback(s)}" srcset="${srcset(s)}" sizes="${sizes}" width="${s.w}" height="${s.h}" alt="${esc(label)}${grouped ? `, photo ${i + 1} of ${shots.length}` : ''}" ${eager && i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
      </a>`;
  const media = grouped
    ? `<div class="slides">${shots.map(tile).join('')}
        <button class="slide-btn prev" type="button" aria-label="Previous photo">&larr;</button>
        <button class="slide-btn next" type="button" aria-label="Next photo">&rarr;</button>
        <span class="slide-count" aria-hidden="true">1 / ${shots.length}</span>
      </div>`
    : tile(p, 0);
  return `
    <figure class="work ${cls}" id="${p.slug}">${media}
      <figcaption>
        <span class="n">${p.n}</span><span class="t">${esc(p.title)}</span><span class="ty">${esc(p.type)}</span>${p.note ? `\n        <p class="note">${esc(p.note)}</p>` : ''}
      </figcaption>
    </figure>`;
}

function shell({ title, description, body, bodyClass = '', current = '', head = '', path: urlPath = '/' }) {
  const og = `https://hypebuilds.org/img/${hero.slug}-${hero.widths.includes(1600) ? 1600 : hero.widths.at(-1)}.webp`;
  const link = (href, label) => `<a href="${href}"${current === href ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#fbfbf6">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${og}">
<meta property="og:url" content="https://hypebuilds.org${urlPath}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%231c1c19'/%3E%3Ctext x='16' y='23' font-family='Arial' font-weight='700' font-size='22' text-anchor='middle' fill='%23fbfbf6'%3Eh%3C/text%3E%3C/svg%3E">
<link rel="preload" href="/fonts/jakarta.woff2" as="font" type="font/woff2" crossorigin>
${head}<link rel="stylesheet" href="/style.css?v=${ver}">
<script>document.documentElement.classList.add('js')</script>
</head>
<body class="${bodyClass}">
<header class="nav">
  <a class="brand" href="/">${esc(site.title)}</a>
  <nav aria-label="Main">
    ${link('/works/', 'Projects')}
    ${link('/about/', 'About')}
  </nav>
</header>
${body}
<footer class="foot">
  <span>© ${new Date().getFullYear()} ${esc(site.title)}</span>
  <span>${esc(site.tagline)}</span>
</footer>
<script src="/site.js?v=${ver}" defer></script>
</body>
</html>
`;
}

async function writePage(rel, html) {
  const out = path.join(DIST, rel);
  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.writeFile(out, html);
}

// ---------- home ----------
const reelItems = projects.filter((p) => p.featured && p !== hero);
let reel = '';
for (let i = 0; i < reelItems.length; i++) {
  const p = reelItems[i];
  const next = reelItems[i + 1];
  if (p.span === 'half' && next && next.span === 'half') {
    reel += `
  <div class="pair">${figure(p, { sizes: '(min-width: 700px) 50vw, 100vw' })}${figure(next, { sizes: '(min-width: 700px) 50vw, 100vw' })}
  </div>`;
    i++;
  } else if (p.span === 'full') {
    reel += figure(p, { sizes: '100vw', cls: 'span-full' });
  } else {
    reel += figure(p, { sizes: '(min-width: 700px) 84vw, 100vw', cls: 'span-inset' });
  }
}

const heroPreload = `<link rel="preload" as="image" imagesrcset="${srcset(hero)}" imagesizes="100vw" fetchpriority="high">\n`;
const home = `
<section class="hero">
  <img class="hero-img" src="${fallback(hero)}" srcset="${srcset(hero)}" sizes="100vw" width="${hero.w}" height="${hero.h}" alt="${esc(hero.title)}" fetchpriority="high" decoding="async">
  <div class="hero-shade"></div>
  <div class="hero-text">
    <h1>${esc(site.title)}</h1>
    <p>${esc(site.tagline)}</p>
  </div>
  <p class="hero-meta">${hero.n} &mdash; ${esc(hero.title)}</p>
  <a class="hero-link" href="/works/#${hero.slug}" aria-label="View ${esc(hero.title)} in Projects"></a>
</section>

<div class="rowhead">
  <span>Selected works</span>
  <a href="/works/">Projects (${projects.length})</a>
</div>

<main class="reel">${reel}
</main>

<a class="more" href="/works/"><span>All works</span><span>${projects.length} &rarr;</span></a>
`;
await writePage('index.html', shell({
  title: `${site.title}, ${site.tagline}`,
  description: site.description,
  body: home,
  bodyClass: 'home on-hero',
  head: heroPreload,
}));

// ---------- index ----------
const tiles = projects.map((p) => figure(p, { sizes: '(min-width: 1001px) 33vw, (min-width: 561px) 50vw, 100vw' })).join('');
await writePage('works/index.html', shell({
  title: `Projects, ${site.title}`,
  description: `All ${projects.length} works. ${site.description}`,
  current: '/works/',
  path: '/works/',
  body: `
<main class="page">
  <h1>Projects</h1>
  <p class="count">${projects.length} works</p>
  <div class="grid">${tiles}
  </div>
</main>`,
}));

// ---------- about ----------
await writePage('about/index.html', shell({
  title: `About, ${site.title}`,
  description: site.description,
  current: '/about/',
  path: '/about/',
  body: `
<main class="page">
  <h1>About</h1>
  <div class="about">
    <p class="lab">${esc(site.tagline)}</p>
    <div class="txt">${site.about.map((t) => `<p>${esc(t)}</p>`).join('\n    ')}</div>
  </div>
</main>`,
}));

// ---------- 404 ----------
await writePage('404.html', shell({
  title: `Not found, ${site.title}`,
  description: site.description,
  body: `
<main class="page">
  <h1>Not found</h1>
  <p class="count"><a href="/">Back to ${esc(site.title)}</a></p>
</main>`,
}));

// ---------- report ----------
let total = 0;
for (const f of await fs.readdir(path.join(DIST, 'img'))) total += (await fs.stat(path.join(DIST, 'img', f))).size;
const heroBytes = (await Promise.all(hero.widths.map(async (w) => (await fs.stat(path.join(DIST, 'img', `${hero.slug}-${w}.webp`))).size)));
console.log(`Built ${projects.length} works (${reelItems.length} on the home page).`);
console.log(`All image sizes together: ${(total / 1e6).toFixed(1)} MB. Hero sizes (KB): ${heroBytes.map((b) => Math.round(b / 1024)).join(' / ')}`);